"""Assemble identical Linux ZIP and RAR bundles from the tested .deb."""

from pathlib import Path
import argparse
import hashlib
import io
import shutil
import stat
import subprocess
import tarfile
import tempfile
import zipfile

HERE = Path(__file__).resolve().parent
DIST = HERE.parent / "dist"
DEB = DIST / "zapret-desktop.deb"
NAME = "zapret-discord-youtube-2.0.0-linux"
STEM = "linux-zapret-1.2.0-amd64"
PREFIX = "./usr/lib/zapret-desktop/core/"


def data_tar():
    with DEB.open("rb") as f:
        if f.read(8) != b"!<arch>\n":
            raise ValueError("Not a Debian package")
        while header := f.read(60):
            size = int(header[48:58])
            data = f.read(size)
            if header.startswith(b"data.tar."):
                return tarfile.open(fileobj=io.BytesIO(data))
            f.read(size % 2)
    raise ValueError("Missing data archive")


def assemble(root):
    def put(name, data):
        file = root / name
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_bytes(data)
        if file.suffix == ".sh" or file.name == "nfqws2":
            file.chmod(0o755)

    def shell(name, line):
        put(name, ('#!/bin/sh\nset -eu\ncd "$(dirname "$0")"\n' + line + "\n").encode())

    with data_tar() as archive:
        for entry in archive:
            if not entry.isfile() or not entry.name.startswith(PREFIX):
                continue
            name = entry.name[len(PREFIX) :]
            if ".." in name.split("/") or name.startswith("/"):
                raise ValueError(name)
            if name.startswith("profiles/"):
                slug = Path(name).stem
                suffix = slug[8:].replace("-", " ").upper()
                script = "general" + (f" ({suffix})" if suffix else "") + ".sh"
                shell(script, f'exec sh utils/launch.sh run "{slug}"')
            if name == "engines/linux-x86_64":
                target = "bin/nfqws2"
            elif name.startswith(("lua/", "lists/", "bin/")):
                target = name
            else:
                target = "utils/" + name.removeprefix("engines/")
            put(target, archive.extractfile(entry).read())
    if len(list(root.glob("general*.sh"))) != 24 or not (root / "bin/nfqws2").is_file():
        raise ValueError("Expected 24 strategies and the amd64 engine")
    put(DEB.name, DEB.read_bytes())
    for name in ("launch.sh", "README.txt"):
        put(
            "utils/launch.sh" if name.endswith(".sh") else name,
            (HERE / name).read_bytes().replace(b"\r\n", b"\n"),
        )
    shell("service.sh", 'exec sh utils/launch.sh service "$@"')
    shell("install.sh", "exec apt install ./zapret-desktop.deb")


def build(rar):
    with tempfile.TemporaryDirectory() as temp:
        base = Path(temp)
        root = base / NAME
        assemble(root)
        with zipfile.ZipFile(base / "bundle.zip", "w", zipfile.ZIP_DEFLATED) as z:
            for file in sorted(root.rglob("*")):
                if not file.is_file():
                    continue
                info = zipfile.ZipInfo(file.relative_to(base).as_posix())
                exe = file.suffix == ".sh" or file.name == "nfqws2"
                info.create_system = 3
                info.external_attr = (stat.S_IFREG | (0o755 if exe else 0o644)) << 16
                z.writestr(info, file.read_bytes(), compress_type=zipfile.ZIP_DEFLATED)
        subprocess.run(
            [rar, "a", "-idq", "-m4", "bundle.rar", NAME], cwd=base, check=True
        )
        subprocess.run([rar, "t", "-idq", "bundle.rar"], cwd=base, check=True)
        for ext in (".rar", ".zip"):
            shutil.copyfile(base / ("bundle" + ext), DIST / (STEM + ext))
    assets = [DEB, DIST / (STEM + ".zip"), DIST / (STEM + ".rar")]
    (DIST / "SHA256SUMS.txt").write_bytes(
        "".join(
            f"{hashlib.sha256(f.read_bytes()).hexdigest()}  {f.name}\n" for f in assets
        ).encode()
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--rar", default="rar", help="Path to RAR command-line tool")
    build(parser.parse_args().rar)
