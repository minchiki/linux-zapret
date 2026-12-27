#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
mode=$1
shift
if [ "$mode" = service ] && [ -x /opt/zapret-dy/zapret.py ]; then
    exec /usr/bin/python3 -B /opt/zapret-dy/zapret.py "$@"
fi
if [ "$mode" = service ]; then
    if [ "$#" -gt 0 ]; then
        echo 'Служба не установлена. Запустите sudo sh service.sh без аргументов.'
        exit 1
    fi
    printf 'Установить системную службу из этой папки и включить автозапуск? [y/N] '
    read -r reply
    case "$reply" in y|Y) ;; *) exit 0;; esac
elif [ "$mode" = run ] && systemctl is-active --quiet zapret-dy.service 2>/dev/null; then
    echo 'Уже работает служба. Выберите профиль в Zapret или остановите службу перед ручным запуском.'
    exit 1
fi
[ "$(id -u)" = 0 ] || { echo 'Запустите скрипт через sudo sh'; exit 1; }
[ "$(uname -m)" = x86_64 ] || { echo 'Нужен Linux x86-64'; exit 1; }
umask 022
# Keep the original archive layout. Stage the CLI tree where nfqws2 can
# still read its lists after dropping privileges, even from a private HOME.
mkdir -p /opt
stage=$(mktemp -d /opt/zapret-archive.XXXXXXXX)
trap 'rm -rf -- "$stage"' EXIT
for dir in bin lists lua profiles engines; do
    mkdir "$stage/$dir"
done
install -m 644 bin/*.bin "$stage/bin/"
install -m 644 lists/*.txt lists/*.backup "$stage/lists/"
install -m 644 lua/*.lua "$stage/lua/"
install -m 644 utils/profiles/*.json "$stage/profiles/"
install -m 644 utils/LICENSE.txt "$stage/engines/"
install -m 755 bin/nfqws2 "$stage/engines/linux-x86_64"
install -m 644 utils/VERSION utils/*-LICENSE.txt utils/zapret.py utils/probes.py utils/targets.txt utils/zapret-dy.service utils/README.md utils/install.sh "$stage/"
chmod 755 "$stage"
case "$mode" in
    service)
        sh "$stage/install.sh"
        /usr/bin/python3 -B /opt/zapret-dy/zapret.py menu ;;
    run|check)
        /usr/bin/python3 -B "$stage/zapret.py" "$mode" "$@" ;;
    *) exit 2 ;;
esac
