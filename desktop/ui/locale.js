function pref(k) {
  try {
    return localStorage.getItem("zapret-" + k);
  } catch {
    return null;
  }
}
function setPref(k, v) {
  localStorage.setItem("zapret-" + k, v);
}
const english = pref("language") === "en";
document.documentElement.classList.toggle("light", pref("theme") === "light");

if (english) document.documentElement.lang = "en";
const strings = {
  Обзор: "Overview",
  Стратегии: "Strategies",
  Фильтры: "Filters",
  Списки: "Lists",
  Тестирование: "Testing",
  Диагностика: "Diagnostics",
  Обновления: "Updates",
  Настройки: "Settings",
  Выключен: "Off",
  "TCP и UDP": "TCP and UDP",
  "Только TCP": "TCP only",
  "Только UDP": "UDP only",
  "Все адреса": "All addresses",
  "По списку": "From list",
  Закрыть: "Close",
  Отмена: "Cancel",
  "Не удалось выполнить действие": "Action failed",
  "Применяем изменения…": "Applying changes…",
  "Подтвердите действие в системном окне, если потребуется.":
    "Confirm in the system dialog if prompted.",
  Проверено: "Checked",
  из: "of",
  "Перед отправкой проверьте сетевые адреса в отчёте.":
    "Check network addresses before sharing this report.",
  "Сохранить отчёт": "Save report",
  Готово: "Done",
  "Журнал службы": "Service log",
  "Служба удалена": "Service removed",
  Инструменты: "Tools",
  "Время работы  ·": "Uptime ·",
  "Игровой фильтр": "Game filter",
  "Фильтр IPSet": "IPSet filter",
  "Служба работает": "Service running",
  "Первый запуск": "First launch",
  "Ошибка службы": "Service failed",
  "Служба остановлена": "Service stopped",
  "Системная служба Zapret": "Zapret system service",
  "Установите службу для запуска Zapret": "Install the service to start Zapret",
  Остановить: "Stop",
  Запустить: "Start",
  "Установить службу": "Install service",
  Перезапустить: "Restart",
  Управление: "Controls",
  Стратегия: "Strategy",
  Автозапуск: "Start at boot",
  "Запускать службу при загрузке системы":
    "Start the service when the system boots",
  "Все настройки": "All settings",
  "Совпадений нет": "No results",
  Журнал: "Log",
  "Свернуть в трей": "Minimize to tray",
  "Обновить состояние": "Refresh status",
  Сравнить: "Compare",
  "Образцы UDP": "UDP samples",
  Игры: "Games",
  "Изменения применяются с перезапуском активной службы.":
    "Changes restart the running service.",
  "Отсутствуют команды ·": "Missing commands ·",
  "Все системные команды доступны": "All system commands available",
  "Проверить систему": "Check system",
  "Профиль, сетевые интерфейсы, DNS и очередь NFQUEUE":
    "Profile, interfaces, DNS and NFQUEUE",
  "Последние 100 записей systemd": "Last 100 systemd entries",
  "Очистить кэш": "Clear cache",
  "Stable, PTB, Canary и Development": "Stable, PTB, Canary and Development",
  "Открыть последний выпуск на GitHub": "Open latest release on GitHub",
  "Завершить восстановление": "Finish recovery",
  "Обновить службу": "Update service",
  "Версия службы ·": "Service version ·",
  "· сохранить настройки и списки": "· keep settings and lists",
  "Откатить службу": "Roll back service",
  "Вернуть предыдущую версию с её списками и настройками":
    "Restore the previous version, settings and lists",
  "Проверить версию": "Check version",
  "Исходная сборка Flowseal 2.0.0": "Original Flowseal 2.0.0 release",
  "Проверять при запуске": "Check on startup",
  "Показывать доступную версию без автоустановки":
    "Show available versions without installing",
  "Сетевые списки": "Network lists",
  "Обновить IPSet": "Update IPSet",
  "Загрузить подсети Flowseal и включить режим «По списку»":
    "Load Flowseal subnets and use list mode",
  "Обновить hosts": "Update hosts",
  "Просмотреть записи перед добавлением": "Review entries before adding",
  "Убрать записи Zapret из hosts": "Remove Zapret entries from hosts",
  "При загрузке системы": "When the system boots",
  "Проверять обновления": "Check for updates",
  "При открытии приложения": "When opening the app",
  Интерфейс: "Appearance",
  Оформление: "Theme",
  "Светлая или тёмная тема": "Light or dark appearance",
  Светлая: "Light",
  Тёмная: "Dark",
  "Язык / Language": "Language",
  Русский: "Русский",
  Уведомления: "Notifications",
  "Показывать результаты операций": "Show operation results",
  Анимации: "Animations",
  "Отключены в настройках системы": "Disabled by system settings",
  "Волна и переходы между разделами": "Wave and page transitions",
  "Параметры службы": "Service preferences",
  "Экспорт настроек": "Export settings",
  "Сохранить параметры в JSON": "Save preferences as JSON",
  "Импорт настроек": "Import settings",
  "Выбрать файл JSON": "Choose a JSON file",
  "Сбросить настройки": "Reset settings",
  "Списки останутся без изменений": "Keep existing lists",
  "Системная служба": "System service",
  "Переустановить службу": "Reinstall service",
  "Восстановить файл systemd и перезапустить":
    "Restore systemd unit and restart",
  "Удалить службу": "Remove service",
  "С резервной копией настроек": "Back up preferences",
  "О приложении": "About",
  "Закрытие окна не останавливает запущенную службу.":
    "Closing the window keeps the service running.",
  "Мои домены": "My domains",
  "Добавьте свои домены для обработки.": "Add domains to process.",
  "Мои исключения": "My exclusions",
  "Эти домены будут исключены из обработки.": "Skip these domains.",
  "Мои исключения IP": "My IP exclusions",
  "Исключите отдельные адреса или целые подсети.":
    "Exclude individual addresses or subnets.",
  "Основные домены": "Main domains",
  "Общий список доменов для стратегий Zapret.":
    "Shared domain list for Zapret strategies.",
  "Google и YouTube": "Google and YouTube",
  "Домены сервисов Google и видеопотоков YouTube.":
    "Google services and YouTube streams.",
  Исключения: "Exclusions",
  "Общие исключения для доменных стратегий.": "Shared domain exclusions.",
  "Активный IPSet": "Active IPSet",
  "Сохранение меняет режим фильтра. Обновление IPSet заменит этот файл.":
    "Saving changes the filter mode. Updating IPSet replaces this file.",
  "Исключения IP": "IP exclusions",
  "Локальные и служебные сети, исключённые из обработки.":
    "Local and reserved networks excluded from processing.",
  "Резервный IPSet": "Backup IPSet",
  "Применяется в режиме «По списку». При выходе из него копия заменяется активным списком.":
    "Used in list mode. Leaving this mode replaces the backup with the active list.",
  Личные: "Personal",
  Домены: "Domains",
  "IP-адреса": "IP addresses",
  "Открыть предыдущую версию": "Open previous version",
  "Один IP или CIDR": "One IP or CIDR",
  "Один домен": "One domain",
  "на строку.": "per line.",
  "— комментарий.": "for comments.",
  "Предыдущее совпадение": "Previous match",
  "Следующее совпадение": "Next match",
  "Загрузка…": "Loading…",
  Сбросить: "Discard",
  Сохранить: "Save",
  "Установить службу для правки": "Install service to edit",
  "Записей —": "Entries —",
  "Не сохранено": "Unsaved",
  "Только чтение": "Read only",
  "Нет совпадений": "No matches",
  Найдено: "Found",
  "История изменений": "Revision history",
  Версия: "Version",
  Открыть: "Open",
  "Файл изменился. Обновите список перед восстановлением.":
    "File changed. Refresh the list before restoring.",
  "Открыть предыдущую версию?": "Open previous version?",
  "Она заменит текст в редакторе. Изменения попадут на диск только после сохранения.":
    "This replaces the text in the editor. Save to write to disk.",
  "Обрывов 16–20 КБ —": "16–20 KB drops —",
  ответов: "responses",
  "Результаты проверки": "Test results",
  "По числу ответов HTTP и TLS. Ответ с ошибкой сайта тоже учитывается.":
    "Ranked by HTTP and TLS responses, including site errors.",
  "HTTP, TLS и ping": "HTTP, TLS and ping",
  "DPI · 16–20 КБ": "DPI · 16–20 KB",
  "Начать тест": "Run test",
  "На время проверки служба приостановится. После теста вернутся прежние настройки.":
    "Testing pauses the service and then restores your settings.",
  "Стратегии для проверки": "Strategies to test",
  "Снять выбор": "Deselect all",
  "Выбрать все": "Select all",
  История: "History",
  "Обновить службу?": "Update service?",
  "Служба не установлена": "Service not installed",
  "Восстановить файлы службы?": "Restore service files?",
  "Установить системную службу и включить автозапуск?":
    "Install the service and enable startup at boot?",
  Установить: "Install",
  "Устанавливаем службу…": "Installing service…",
  "Сохраните или сбросьте черновики.": "Save or discard drafts first.",
  "Применить настройки?": "Apply settings?",
  Применить: "Apply",
  "Сбросить настройки?": "Reset settings?",
  "Откатить службу?": "Roll back service?",
  "Вернутся параметры и списки из резервной копии.":
    "Restore settings and lists from backup.",
  "Перед обновлением будет создана резервная копия. Активная служба перезапустится.":
    "The update creates a backup and restarts the running service.",
  Продолжить: "Continue",
  "Состояние обновлено": "Status updated",
  "Версия Flowseal": "Flowseal version",
  "Исходная сборка — 2.0.0": "Original release — 2.0.0",
  "Последняя версия на GitHub —": "Latest GitHub release —",
  "Сбросить правки?": "Discard changes?",
  "Заново откроется файл с диска. Черновики других файлов сохранятся.":
    "Reload this file from disk and keep other drafts.",
  "Кэш Discord не найден": "Discord cache not found",
  "Очистить кэш Discord?": "Clear Discord cache?",
  "Сначала закройте Discord. Будут удалены только эти каталоги.":
    "Close Discord first. Only the following directories will be removed.",
  Очистить: "Clear",
  "Код ответа, байты и секунды": "Response code, bytes and seconds",
  "Применить стратегию": "Apply strategy",
  "Смена стратегии перезапустит активную службу.":
    "Switching strategies restarts the running service.",
  Профиль: "Profile",
  "Применить стратегию и перезапустить службу, если она активна?":
    "Apply this strategy and restart the service if running?",
  "Порты через запятую или диапазон, например 1024-5000,8000.":
    "Separate ports with commas or use a range, e.g. 1024-5000,8000.",
  Протоколы: "Protocols",
  Порты: "Ports",
  "Проверьте диапазон портов от 1 до 65535": "Check port range from 1 to 65535",
  "«Все адреса» снимает ограничение по подсетям. Это может увеличить нагрузку.":
    "All addresses removes subnet filtering and may increase load.",
  "Выберите режим обработки соединений Googlevideo.":
    "Choose a Googlevideo connection mode.",
  Режим: "Mode",
  "Образец для игр": "Game sample",
  "Образец для Discord": "Discord sample",
  "Текущий файл —": "Current file —",
  пользовательский: "custom",
  "Образец UDP": "UDP sample",
  Заменить: "Replace",
  "Сохраните или сбросьте черновики в разделе «Списки» перед удалением службы.":
    "Save or discard drafts in Lists before removing the service.",
  "Удалить службу?": "Remove service?",
  "Служба остановится. Записи Zapret будут удалены из hosts, настройки останутся в резервной копии. Окно приложения сохранится.":
    "The service will stop. Zapret hosts entries will be removed and settings backed up. The app will stay open.",
  Удалить: "Remove",
  "Переустановить службу?": "Reinstall service?",
  "Файл systemd будет восстановлен, служба запустится с текущими настройками.":
    "Restore the systemd unit and start the service with current settings.",
  Переустановить: "Reinstall",
  "Изменения /etc/hosts": "Changes to /etc/hosts",
  "Просмотрите записи Flowseal. Существующий блок Zapret будет заменён. Сохранится резервная копия.":
    "Check Flowseal entries. The existing Zapret block will be backed up and replaced.",
  Добавить: "Add",
  "Убрать записи?": "Remove entries?",
  "Будет удалён только блок Zapret из /etc/hosts.":
    "Only the Zapret block in /etc/hosts will be removed.",
  Убрать: "Remove",
  "Выберите хотя бы одну стратегию": "Select at least one strategy",
  "Начать тест?": "Start test?",
  "Выбрано стратегий —": "Selected strategies —",
  ". Будут отправлены сетевые запросы.": ". This will send network requests.",
  "На время проверки IPSet переключится в режим «Все адреса».":
    "IPSet will switch to all addresses during testing.",
  "Не закрывайте приложение до завершения.":
    "Keep the app open until testing finishes.",
  Начать: "Start",
  "Проверяем стратегии…": "Testing strategies…",
  "Версия Flowseal на GitHub —": "Flowseal release on GitHub —",
  "Поиск по 24 стратегиям": "Search 24 strategies",
  "Поиск в файле": "Find in file",
  "Файл из lists": "List file",
  Поиск: "Search",
  "Служба обновлена до": "Service updated to",
  "Настройки применены": "Settings applied",
  "Сохранено —": "Saved —",
  "Служба восстановлена": "Service restored",
  "Системный трей недоступен. Проверьте поддержку AppIndicator.":
    "System tray unavailable. Check AppIndicator support.",
};
const keys = Object.keys(strings).sort((a, b) => b.length - a.length);
function translate(text) {
  if (!english || typeof text !== "string") return text;
  if (Object.hasOwn(strings, text)) return strings[text];
  for (const key of keys)
    if (text.includes(key)) text = text.replaceAll(key, strings[key]);
  return text;
}
