#!/usr/bin/env python3
"""Local Linux manager for the supplied Flowseal 2.0.0 profiles."""

import argparse
import hashlib
import ipaddress
import json
import os
import platform
import re
import shutil
import signal
import socket
import subprocess as sp
import sys
import tempfile
import time
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parent
UNIT = "zapret-dy.service"
TABLE = "zapret_dy"
QUEUE = 21427
CONFIG = ROOT / "settings.json"
LIST = ROOT / "lists/ipset-all.txt"
BACKUP = LIST.with_suffix(".txt.backup")
BASE = (
    "https://raw.githubusercontent.com/Flowseal/zapret-discord-youtube/main/.service/"
)
PROFILES = sorted(p.stem for p in (ROOT / "profiles").glob("*.json"))
DEFAULT = dict(
    profile="general",
    game="disabled",
    tcp="1024-65535",
    udp="1024-65535",
    ws="ws-disorder",
    updates=True,
)
WS = {
    "disabled": "",
    "ws-fake": "fake:blob=gz:tcp_seq=-10000:tcp_ack=-66000:ip_id=zero:repeats=5 multidisorder:pos=1,midsld:ip_id=zero",
    "ws-disorder": "multidisorder:pos=1,midsld-1:ip_id=zero",
    "ws-disorder2": "multidisorder:pos=1,sld+2,midsld+2,endhost-3:ip_id=zero",
}
HASHES = {
    "x86_64": "4b2e7811b1f69968792702dc69a9b899055d42ac3195738fe2476cade6811936",
    "arm64": "adfab62bed1d16c8994968413efbfabef399eca09f6f542466d44857eb2f0484",
}


def engine():
    arch = platform.machine().lower()
    arch = {"amd64": "x86_64", "aarch64": "arm64"}.get(arch, arch)
    path = ROOT / "engines" / ("linux-" + arch)
    if (
        arch not in HASHES
        or hashlib.sha256(path.read_bytes()).hexdigest() != HASHES[arch]
    ):
        raise ValueError(f"Нет проверенного nfqws2 для {arch}")
    return str(path)


def atomic(path, data):
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(data)
    try:
        os.chmod(f.name, 0o644)
        os.replace(f.name, path)
    finally:
        Path(f.name).unlink(missing_ok=True)


def ports(spec):
    result = []
    for item in spec.split(","):
        if not re.fullmatch(r"[1-9][0-9]{0,4}(-[1-9][0-9]{0,4})?", item):
            raise ValueError("Пример портов — 1024-65535 или 443,5000-5100")
        a, b = int(item.split("-")[0]), int(item.split("-")[-1])
        if not a <= b <= 65535:
            raise ValueError("Допустимы порты 1–65535 по возрастанию")
        result.append((a, b))
    return result


def merged(spec):
    out = []
    for a, b in sorted(ports(spec)):
        if out and a <= out[-1][1] + 1:
            out[-1] = (out[-1][0], max(out[-1][1], b))
        else:
            out.append((a, b))
    return ", ".join(str(a) if a == b else f"{a}-{b}" for a, b in out)


def validate(c):
    if (
        c["profile"] not in PROFILES
        or c["game"] not in ("disabled", "all", "tcp", "udp")
        or c["ws"] not in WS
    ):
        raise ValueError("Неизвестная стратегия или режим")
    for proto in ("tcp", "udp"):
        ports(c[proto])
    return c


def config():
    return validate(
        {**DEFAULT, **(json.loads(CONFIG.read_text()) if CONFIG.exists() else {})}
    )


def game(c, proto):
    return c[proto] if c["game"] in (proto, "all") else "12"


