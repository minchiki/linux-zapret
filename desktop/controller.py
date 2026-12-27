#!/usr/bin/python3 -I
"""Fixed command interface shared by the desktop and its privileged helper."""

import hashlib
import ipaddress
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess as sp
import sys
import time

BASE = Path(__file__).resolve().parent
LIVE = Path("/opt/zapret-dy")
BUNDLE = BASE / "core" if (BASE / "core").exists() else BASE.parent / "zapret-linux"
UNIT = Path("/etc/systemd/system/zapret-dy.service")
sys.path.insert(0, str(BUNDLE))
import zapret as z
import probes

FILES = ["list-general-user.txt", "list-exclude-user.txt", "ipset-exclude-user.txt"]


def sync():
    root = LIVE if (LIVE / "zapret.py").is_file() else BUNDLE
    z.ROOT = root
    z.CONFIG = root / "settings.json"
    z.LIST = root / "lists/ipset-all.txt"
    z.BACKUP = root / "lists/ipset-all.txt.backup"
    return root == LIVE and UNIT.is_file()


def call(*args, check=True):
    p = sp.run(args, stdout=sp.PIPE, stderr=sp.STDOUT, text=True, errors="replace")
    if check and p.returncode:
        raise RuntimeError(p.stdout[-1800:] or f"{args[0]} — код {p.returncode}")
    return p.stdout.strip()


def samples():
    return sorted(
        p.name
        for p in (z.ROOT / "bin").glob("*.bin")
        if not p.name.startswith("ACTIVE_")
    )


def state():
    installed = sync()
    data = {}
    if installed:
        raw = call(
            "systemctl",
            "show",
            z.UNIT,
            "-p",
            "ActiveState,UnitFileState,ActiveEnterTimestampMonotonic",
            check=False,
        )
        data = dict(line.split("=", 1) for line in raw.splitlines() if "=" in line)
    started = int(data.get("ActiveEnterTimestampMonotonic") or 0)
    live = data.get("ActiveState") == "active"
    return dict(
        installed=installed,
        active=live,
        status=data.get("ActiveState", "inactive"),
        auto=data.get("UnitFileState") == "enabled",
        uptime=int(time.monotonic() - started / 1e6) if live and started else 0,
        profiles=z.PROFILES,
        settings=z.config(),
        ip=z.ipmode(),
        system=platform.freedesktop_os_release().get("NAME", "Linux"),
        arch=platform.machine(),
        hosts="# BEGIN zapret-dy" in Path("/etc/hosts").read_text(errors="replace"),
    )


def cache_paths():
    home = Path.home().resolve()
    for base in [
        home / ".config",
        home / "snap/discord/current/.config",
        *(home / ".var/app").glob("com.discordapp.Discord*/config"),
    ]:
        for variant in ("discord", "discordptb", "discordcanary", "discorddevelopment"):
            for name in ("Cache", "Code Cache", "GPUCache"):
                p = base / variant / name
                if p.is_dir() and p.resolve() == p:
                    yield p


def public(action, d):
    sync()
    if action == "state":
        return state()
    if action == "samples":
        names = samples()
        result = {"names": names}
        for key in ("DISCORD", "GAME"):
            cur = (z.ROOT / "bin" / f"ACTIVE_{key}_UDP.bin").read_bytes()
            result[key] = next(
                (n for n in names if (z.ROOT / "bin" / n).read_bytes() == cur), ""
            )
        return result
    if action == "read":
        return (z.ROOT / "lists" / FILES[index(d)]).read_text()
    if action == "cache":
        return [str(p) for p in cache_paths()]
    if action == "clear":
        for p in cache_paths():
            if str(p) in d["paths"]:
                shutil.rmtree(p)
        return "Кэш очищен"
    if action == "versions":
        v = z.download(z.BASE + "version.txt")
        if not re.fullmatch(r"[vV]?[0-9][0-9.a-zA-Z-]{0,40}", v):
            raise ValueError("Некорректная версия")
        return v
    if action == "preview":
        text = z.download(z.BASE + "hosts")
        return {"text": text, "sha": hashlib.sha256(text.encode()).hexdigest()}
    if action == "reports":
        return [p.name for p in sorted(LIVE.glob("test-*.json"), reverse=True)[:30]]
    if action == "report":
        if not re.fullmatch(r"test-\d+\.json", d["name"]):
            raise ValueError("Неверное имя")
        return json.loads((LIVE / d["name"]).read_text())
    raise ValueError("Неизвестный запрос")


