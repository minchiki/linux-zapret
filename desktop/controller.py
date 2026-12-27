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

FILES = [
    "list-general-user.txt",
    "list-exclude-user.txt",
    "ipset-exclude-user.txt",
    "list-general.txt",
    "list-google.txt",
    "list-exclude.txt",
    "ipset-all.txt",
    "ipset-exclude.txt",
    "ipset-all.txt.backup",
]
MAX_LIST = 8_000_000
# An escaped JSON request can be several times larger than its UTF-8 payload.
MAX_REQUEST = 6 * MAX_LIST + 4096


def list_path(d):
    directory = z.ROOT / "lists"
    path = directory / FILES[index(d)]
    if directory.is_symlink() or path.is_symlink():
        raise ValueError("Редактирование символических ссылок отключено")
    return path


def previous_path(path):
    directory = z.ROOT / "list-history"
    if directory.is_symlink():
        raise ValueError("Недопустимый каталог резервных копий")
    return directory / path.name


def file_data(path):
    raw = path.read_bytes()
    if len(raw) > MAX_LIST:
        raise ValueError("Файл больше 8 МБ")
    return {
        "text": raw.decode("utf-8-sig").replace("\r\n", "\n"),
        "revision": hashlib.sha256(raw).hexdigest(),
    }


VERSION = "1.3.0"


def latest():
    info = json.loads(
        z.download("https://api.github.com/repos/minchiki/linux-zapret/releases/latest")
    )
    tag = info["tag_name"]
    if not re.fullmatch(r"v[0-9]{1,5}\.[0-9]{1,5}\.[0-9]{1,5}", tag):
        raise ValueError("Unexpected release tag")
    if tuple(map(int, tag[1:].split("."))) <= tuple(map(int, VERSION.split("."))):
        return None
    for asset in info["assets"]:
        if asset["name"] == "zapret-desktop.deb" and re.fullmatch(
            r"sha256:[0-9a-f]{64}", asset.get("digest") or ""
        ):
            return dict(tag=tag, digest=asset["digest"][7:])
    raise ValueError("Missing release checksum")


def fetch_deb(tag):
    from urllib.request import urlopen
    import tempfile

    release = latest()
    if not release or tag != release["tag"]:
        raise ValueError("Refresh the release information")
    with urlopen(
        f"https://github.com/minchiki/linux-zapret/releases/download/{tag}/zapret-desktop.deb",
        timeout=30,
    ) as r:
        raw = r.read(32_000_001)
    if len(raw) > 32_000_000 or hashlib.sha256(raw).hexdigest() != release["digest"]:
        raise ValueError("SHA-256 mismatch")
    cache = Path.home() / ".cache/zapret-desktop"
    cache.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=cache, delete=False, suffix=".deb") as f:
        f.write(raw)
    return Path(f.name)


def dependencies():
    return [
        x
        for x in (
            "systemctl",
            "nft",
            "curl",
            "ping",
            "modprobe",
            "pkexec",
            "ip",
            "sysctl",
        )
        if not shutil.which(x)
    ]


def snapshots():
    return LIVE.with_name(".zapret-desktop")


def safe_tree(folder):
    for p in (folder, *folder.rglob("*")):
        if (
            p.is_symlink()
            or p.stat().st_uid
            or p.stat().st_mode & 0o022
            or not (p.is_dir() or p.is_file())
        ):
            raise ValueError(f"Недопустимый владелец, права или тип файла: {p}")