def arguments(c):
    validate(c)
    args = [engine(), f"--qnum={QUEUE}", "--fwmark=0x40000000"]
    ws = []
    if c["ws"] != "disabled":
        args += [
            "--ipcache-hostname=1",
            "--lua-init=@lua/wssize-compensate.lua",
            "--lua-init=@lua/wssize-retry.lua",
        ]
        if c["ws"] == "ws-fake":
            args.append("--blob=gz:0x00000000")
        ws = (
            "--name=GooglevideoWS --filter-tcp=443 --hostlist-domains=googlevideo.com "
            "--payload=all --in-range=-s1 --lua-desync=wssize_first_retry "
            "--lua-desync=wssize_compensate --in-range=x --lua-desync=wssize:wsize=1:scale=1 "
            "--payload=tls_client_hello"
        ).split()
        ws += ["--lua-desync=" + x for x in WS[c["ws"]].split()] + ["--new"]
    for token in json.loads((ROOT / "profiles" / (c["profile"] + ".json")).read_text()):
        if token == "%YoutubeWSProfile%":
            args += ws
        else:
            args.append(
                token.replace("%GameFilterTCP%", game(c, "tcp")).replace(
                    "%GameFilterUDP%", game(c, "udp")
                )
            )
    return args


def rules(c):
    tcp = merged("80,443,2053,2083,2087,2096,8443," + game(c, "tcp"))
    udp = merged("443,19294-19344,50000-50100," + game(c, "udp"))
    return f"""create table inet {TABLE}
add chain inet {TABLE} out {{ type filter hook output priority -101; policy accept; }}
add chain inet {TABLE} in_local {{ type filter hook input priority -1; policy accept; }}
add rule inet {TABLE} out oifname "lo" return
add rule inet {TABLE} out meta mark & 0x40000000 != 0 return
add rule inet {TABLE} out tcp dport {{ {tcp} }} counter queue num {QUEUE} bypass
add rule inet {TABLE} out udp dport {{ {udp} }} counter queue num {QUEUE} bypass
add rule inet {TABLE} in_local iifname "lo" return
add rule inet {TABLE} in_local tcp sport {{ {tcp} }} counter queue num {QUEUE} bypass
add rule inet {TABLE} in_local udp sport {{ {udp} }} counter queue num {QUEUE} bypass
"""


def check(c):
    p = sp.run(arguments(c) + ["--dry-run"], cwd=ROOT, capture_output=True)
    if p.returncode:
        raise ValueError(
            c["profile"] + " " + (p.stdout + p.stderr).decode(errors="replace")[-1400:]
        )


def run(c):
    check(c)
    owned = False
    child = sp.Popen(arguments(c), cwd=ROOT)
    stopping = False

    def stop(*_):
        nonlocal stopping
        stopping = True
        child.terminate()

    old = signal.signal(signal.SIGTERM, stop)
    try:
        queue_file = Path("/proc/net/netfilter/nfnetlink_queue")
        for _ in range(300):
            if stopping:
                return
            if child.poll() is not None:
                raise RuntimeError("nfqws2 завершился до запуска очереди")
            if queue_file.exists() and any(
                row.split()[:2] == [str(QUEUE), str(child.pid)]
                for row in queue_file.read_text().splitlines()
            ):
                break
            time.sleep(0.1)
        else:
            raise RuntimeError(
                "Нет очереди NFQUEUE 21427. Проверьте модули ядра и /proc/net/netfilter."
            )
        sp.run(["nft", "-f", "-"], input=rules(c), text=True, check=True)
        owned = True
        if os.getenv("NOTIFY_SOCKET"):
            Path("/run/zapret-dy/owned").touch()
            with socket.socket(socket.AF_UNIX, socket.SOCK_DGRAM) as sock:
                sock.sendto(
                    b"READY=1", os.environ["NOTIFY_SOCKET"].replace("@", chr(0), 1)
                )
        print("Запущено", c["profile"], flush=True)
        if child.wait() != 0 and not stopping:
            raise RuntimeError("Ошибка nfqws2")
    finally:
        signal.signal(signal.SIGTERM, old)
        if owned:
            if sp.run(
                ["nft", "delete", "table", "inet", TABLE]
            ).returncode == 0 and os.getenv("NOTIFY_SOCKET"):
                Path("/run/zapret-dy/owned").unlink(missing_ok=True)
        if child.poll() is None:
            child.terminate()
            try:
                child.wait(3)
            except sp.TimeoutExpired:
                child.kill()
                child.wait()