def index(d):
    i = d["index"]
    if type(i) != int or not 0 <= i < len(FILES):
        raise ValueError("Неизвестный список")
    return i


def userlist(d):
    i = index(d)
    lines = d["text"].splitlines()
    actual = False
    for n, line in enumerate(lines, 1):
        s = line.strip()
        if not s or s.startswith("#"):
            continue
        actual = True
        try:
            if i == 2:
                ipaddress.ip_network(s, strict=False)
            elif not re.fullmatch(r"\^?[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*", s):
                raise ValueError()
        except ValueError:
            raise ValueError(f"Некорректная запись в строке {n}")
    if not actual:
        lines.append("203.0.113.113/32" if i == 2 else "domain.example.abc")
    return ("\n".join(lines) + "\n").encode()


def admin(action, d):
    installed = sync()
    if action == "install":
        if installed:
            raise ValueError("Служба уже установлена")
        call("/bin/sh", str(BUNDLE / "install.sh"))
        return "Служба установлена и запущена"
    if not installed:
        raise ValueError("Сначала установите службу на странице «Обзор»")
    c = z.config()
    if action in ("start", "stop", "restart", "enable", "disable"):
        call("systemctl", action, z.UNIT)
    elif action == "remove":
        return call("/usr/bin/python3", "-I", str(LIVE / "zapret.py"), "uninstall")
    elif action == "reinstall":
        z.check(c)
        z.atomic(UNIT, (BUNDLE / "zapret-dy.service").read_bytes())
        call("systemctl", "daemon-reload")
        call("systemctl", "restart", z.UNIT)
    elif action == "settings":
        if not d.keys() <= z.DEFAULT.keys():
            raise ValueError("Неверная настройка")
        c.update(d)
        if type(c["updates"]) is not bool:
            raise ValueError("Неверный режим")
        z.change(z.CONFIG, json.dumps(z.validate(c)).encode(), c)
    elif action == "ip":
        if z.ipmode() == "loaded":
            z.atomic(z.BACKUP, z.LIST.read_bytes())
        mode = d["mode"]
        data = (
            z.BACKUP.read_bytes()
            if mode == "loaded"
            else {"any": b"", "none": b"203.0.113.113/32\n"}[mode]
        )
        z.change(z.LIST, data, c)
    elif action == "save":
        z.change(z.ROOT / "lists" / FILES[index(d)], userlist(d), c)
    elif action == "fake":
        if d["target"] not in ("DISCORD", "GAME") or d["name"] not in samples():
            raise ValueError("Неизвестный образец")
        z.change(
            LIVE / "bin" / ("ACTIVE_" + d["target"] + "_UDP.bin"),
            (LIVE / "bin" / d["name"]).read_bytes(),
            c,
        )
    elif action == "ips":
        z.update_ips(c)
    elif action == "hosts":
        z.hosts(approved_sha=str(d["sha"]))
    elif action == "unhosts":
        z.hosts(True)
    elif action == "diag":
        z.check(c)
        result = ["Проверка профиля пройдена", platform.platform()]
        for cmd in [
            ("systemctl", "is-active", z.UNIT),
            ("nft", "list", "tables"),
            ("ip", "-brief", "link"),
            ("sysctl", "net.ipv4.tcp_timestamps"),
        ]:
            if shutil.which(cmd[0]):
                result.append(" ".join(cmd) + "\n" + call(*cmd, check=False))
        for path in ["/proc/net/netfilter/nfnetlink_queue", "/etc/resolv.conf"]:
            if Path(path).exists():
                result.append(path + "\n" + Path(path).read_text()[:1000])
        return "\n\n".join(result)
    elif action == "log":
        return call(
            "journalctl", "--no-pager", "-o", "short-iso", "-n", "100", "-u", z.UNIT
        )
    elif action == "test":
        names = d["names"]
        if not names or not set(names) <= set(z.PROFILES):
            raise ValueError("Выберите стратегии")
        probes.benchmark(c, names=list(dict.fromkeys(names)), dpi=d["dpi"] is True)
        return "Проверка завершена"
    else:
        raise ValueError("Неизвестная команда")
    return "Готово"


if __name__ == "__main__":
    import fcntl

    os.environ["PATH"] = "/usr/sbin:/usr/bin:/sbin:/bin"
    os.umask(0o022)
    try:
        if os.geteuid() != 0:
            raise ValueError("Нужны права администратора")
        with open("/run/zapret-desktop.lock", "a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            req = json.loads(sys.stdin.buffer.readline(256000))
            print(admin(req["action"], req["data"]))
    except Exception as e:
        sys.exit(str(e))