def maintenance(action):
    import tempfile

    store = snapshots()
    store.mkdir(mode=0o755, exist_ok=True)
    if store.is_symlink() or store.stat().st_uid or store.stat().st_mode & 0o022:
        raise ValueError("Небезопасный каталог резервных копий")
    backup = store / "previous"
    old = store / "pending"
    link = Path("/usr/local/bin/zapret-dy")
    if (
        link.is_symlink()
        and link.readlink() != LIVE / "zapret.py"
        or link.exists()
        and not link.is_symlink()
    ):
        raise ValueError("Путь zapret-dy занят другой программой")
    if old.exists():
        recover(old, store)
        return "Прерванная операция отменена. Повторите обновление."
    if not (LIVE / "zapret.py").is_file() or UNIT.is_symlink():
        raise ValueError("Не удалось определить установленную службу")
    safe_tree(LIVE)
    missing = dependencies()
    if missing:
        raise ValueError("Не найдены команды: " + ", ".join(missing))
    source = backup if action == "rollback" else BUNDLE
    if not (source / "zapret.py").is_file():
        raise ValueError("Нет копии для восстановления")
    safe_tree(source)
    with tempfile.TemporaryDirectory(dir=store) as tmp:
        Path(tmp).chmod(0o711)  # dry-run reads lists after dropping privileges
        stage = Path(tmp) / "new"
        shutil.copytree(source, stage)
        if action != "rollback":
            for folder in ("lists", "list-history"):
                if (LIVE / folder).is_dir():
                    shutil.copytree(LIVE / folder, stage / folder, dirs_exist_ok=True)
            for item in [
                "settings.json",
                "bin/ACTIVE_GAME_UDP.bin",
                "bin/ACTIVE_DISCORD_UDP.bin",
                *(p.name for p in LIVE.glob("test-*.json")),
            ]:
                if (LIVE / item).is_file():
                    shutil.copy2(LIVE / item, stage / item)
            (stage / "VERSION").write_text(VERSION)
        call("/usr/bin/python3", "-I", str(stage / "zapret.py"), "check")
        active = z.active()
        unit = UNIT.read_bytes() if UNIT.exists() else (BUNDLE / UNIT.name).read_bytes()
        z.atomic(store / "unit", unit)
        z.atomic(store / "active", str(int(active)).encode())
        newunit = (
            (store / "previous.unit").read_bytes()
            if action == "rollback"
            else (BUNDLE / UNIT.name).read_bytes()
        )
        if active:
            call("systemctl", "stop", z.UNIT)
        try:
            LIVE.rename(old)
            stage.rename(LIVE)
            z.atomic(UNIT, newunit)
            if not link.is_symlink():
                link.symlink_to(LIVE / "zapret.py")
            call("systemctl", "daemon-reload")
            if active:
                call("systemctl", "start", z.UNIT)
            if backup.exists():
                shutil.rmtree(backup)
            z.atomic(store / "previous.unit", unit)
            old.rename(backup)
        except Exception:
            if old.exists():
                recover(old, store)
            elif active:
                call("systemctl", "start", z.UNIT)
            raise
    return (
        "Служба восстановлена"
        if action == "rollback"
        else "Служба обновлена до " + VERSION
    )


def recover(old, store):
    safe_tree(old)
    call("systemctl", "stop", z.UNIT, check=False)
    if LIVE.exists():
        import tempfile

        failed = Path(tempfile.mkdtemp(dir=store))
        LIVE.rename(failed / "failed")
    z.atomic(UNIT, (store / "unit").read_bytes())
    old.rename(LIVE)
    call("systemctl", "daemon-reload")
    if (store / "active").read_bytes() == b"1":
        call("systemctl", "start", z.UNIT)


def import_settings(data):
    if (
        not isinstance(data, dict)
        or set(data) != set(z.DEFAULT)
        or any(type(data[k]) != type(v) for k, v in z.DEFAULT.items())
    ):
        raise ValueError("Некорректный формат настроек")
    return z.validate(data)


