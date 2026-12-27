#!/bin/sh
set -eu
umask 022
cd "$(dirname "$0")"
[ "$(id -u)" = 0 ] || { echo "Запустите sudo sh install.sh"; exit 1; }
[ -d /run/systemd/system ] || { echo "Требуется Linux с systemd"; exit 1; }
case "$(uname -m)" in x86_64|aarch64|arm64) ;; *) echo "Нужен x86_64 или ARM64"; exit 1;; esac
dest=/opt/zapret-dy
unit=/etc/systemd/system/zapret-dy.service
link=/usr/local/bin/zapret-dy
for item in "$dest" "$unit" "$link"; do
    if [ -e "$item" ] || [ -L "$item" ]; then
        echo "Уже существует $item. Для управления выполните sudo zapret-dy"
        exit 1
    fi
done
if ! (command -v nft && command -v curl && command -v ping && command -v python3 && command -v modprobe) >/dev/null; then
    if command -v apt-get >/dev/null; then
        apt-get update
        apt-get install -y python3 nftables curl ca-certificates iputils-ping kmod
    elif command -v dnf >/dev/null; then
        dnf install -y python3 nftables curl ca-certificates iputils kmod
    elif command -v pacman >/dev/null; then
        pacman -S --needed python nftables curl ca-certificates iputils kmod
    elif command -v zypper >/dev/null; then
        zypper install python3 nftables curl ca-certificates iputils kmod
    else
        echo "Установите Python 3.9+, nftables, curl, ca-certificates, ping и kmod"
        exit 1
    fi
fi
/usr/bin/python3 -c 'import sys; sys.exit(0 if sys.version_info >= (3,9) else "Нужен Python 3.9+")'
modprobe nfnetlink_queue || true
modprobe nft_queue || true
mkdir -p /opt /usr/local/bin
stage=$(mktemp -d /opt/zapret-dy.XXXXXX)
trap 'rm -rf -- "$stage"' EXIT
chmod 755 "$stage"
for dir in bin lua lists profiles engines; do
    install -d -m 755 "$stage/$dir"
    install -m 644 "$dir"/* "$stage/$dir/"
done
install -m 644 VERSION *-LICENSE.txt probes.py targets.txt README.md "$stage/"
install -m 755 zapret.py "$stage/"
chmod 755 "$stage"/engines/linux-*
"$stage/zapret.py" check
"$stage/zapret.py" rules | nft --check -f -
mv "$stage" "$dest"
trap - EXIT
install -m 644 zapret-dy.service "$unit"
ln -s "$dest/zapret.py" "$link"
systemctl daemon-reload
if ! systemctl enable --now zapret-dy.service; then
    systemctl disable --now zapret-dy.service || true
    journalctl -u zapret-dy.service -n 25 --no-pager
    echo "Проверьте sudo zapret-dy diagnose"
    exit 1
fi
echo "Служба запущена. Меню — sudo zapret-dy"