def ipmode():
    data = LIST.read_bytes().strip()
    return "none" if data == b"203.0.113.113/32" else ("loaded" if data else "any")


def download(url):
    with urlopen(url, timeout=12) as response:
        data = response.read(8_000_001)
    if not data or len(data) > 8_000_000:
        raise ValueError("Недопустимый размер ответа")
    return data.decode("utf-8-sig").strip()


def versions():
    version = download(BASE + "version.txt")
    if not re.fullmatch(r"[vV]?[0-9][0-9.a-zA-Z-]{0,40}", version):
        raise ValueError("Не удалось получить версию")
    print(
        "Исходный архив 2.0.0 · Flowseal",
        version,
        "https://github.com/Flowseal/zapret-discord-youtube/releases",
    )


def hosts(remove=False, path=Path("/etc/hosts"), *, approved_sha=None):
    start, end = "# BEGIN zapret-dy", "# END zapret-dy"
    orig = path.read_bytes()
    text = orig.decode()
    if (
        text.count(start) != text.count(end)
        or text.count(start) > 1
        or text.find(start) > text.find(end)
    ):
        raise ValueError("Проверьте границы блока в /etc/hosts")
    text = re.sub(r"(?ms)^# BEGIN zapret-dy\n.*?^# END zapret-dy\n?", "", text)
    if not remove:
        rows = []
        source = download(BASE + "hosts")
        if (
            approved_sha is not None
            and hashlib.sha256(source.encode()).hexdigest() != approved_sha
        ):
            raise ValueError("Список изменился. Откройте предпросмотр заново.")
        for line in source.splitlines():
            parts = line.partition("#")[0].split()
            if not parts:
                continue
            ipaddress.ip_address(parts[0])
            if len(parts) < 2 or any(
                not re.fullmatch(r"[a-zA-Z0-9._-]+", h) for h in parts[1:]
            ):
                raise ValueError("Ошибка формата hosts")
            rows.append(" ".join(parts))
        if not rows:
            raise ValueError("Пустой hosts")
        if approved_sha is None:
            print("\n".join(rows))
            if input("Добавить эти записи в /etc/hosts? [y/N] ").lower() != "y":
                return
        text = (
            text.rstrip("\n")
            + "\n"
            + start
            + "\n"
            + "\n".join(rows)
            + "\n"
            + end
            + "\n"
        )
    if text.encode() != orig:
        atomic(path.with_name("hosts.zapret-dy." + str(time.time_ns())), orig)
        atomic(path, text.encode())


def active():
    return (
        Path("/run/systemd/system").exists()
        and sp.run(["systemctl", "is-active", "--quiet", UNIT]).returncode == 0
    )


def change(path, data, c):
    old = path.read_bytes() if path.exists() else None
    live = active()
    atomic(path, data)
    try:
        check(c)
        if live:
            sp.run(["systemctl", "restart", UNIT], check=True)
    except BaseException:
        if old is None:
            path.unlink()
        else:
            atomic(path, old)
        if live:
            sp.run(["systemctl", "restart", UNIT])
        raise


def update_ips(c):
    data = download(BASE + "ipset-service.txt")
    nets = [s.partition("#")[0].strip() for s in data.splitlines()]
    result = "".join(
        str(ipaddress.ip_network(s, strict=False)) + "\n" for s in nets if s
    )
    if not result:
        raise ValueError("Пустой список IP")
    change(LIST, result.encode(), c)


def choose(items, title):
    for i, item in enumerate(items, 1):
        print(f"{i:2}. {item}")
    n = int(input(title + " > "))
    if not 1 <= n <= len(items):
        raise ValueError("Нет такого номера")
    return items[n - 1]