def record_history(path, previous, old):
    for n in range(4, 0, -1):
        src = previous if n == 1 else previous.with_name(path.name + "." + str(n - 1))
        if src.is_file() and not src.is_symlink():
            os.replace(src, previous.with_name(path.name + "." + str(n)))
    z.atomic(previous, old)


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
        repair=(LIVE / "zapret.py").exists() or (snapshots() / "pending").exists(),
        pending=(snapshots() / "pending").exists(),
        rollback=(snapshots() / "previous/zapret.py").is_file(),
        release=(LIVE / "VERSION").read_text().strip()
        if (LIVE / "VERSION").is_file()
        else "≤ 1.2",
        missing=dependencies(),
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
        return file_data(list_path(d))["text"]
    if action == "document":
        path = list_path(d)
        previous = previous_path(path)
        doc = file_data(path)
        doc["history"] = previous.is_file() and not previous.is_symlink()
        doc["versions"] = []
        for n in range(5):
            item = previous if n == 0 else previous.with_name(path.name + "." + str(n))
            if item.is_file() and not item.is_symlink():
                doc["versions"].append({"index": n, "date": int(item.stat().st_mtime)})
        if d.get("previous"):
            n = d.get("number", 0)
            if type(n) != int or not 0 <= n < 5:
                raise ValueError("Нет версии")
            if n:
                previous = previous.with_name(path.name + "." + str(n))
            if previous.is_symlink():
                raise ValueError("Недопустимый путь")
            if not doc["history"]:
                raise ValueError("Нет сохранённой копии")
            doc["text"] = file_data(previous)["text"]
        return doc
    if action == "cache":
        return [str(p) for p in cache_paths()]
    if action == "clear":
        for p in cache_paths():
            if str(p) in d["paths"]:
                shutil.rmtree(p)
        return "Кэш очищен"
    if action == "latest":
        return latest()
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
    name = FILES[index(d)]
    text = d["text"]
    if not isinstance(text, str) or len(text.encode()) > MAX_LIST or "\x00" in text:
        raise ValueError("Требуется текстовый файл до 8 МБ")
    is_ip = name.startswith("ipset-")
    lines = text.splitlines()
    actual = False
    for n, line in enumerate(lines, 1):
        value = line.strip()
        if not value or value.startswith("#"):
            continue
        actual = True
        try:
            if is_ip:
                if "%" in value:
                    raise ValueError()
                ipaddress.ip_network(value, strict=False)
            elif not re.fullmatch(r"\^?[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*", value):
                raise ValueError()
        except ValueError:
            raise ValueError(f"{name} · некорректная запись в строке {n}")
        lines[n - 1] = value
    if not actual:
        if name.endswith("-user.txt"):
            lines.append("203.0.113.113/32" if is_ip else "domain.example.abc")
        else:
            raise ValueError(
                "Оставьте хотя бы одну запись. Для отключения IPSet используйте раздел «Фильтры»."
            )
    result = ("\n".join(lines) + "\n").encode()
    if len(result) > MAX_LIST:
        raise ValueError("Файл больше 8 МБ")
    return result


def save_list(d, c):
    path = list_path(d)
    data = userlist(d)
    old = path.read_bytes()
    if hashlib.sha256(old).hexdigest() != d.get("revision"):
        raise ValueError(
            "Файл изменился на диске. Скопируйте нужные правки и нажмите «Сбросить», чтобы загрузить актуальную версию."
        )
    if data == old:
        return "Изменений нет"
    previous = previous_path(path)
    previous.parent.mkdir(exist_ok=True)
    if path == z.BACKUP:
        z.atomic(path, data)
    else:
        z.change(path, data, c)
    try:
        record_history(path, previous, old)
    except OSError:
        return "Файл сохранён, но создать резервную копию не удалось"
    return "Сохранено — " + path.name


def read_request(stream):
    line = stream.readline(MAX_REQUEST + 1)
    if len(line) > MAX_REQUEST:
        raise ValueError("Слишком большой запрос")
    return json.loads(line)


def admin(action, d):
    installed = sync()
    if action in ("upgrade", "rollback"):
        return maintenance(action)
    if action == "install":
        if (snapshots() / "pending").exists() or (LIVE / "zapret.py").exists():
            return maintenance("upgrade")
        if installed:
            raise ValueError("Служба уже установлена")
        call("/bin/sh", str(BUNDLE / "install.sh"))
        return "Служба установлена и запущена"
    if not installed:
        raise ValueError("Сначала установите службу на странице «Обзор»")
    c = z.config()
    if action in ("reset", "import"):
        new = import_settings(z.DEFAULT if action == "reset" else d["settings"])
        z.atomic(LIVE / "settings.previous.json", json.dumps(c).encode())
        z.change(z.CONFIG, json.dumps(new).encode(), new)
        return "Настройки применены"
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
        return save_list(d, c)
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
            req = read_request(sys.stdin.buffer)
            print(admin(req["action"], req["data"]))
    except Exception as e:
        sys.exit(str(e))
