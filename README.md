<img src="docs/header.png" alt="Zapret Desktop 1.3.0 для Ubuntu и Debian" width="100%">

<p align="center">
  <a href="https://github.com/minchiki/linux-zapret/releases/download/v1.3.0/zapret-desktop.deb"><img src="docs/deb.png" alt="Скачать программу DEB для x86-64" width="32%"></a>
  <a href="https://github.com/minchiki/linux-zapret/releases/download/v1.3.0/linux-zapret-1.3.0-amd64.zip"><img src="docs/zip.png" alt="Скачать ZIP со скриптами" width="32%"></a>
  <a href="https://github.com/minchiki/linux-zapret/releases/download/v1.3.0/linux-zapret-1.3.0-amd64.rar"><img src="docs/rar.png" alt="Скачать RAR со скриптами" width="32%"></a>
</p>

**Для обычной установки выберите [DEB](https://github.com/minchiki/linux-zapret/releases/download/v1.3.0/zapret-desktop.deb).** Если удобнее запускать отдельные стратегии, скачайте [ZIP](https://github.com/minchiki/linux-zapret/releases/download/v1.3.0/linux-zapret-1.3.0-amd64.zip) или [RAR](https://github.com/minchiki/linux-zapret/releases/download/v1.3.0/linux-zapret-1.3.0-amd64.rar). Оба архива содержат тот же установщик, 24 стратегии и папки из исходной сборки.

[Все выпуски](https://github.com/minchiki/linux-zapret/releases) · [SHA-256](https://github.com/minchiki/linux-zapret/releases/download/v1.3.0/SHA256SUMS.txt) · [Видео интерфейса](dist/preview.mp4) · [Руководство](desktop/README.md)

[Сайт проекта](https://minchiki.github.io/linux-zapret/) · [История версий](CHANGELOG.md) · [Обновление и откат](desktop/README.md#обновление-и-восстановление)

## Установка приложения

Откройте терминал в папке со скачанным файлом. Для установки зависимостей может понадобиться интернет.

```sh
sudo apt install ./zapret-desktop.deb
zapret-desktop
```

В окне Zapret нажмите **Установить службу**. Если служба уже установлена в `/opt/zapret-dy`, приложение подхватит её настройки. После закрытия окна служба продолжит работать.

<img src="dist/Zapret.png" alt="Обзор с состоянием службы, выбранной стратегией и фильтрами" width="100%">

## Запуск из ZIP или RAR

Распакуйте архив целиком. В папке `zapret-discord-youtube-2.0.0-linux` откройте терминал и выберите нужное действие.

| Задача | Команда |
| --- | --- |
| Установить графическое приложение | `sudo sh install.sh` |
| Открыть меню управления службой | `sudo sh service.sh` |
| Запустить General до нажатия Ctrl+C | `sudo sh general.sh` |
| Запустить альтернативный профиль | `sudo sh "general (ALT).sh"` |
| Проверить все 24 стратегии без запуска | `sudo sh utils/launch.sh check` |

Перед ручным запуском остановите активную службу. Скрипты `general*.sh` читают файлы из распакованной папки. Для установки службы со своими списками отредактируйте их перед первым запуском `service.sh`. Установленная служба читает списки из `/opt/zapret-dy/lists`.

<details>
<summary><strong>Что внутри архивов</strong></summary>

```text
zapret-discord-youtube-2.0.0-linux/
├── bin/                  nfqws2 и 27 образцов
├── lists/                домены, IP-адреса и исключения
├── lua/                  6 модулей
├── utils/                профили JSON, тесты и управление
├── general.sh            основная стратегия
├── general (ALT).sh      одна из 23 альтернатив
├── service.sh            аналог service.bat
├── install.sh            установка приложения
├── zapret-desktop.deb    установщик Ubuntu и Debian
└── README.txt            краткая инструкция
```

В меню **Code → Download ZIP** GitHub выдаёт исходный код. Для готовой папки используйте кнопки вверху страницы.

</details>

## Возможности

- Управление службой systemd, автозапуском и журналом событий.
- Сравнение стратегий по HTTP, TLS и ping с сохранением результатов.
- Настройка Game Filter, IPSet, YouTube WS и образцов UDP.
- Редактирование списков, проверка обновлений и предпросмотр изменений hosts.

Волна на главном экране показывает состояние службы. Отключить движение можно в **Настройки → Интерфейс → Анимации**.

## Редактор списков

Откройте **Списки**, выберите один из девяти файлов и внесите изменения. В узком окне файлы выбираются в меню над редактором. После установки службы редактор работает с `/opt/zapret-dy/lists`. Списки в распакованном архиве остаются отдельными.

![Редактор списков Zapret Desktop](docs/lists.png)

**Ctrl+F** открывает поиск, **Enter** выбирает совпадение, **F3** и **Shift+F3** переходят между результатами. **Ctrl+S** сохраняет только открытый файл. Черновики других файлов остаются в памяти до закрытия окна.

Кнопка с часами открывает историю до пяти сохранений каждого списка. Выбранная версия загружается как черновик. Проверьте текст и нажмите **Сохранить**, чтобы восстановить его. Если файл изменился на диске, скопируйте свои правки и нажмите **Сбросить** для повторной загрузки.

## Обновление и откат

После установки нового DEB заново откройте приложение и перейдите в **Обновления → Обновить службу**. Существующая служба хранится отдельно от приложения. Обновление сохраняет настройки, списки и активные образцы. Откат возвращает данные предыдущей установки.

![Обновления](docs/update.png)

## Проверка выпуска

Для проверки подписи скачайте файлы выпуска, включая `SHA256SUMS.txt` и `SHA256SUMS.sigstore.json`. В папке с ними выполните команды с установленным Cosign.

```sh
cosign verify-blob --bundle SHA256SUMS.sigstore.json --certificate-identity https://github.com/minchiki/linux-zapret/.github/workflows/sign.yml@refs/heads/main --certificate-oidc-issuer https://token.actions.githubusercontent.com SHA256SUMS.txt
sha256sum --check --ignore-missing SHA256SUMS.txt
```

## Сборка

Для [приложения](desktop/) нужны Python 3.10+, GTK 3 и WebKitGTK 4.1. [Консольная часть](zapret-linux/) использует nfqws2, nftables и NFQUEUE. Готовые файлы предназначены для x86-64. Проверка проводилась в Debian 12. Превью записано в Chromium с демонстрационными данными.

```sh
python3 desktop/build.py
python3 -m pytest -q desktop zapret-linux
python3 packaging/archives.py
```

Для тестов нужен pytest, для последней команды — утилита `rar`. Исходная сборка [Flowseal 2.0.0](https://github.com/Flowseal/zapret-discord-youtube) использует движок [zapret2](https://github.com/bol-van/zapret2). В комплект Linux входит nfqws2 1.0.9.

## Лицензии

[Код проекта](LICENSE), [материалы Flowseal 2.0.0](zapret-linux/FLOWSEAL-LICENSE.txt) и [движок zapret2](zapret-linux/engines/LICENSE.txt) распространяются по MIT. Для шрифта Inter действует [SIL OFL 1.1](desktop/ui/OFL.txt).
