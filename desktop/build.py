"""Build the Ubuntu .deb using the Python standard library."""

from pathlib import Path
import argparse, hashlib, io, sys, tarfile, zipfile, gzip

here = Path(__file__).resolve().parent
out = here.parent / "dist"
out.mkdir(exist_ok=True)
root = "usr/lib/zapret-desktop/"
files = {}
parser = argparse.ArgumentParser()
parser.add_argument("--arch", choices=["amd64", "arm64"], default="amd64")
arch = parser.parse_args().arch
sys.path.insert(0, str(here.parent / "zapret-linux"))
from zapret import HASHES

target = {"amd64": "x86_64", "arm64": "arm64"}[arch]
engine = "engines/linux-" + target
binary = here.parent / "zapret-linux" / engine
if (
    not binary.is_file()
    or hashlib.sha256(binary.read_bytes()).hexdigest() != HASHES[target]
):
    sys.exit(f"Missing or invalid nfqws2 engine: {binary}")


def add(name, data, mode=0o644):
    files[name] = (data.encode() if isinstance(data, str) else data, mode)


def tree(folder, target):
    for p in sorted(folder.rglob("*")):
        if not p.is_file() or any(
            x.startswith(".") or x == "__pycache__" for x in p.relative_to(folder).parts
        ):
            continue
        rel = p.relative_to(folder).as_posix()
        if rel.startswith("test_") or (
            rel.startswith("engines/linux-") and rel != engine
        ):
            continue
        data = p.read_bytes()
        if p.suffix in (".sh", ".py", ".service", ".css", ".js", ".html"):
            data = data.replace(b"\r\n", b"\n")
        add(
            target + rel,
            data,
            0o755
            if p.name in ["controller.py", "app.py", "zapret.py", "install.sh"]
            or p.name.startswith("linux-")
            else 0o644,
        )


tree(here.parent / "zapret-linux", root + "core/")
tree(here / "ui", root + "ui/")
for p in ["controller.py", "app.py"]:
    add(root + p, (here / p).read_bytes().replace(b"\r\n", b"\n"), 0o755)
add(
    "usr/bin/zapret-desktop",
    '#!/bin/sh\nexec /usr/lib/zapret-desktop/app.py "$@"\n',
    0o755,
)
add(
    "usr/share/icons/hicolor/scalable/apps/zapret-desktop.svg",
    (here / "ui/icon.svg").read_bytes(),
)
add(
    "usr/share/applications/zapret-desktop.desktop",
    """[Desktop Entry]
Type=Application
Name=Zapret
Comment=РЈРїСЂР°РІР»РµРЅРёРµ СЃР»СѓР¶Р±РѕР№ Zapret
Exec=zapret-desktop
Icon=zapret-desktop
Terminal=false
Categories=Network;Settings;
StartupWMClass=zapret-desktop
""",
)
control = f"""Package: zapret-desktop
Version: 1.3.0
Architecture: {arch}
Maintainer: Zapret Desktop <local@localhost>
Section: net
Priority: optional
Installed-Size: {sum(len(b) for b, m in files.values()) // 1024 + 160}
Depends: python3 (>= 3.10), python3-gi, gir1.2-gtk-3.0, gir1.2-webkit2-4.1, pkexec, systemd, nftables, kmod, curl, iputils-ping, ca-certificates, iproute2, procps
Recommends: gir1.2-ayatanaappindicator3-0.1, libnotify-bin
Description: Desktop manager for Zapret on {arch}
 Local graphical manager for Flowseal 2.0.0 profiles with nfqws2.
"""


def tar(items):
    buf = io.BytesIO()
    with tarfile.open(fileobj=buf, mode="w", format=tarfile.GNU_FORMAT) as t:
        directories = sorted(
            {
                folder.as_posix()
                for name in items
                for folder in Path(name).parents
                if folder.as_posix() != "."
            }
        )
        for directory in directories:
            entry = tarfile.TarInfo("./" + directory + "/")
            entry.type = tarfile.DIRTYPE
            entry.mode = 0o755
            entry.uname = entry.gname = "root"
            t.addfile(entry)
        for name, (data, mode) in items.items():
            f = tarfile.TarInfo("./" + name)
            f.size = len(data)
            f.mode = mode
            f.uname = f.gname = "root"
            t.addfile(f, io.BytesIO(data))
    return gzip.compress(buf.getvalue(), mtime=0)


with (out / "zapret-desktop.deb").open("wb") as f:
    f.write(b"!<arch>\n")
    for n, b in [
        ("debian-binary", b"2.0\n"),
        ("control.tar.gz", tar({"control": (control.encode(), 0o644)})),
        ("data.tar.gz", tar(files)),
    ]:
        f.write(f"{n:<16}{0:<12}{0:<6}{0:<6}100644  {len(b):<10}\x60\n".encode() + b)
        if len(b) % 2:
            f.write(b"\n")
with zipfile.ZipFile(out / "zapret-desktop-source.zip", "w", zipfile.ZIP_DEFLATED) as z:
    for folder in [here, here.parent / "zapret-linux"]:
        for p in sorted(folder.rglob("*")):
            if p.is_file() and not any(
                x.startswith(".") or x == "__pycache__"
                for x in p.relative_to(folder).parts
            ):
                z.write(p, p.relative_to(here.parent))