def diagnostics(c):
    print(platform.platform(), c, "IPSet", ipmode())
    for name in ("nft", "curl", "ping", "systemctl", "modprobe"):
        print(name, shutil.which(name) or "нет")
    print("Прокси в окружении", any(k.lower().endswith("_proxy") for k in os.environ))
    for f in (
        "/proc/sys/net/ipv4/tcp_timestamps",
        "/etc/resolv.conf",
        "/proc/net/netfilter/nfnetlink_queue",
    ):
        if Path(f).is_file():
            print(f, Path(f).read_text()[:600])
    if shutil.which("nft"):
        sp.run(["nft", "list", "tables"])
    check(c)
    print("Проверка nfqws2 пройдена")


def menu(c):
    if c["updates"]:
        try:
            versions()
        except (OSError, ValueError) as e:
            print(e)
    items = [
        "Установить и запустить службу / сменить стратегию",
        "Остановить и отключить автозапуск",
        "Статус",
        "Game Filter",
        "IPSet",
        "Автопроверка обновлений",
        "YouTube WS",
        "Заменить образец UDP",
        "Обновить IPSet и включить loaded",
        "Обновить hosts",
        "Проверить обновления",
        "Диагностика",
        "Тест стратегий",
        "Запустить службу",
        "Остановить службу",
        "Убрать записи hosts",
        "Выход",
    ]
    while True:
        c = config()
        print(
            "\nZapret Linux ·",
            c["profile"],
            "· IPSet",
            ipmode(),
            "· Game",
            c["game"],
            "· YouTube",
            c["ws"],
            "· Автопроверка",
            c["updates"],
        )
        try:
            i = items.index(choose(items, "Действие")) + 1
            if i == 17:
                return
            if i == 1:
                c["profile"] = choose(PROFILES, "Стратегия")
                change(CONFIG, json.dumps(c).encode(), c)
                sp.run(["systemctl", "enable", "--now", UNIT], check=True)
            elif i == 2:
                sp.run(["systemctl", "disable", "--now", UNIT], check=True)
                print("Автозапуск отключён. Полное удаление — sudo zapret-dy uninstall")
            elif i == 3:
                sp.run(["systemctl", "--no-pager", "status", UNIT])
            elif i == 4:
                c["game"] = choose(["disabled", "tcp", "udp", "all"], "Протокол")
                for proto in ("tcp", "udp"):
                    if c["game"] in ("all", proto):
                        c[proto] = input(f"{proto} [{c[proto]}] ").strip() or c[proto]
                change(CONFIG, json.dumps(validate(c)).encode(), c)
            elif i == 5:
                mode = choose(["none", "any", "loaded"], "IPSet")
                if ipmode() == "loaded":
                    atomic(BACKUP, LIST.read_bytes())
                data = (
                    BACKUP.read_bytes()
                    if mode == "loaded"
                    else (b"" if mode == "any" else b"203.0.113.113/32\n")
                )
                change(LIST, data, c)
            elif i in (6, 7):
                if i == 6:
                    c["updates"] = not c["updates"]
                else:
                    c["ws"] = choose(list(WS), "YouTube WS")
                change(CONFIG, json.dumps(c).encode(), c)
            elif i == 8:
                target = choose(["DISCORD", "GAME", "BOTH"], "Назначение")
                samples = sorted(
                    p.name
                    for p in (ROOT / "bin").glob("*.bin")
                    if not p.name.startswith("ACTIVE_")
                )
                for key in ("DISCORD", "GAME"):
                    current = (ROOT / "bin" / f"ACTIVE_{key}_UDP.bin").read_bytes()
                    print(
                        key,
                        next(
                            (
                                f
                                for f in samples
                                if (ROOT / "bin" / f).read_bytes() == current
                            ),
                            "свой файл",
                        ),
                    )
                data = (ROOT / "bin" / choose(samples, "Образец")).read_bytes()
                for key in ("DISCORD", "GAME"):
                    if target in (key, "BOTH"):
                        change(ROOT / "bin" / f"ACTIVE_{key}_UDP.bin", data, c)
            elif i == 9:
                update_ips(c)
            elif i in (10, 16):
                hosts(i == 16)
            elif i == 11:
                versions()
            elif i == 12:
                diagnostics(c)
            elif i == 13:
                from probes import benchmark

                benchmark(c)
            else:
                sp.run(["systemctl", "start" if i == 14 else "stop", UNIT], check=True)
        except (ValueError, OSError, RuntimeError, sp.SubprocessError) as e:
            print("Ошибка", e)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "command",
        nargs="?",
        default="menu",
        choices=[
            "menu",
            "list",
            "check",
            "run",
            "rules",
            "status",
            "start",
            "stop",
            "restart",
            "diagnose",
            "test",
            "uninstall",
            "cache",
            "updates",
            "profile",
            "cleanup",
        ],
    )
    parser.add_argument("profile", nargs="?", choices=PROFILES)
    a = parser.parse_args()
    c = config()
    if a.profile:
        c["profile"] = a.profile
    cmd = a.command
    if cmd == "list":
        print("\n".join(PROFILES))
    elif cmd == "rules":
        print(rules(c))
    elif cmd == "check":
        for name in [a.profile] if a.profile else PROFILES:
            check(dict(c, profile=name))
            print(name, "OK")
    elif cmd == "updates":
        versions()
    elif cmd == "cache":
        if os.geteuid() == 0:
            raise ValueError("Закройте Discord и запустите zapret-dy cache без sudo")
        roots = [Path.home() / ".config", Path.home() / "snap/discord/current/.config"]
        roots.extend((Path.home() / ".var/app").glob("com.discordapp.Discord*/config"))
        for base in roots:
            for variant in (
                "discord",
                "discordptb",
                "discordcanary",
                "discorddevelopment",
            ):
                for name in ("Cache", "Code Cache", "GPUCache"):
                    p = base / variant / name
                    if (
                        p.is_dir()
                        and not p.is_symlink()
                        and p.resolve().is_relative_to(Path.home())
                    ):
                        if input(f"Удалить {p}? [y/N] ").lower() == "y":
                            shutil.rmtree(p)
    elif cmd == "status":
        print(c, ipmode(), flush=True)
        sys.exit(sp.call(["systemctl", "--no-pager", "status", UNIT]))
    elif os.geteuid() != 0:
        raise ValueError("Для этой команды нужен sudo")
    elif cmd == "run":
        run(c)
    elif cmd == "cleanup":
        # Called by systemd only after a successful creation by this instance.
        if Path("/run/zapret-dy/owned").exists():
            if sp.run(["nft", "delete", "table", "inet", TABLE]).returncode == 0:
                Path("/run/zapret-dy/owned").unlink(missing_ok=True)
    elif cmd == "profile":
        if not a.profile:
            parser.error("Укажите профиль")
        change(CONFIG, json.dumps(c).encode(), c)
    elif cmd == "diagnose":
        diagnostics(c)
    elif cmd == "test":
        from probes import benchmark

        benchmark(c)
    elif cmd == "uninstall":
        if ROOT != Path("/opt/zapret-dy"):
            raise ValueError("Запустите установленную копию")
        sp.run(["systemctl", "disable", "--now", UNIT], check=True)
        hosts(True)
        (Path("/etc/systemd/system") / UNIT).unlink(missing_ok=True)
        sp.run(["systemctl", "daemon-reload"], check=True)
        link = Path("/usr/local/bin/zapret-dy")
        if link.resolve() == ROOT / "zapret.py":
            link.unlink()
        dest = ROOT.with_name("zapret-dy.backup-" + str(time.time_ns()))
        ROOT.rename(dest)
        print("Служба удалена. Резервная копия", dest)
    elif cmd == "menu":
        menu(c)
    else:
        sp.run(["systemctl", cmd, UNIT], check=True)


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        sys.exit(130)
    except (ValueError, OSError, RuntimeError, sp.SubprocessError) as error:
        sys.exit(str(error))
