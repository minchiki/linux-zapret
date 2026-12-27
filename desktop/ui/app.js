"use strict";
const $ = (q) => document.querySelector(q),
  all = (q) => [...document.querySelectorAll(q)];
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (x) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        x
      ],
  );
const paths = {
  home: "M3 4h7v7H3z M14 4h7v4h-7z M3 15h7v5H3z M14 12h7v8h-7z",
  layers: "M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5",
  sliders:
    "M3 7h3m4 0h11M3 17h11m4 0h3 M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M18 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  list: "M8 5h13M8 12h13M8 19h13M3 5h.3M3 12h.3M3 19h.3",
  pulse: "M2 12h5l3-9 4 18 3-9h5",
  test: "M9 3h6M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 13h8",
  refresh: "M20 10a8 8 0 1 0-1 7M20 4v6h-6",
  gear: "M10 3l.6-1h2.8L15 5l2 .8 3-.1 1.5 2.8L20 11v2l1.5 2.5-1.5 2.8-3-.1-2 .8-1.6 3h-2.8L9 19l-2-.8-3 .1-1.5-2.8L4 13v-2L2.5 8.5 4 5.7l3 .1L9 5z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0",
  power: "M12 2v10 M6.5 5.5a9 9 0 1 0 11 0",
  right: "M9 6l6 6-6 6",
  down: "M6 9l6 6 6-6",
  close: "M6 6l12 12M6 18L18 6",
  game: "M7 6h10q4 0 5 11 0 5-6-1H8q-6 6-6 1Q3 6 7 6zM6 11h4m-2-2v4m7-2h.1m2.5-1.7h.1",
  globe:
    "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20",
  video: "M5 5h14q3 0 3 7t-3 7H5q-3 0-3-7t3-7zM10 9l5 3-5 3z",
  check: "M4 12l5 5L20 6",
  arrow: "M4 12h16m-6-6 6 6-6 6",
  terminal: "M3 4h18v16H3z M7 9l3 3-3 3m6 0h4",
  file: "M5 3h9l5 5v13H5z M14 3v6h5M9 13h6m-6 4h5",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  trash: "M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7",
  clock: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M12 6v6l4 2",
};
const icon = (k) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' +
  paths[k] +
  '"/></svg>';
const pages = {
  home: "Обзор",
  layers: "Стратегии",
  sliders: "Фильтры",
  list: "Списки",
  test: "Тестирование",
  pulse: "Диагностика",
  download: "Обновления",
  gear: "Настройки",
};
const games = {
    disabled: "Выключен",
    all: "TCP и UDP",
    tcp: "Только TCP",
    udp: "Только UDP",
  },
  ips = { none: "Выключен", any: "Все адреса", loaded: "По списку" },
  modes = {
    disabled: "Выключен",
    "ws-disorder": "WS Disorder",
    "ws-disorder2": "WS Disorder 2",
    "ws-fake": "WS Fake",
  };
const label = (n) => "General" + n.slice(7).replaceAll("-", " ").toUpperCase();
const drafts = new Map();
let page = "home",
  s,
  seq = 0,
  pending = new Map(),
  toastTimer,
  busy = false,
  version = "",
  last = 0,
  selection = new Set(),
  file = 0,
  answer;
function api(action, data = {}) {
  return new Promise((ok, no) => {
    const id = ++seq;
    pending.set(id, { ok, no });
    window.webkit.messageHandlers.native.postMessage(
      JSON.stringify({ id, action, data }),
    );
  });
}
window.receive = ([id, result, error]) => {
  const p = pending.get(id);
  if (p) {
    pending.delete(id);
    error ? p.no(Error(error)) : p.ok(result);
  }
};
const btn = (a, t, c = "soft", k = "") =>
  '<button class="' +
  c +
  '" data-act="' +
  a +
  '">' +
  (k ? icon(k) : "") +
  esc(t) +
  "</button>";
const ib = (a, k, title) =>
  '<button class="icon" data-act="' +
  a +
  '" aria-label="' +
  title +
  '" title="' +
  title +
  '">' +
  icon(k) +
  "</button>";
const bar = (t, b = "") => '<div class="bar"><h2>' + t + "</h2>" + b + "</div>";
const box = (...r) => '<div class="box">' + r.join("") + "</div>";
const row = (k, t, desc, act, value = "", extra = "") =>
  '<button class="row ' +
  extra +
  '" data-act="' +
  act +
  '">' +
  icon(k) +
  '<div class="grow"><h3>' +
  esc(t) +
  "</h3>" +
  (desc ? "<p>" + esc(desc) + "</p>" : "") +
  '</div><span class="value">' +
  esc(value) +
  "</span>" +
  icon("right") +
  "</button>";
const toggle = (k, t, desc, act, on) =>
  '<button role="switch" aria-checked="' +
  on +
  '" class="row" data-act="' +
  act +
  '">' +
  icon(k) +
  '<div class="grow"><h3>' +
  esc(t) +
  "</h3><p>" +
  esc(desc) +
  '</p></div><span class="toggle ' +
  (on ? "on" : "") +
  '"></span></button>';
const select = (id, opts, val) =>
  '<select id="' +
  id +
  '">' +
  Object.entries(opts)
    .map(
      ([v, t]) =>
        '<option value="' +
        esc(v) +
        '" ' +
        (v === val ? "selected" : "") +
        ">" +
        esc(t) +
        "</option>",
    )
    .join("") +
  "</select>";
function notice(msg) {
  clearTimeout(toastTimer);
  $("#toast").textContent = msg;
  $("#toast").hidden = false;
  toastTimer = setTimeout(() => ($("#toast").hidden = true), 3600);
}
function close() {
  if (!busy) {
    $("#shade").hidden = true;
    wave();
    answer = null;
    $("main").inert = false;
    $("aside").inert = false;
  }
}
function modal(title, html, ok, fn, danger = false) {
  answer = fn;
  cancelAnimationFrame(waveFrame);
  $("#shade").hidden = false;
  $("main").inert = true;
  $("aside").inert = true;
  $("section").innerHTML =
    bar(
      '<span id="modalTitle">' + esc(title) + "</span>",
      busy ? "" : ib("close", "close", "Закрыть"),
    ) +
    html +
    (ok
      ? '<div class="actions">' +
        btn("close", "Отмена", "") +
        btn("ok", ok, danger ? "danger" : "primary") +
        "</div>"
      : "");
  $("section").scrollTop = 0;
  $(
    'section input, section select, section textarea, section [data-act="ok"]',
  )?.focus();
}
function fail(e) {
  busy = false;
  modal(
    "Не удалось выполнить действие",
    "<pre>" + esc(e.message || e) + "</pre>",
  );
}
function confirmAction(title, text, ok, fn, danger = false) {
  modal(title, "<p>" + esc(text) + "</p>", ok, fn, danger);
}
async function change(action, data = {}, text = "Применяем изменения…") {
  if (busy) return;
  busy = true;
  modal(
    text,
    '<p class="inline"><span class="inline spin">' +
      icon("refresh") +
      '</span>Подтвердите действие в системном окне, если потребуется.</p><div id="progress"></div>',
  );
  let timer;
  if (action === "test") {
    const old = await api("reports").catch(() => []);
    timer = setInterval(async () => {
      try {
        const [f] = await api("reports");
        if (f && !old.includes(f) && $("#progress")) {
          let r = await api("report", { name: f });
          $("#progress").innerHTML =
            '<p class="spaced">Проверено ' +
            Object.keys(r).length +
            " из " +
            data.names.length +
            "</p>" +
            scores(r);
        }
      } catch {}
    }, 1800);
  }
  try {
    const result = await api(action, data);
    if (action === "save") drafts.delete(data.index);
    busy = false;
    close();
    await refresh(true);
    if (["diag", "log", "remove"].includes(action))
      modal(
        { diag: "Диагностика", log: "Журнал службы", remove: "Служба удалена" }[
          action
        ],
        "<pre>" + esc(result) + "</pre>",
      );
    else if (action === "test") await report((await api("reports"))[0]);
    else notice(result || "Готово");
  } finally {
    clearInterval(timer);
    busy = false;
  }
}
function navigation() {
  const n = (k) => btn("page:" + k, pages[k], k === page ? "current" : "", k);
  $("nav").innerHTML =
    ["home", "layers", "sliders", "list"].map(n).join("") +
    "<small>Инструменты</small>" +
    ["test", "pulse", "download"].map(n).join("");
  $("footer").innerHTML =
    n("gear") + "<p>Zapret 2.0.0 · " + esc(s.system) + "</p>";
}
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let motionEnabled = true,
  waveFrame = 0,
  phase = 0;
try {
  motionEnabled = localStorage.getItem("zapret-motion") !== "off";
} catch {}
function syncMotion() {
  document.documentElement.classList.toggle(
    "still",
    !motionEnabled || reduced.matches,
  );
  wave();
}
function wave() {
  cancelAnimationFrame(waveFrame);
  const el = $(".hero canvas");
  if (!el || document.hidden) return;
  const w = el.clientWidth,
    h = el.clientHeight;
  const scale = Math.min(2, Math.max(1.25, devicePixelRatio));
  el.width = Math.round(w * scale);
  el.height = Math.round(h * scale);
  const ctx = el.getContext("2d");
  ctx.scale(scale, scale);
  const rgb = s.active ? "185,250,101" : "163,179,187";
  const gradient = ctx.createLinearGradient(w * 0.3, 0, w, 0);
  for (const [pos, alpha] of [
    [0, 0],
    [0.4, 0.51],
    [0.87, 1],
    [1, 0.7],
  ])
    gradient.addColorStop(pos, "rgba(" + rgb + "," + alpha + ")");
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 0.9;
  const moving =
    s.active && motionEnabled && !reduced.matches && $("#shade").hidden;
  let previous = 0;
  function paint(now) {
    if (!el.isConnected || document.hidden) return;
    if (moving) waveFrame = requestAnimationFrame(paint);
    if (previous && now - previous < 40) return;
    if (previous) phase += Math.min(now - previous, 80) * 0.00052;
    previous = now;
    const time = s.active ? phase : 0,
      drift = Math.sin(time) * 0.5;
    ctx.clearRect(0, 0, w, h);
    for (let i = 0; i < 64; i++) {
      const u = i / 63;
      ctx.globalAlpha = (0.22 + 0.61 * (1 - u) ** 3) * (s.active ? 1 : 0.73);
      ctx.beginPath();
      for (let x = Math.floor(w * 0.3); x <= w + 6; x += 6) {
        const t = (x / w - 0.36) / 0.64;
        const y =
          0.57 +
          0.22 * Math.sin(6.7 * t - 1.25 + u * 2.35 - drift) +
          0.12 *
            Math.sin(10 * t + 0.7 + u * 2.3 - 0.85 * Math.sin(time * 1.35)) +
          (0.5 - u) * 0.27 +
          0.11 * Math.cos(4 * t + u * 5 + 0.68 * Math.sin(time * 0.85));
        ctx.lineTo(x, y * h);
      }
      ctx.stroke();
    }
  }
  paint(0);
}
reduced.addEventListener("change", syncMotion);
document.addEventListener("visibilitychange", wave);
syncMotion();
function clock() {
  if (!$("#uptime") || !s.active) return;
  let v = Math.max(0, s.uptime + Math.floor((Date.now() - last) / 1000));
  $("#uptime").textContent =
    "Время работы  ·  " +
    [Math.floor(v / 3600), Math.floor(v / 60) % 60, v % 60]
      .map((x) => String(x).padStart(2, "0"))
      .join(":");
}
function filters() {
  return box(
    row("game", "Игровой фильтр", "", "game", games[s.settings.game]),
    row("globe", "Фильтр IPSet", "", "ip", ips[s.ip]),
    row("video", "YouTube WS", "", "ws", modes[s.settings.ws]),
  );
}
function home() {
  const live = s.active,
    ready = s.installed;
  return (
    '<div class="hero ' +
    (live ? "" : "off") +
    '"><canvas aria-hidden="true"></canvas><div class="title"><i class="dot"></i>' +
    (live
      ? "Служба работает"
      : !ready
        ? "Первый запуск"
        : s.status === "failed"
          ? "Ошибка службы"
          : "Служба остановлена") +
    '</div><p id="uptime">' +
    (ready
      ? "Системная служба Zapret"
      : "Установите службу для запуска Zapret") +
    '</p><div class="actions">' +
    btn(
      live ? "stop" : ready ? "start" : "install",
      live ? "Остановить" : ready ? "Запустить" : "Установить службу",
      "primary",
      "power",
    ) +
    (live ? ib("restart", "refresh", "Перезапустить") : "") +
    "</div></div>" +
    bar("Управление") +
    box(
      '<button class="row" data-act="profile">' +
        icon("layers") +
        '<div class="grow"><h3>Стратегия</h3></div><span class="chip">' +
        label(s.settings.profile) +
        icon("down") +
        "</span></button>",
      toggle(
        "power",
        "Автозапуск",
        "Запускать службу при загрузке системы",
        "auto",
        s.auto,
      ),
    ) +
    bar(
      "Фильтры",
      '<button data-act="page:sliders">Все настройки ' +
        icon("arrow") +
        "</button>",
    ) +
    filters()
  );
}
function profiles(query = "") {
  const arr = s.profiles.filter((n) =>
    label(n).toLowerCase().includes(query.trim().toLowerCase()),
  );
  return arr.length
    ? arr
        .map(
          (n) =>
            '<button class="row ' +
            (n === s.settings.profile ? "selected" : "") +
            '" data-act="set:' +
            n +
            '"><h3 class="grow">' +
            label(n) +
            "</h3>" +
            (n === s.settings.profile ? icon("check") : icon("right")) +
            "</button>",
        )
        .join("")
    : '<p class="row">Совпадений нет</p>';
}
async function render() {
  cancelAnimationFrame(waveFrame);
  const previousPage = document.body.dataset.page;
  const switches = new Map(
    all('[role="switch"]').map((el) => [
      el.dataset.act,
      el.ariaChecked ?? el.getAttribute("aria-checked"),
    ]),
  );
  const previousActive = $(".hero")?.classList.contains("off");
  document.body.dataset.page = page;
  navigation();
  const c = s.settings,
    art = $("article");
  $("#top").innerHTML =
    "<h1>" +
    pages[page] +
    '</h1><div class="tools">' +
    (page === "home" ? btn("log", "Журнал", "mini muted", "terminal") : "") +
    ib("reload", "refresh", "Обновить состояние") +
    "</div>";
  art.innerHTML = "";
  art.classList.remove("enter");
  if (previousPage !== page) {
    void art.offsetWidth;
    art.classList.add("enter");
  }
  switch (page) {
    case "home":
      art.innerHTML = home();
      if (previousActive !== undefined && previousActive === s.active)
        $(".hero").classList.add("changed");
      wave();
      clock();
      break;
    case "layers":
      art.innerHTML =
        '<div class="tools"><input type="search" placeholder="Поиск по 24 стратегиям" aria-label="Поиск" id="search">' +
        btn("page:test", "Сравнить", "soft", "test") +
        '</div><div class="box compact" id="results">' +
        profiles() +
        "</div>";
      break;
    case "sliders":
      art.innerHTML =
        filters() +
        bar("Образцы UDP") +
        box(
          row("game", "Игры", "ACTIVE_GAME_UDP.bin", "fake:GAME"),
          row("pulse", "Discord", "ACTIVE_DISCORD_UDP.bin", "fake:DISCORD"),
        ) +
        '<p class="hint">Изменения применяются с перезапуском активной службы.</p>';
      break;
    case "list":
      art.innerHTML = filesView();
      await loadList();
      break;
    case "pulse":
      art.innerHTML =
        box(
          row(
            "pulse",
            "Проверить систему",
            "Профиль, сетевые интерфейсы, DNS и очередь NFQUEUE",
            "diag",
          ),
          row(
            "terminal",
            "Журнал службы",
            "Последние 100 записей systemd",
            "log",
          ),
        ) +
        bar("Discord") +
        box(
          row(
            "trash",
            "Очистить кэш",
            "Stable, PTB, Canary и Development",
            "cache",
          ),
        );
      break;
    case "download":
      art.innerHTML =
        box(
          row(
            "refresh",
            "Проверить версию",
            "Исходная сборка Flowseal 2.0.0",
            "version",
            version,
          ),
          toggle(
            "clock",
            "Проверять при запуске",
            "Показывать доступную версию без автоустановки",
            "updates",
            c.updates,
          ),
        ) +
        bar("Сетевые списки") +
        box(
          row(
            "globe",
            "Обновить IPSet",
            "Загрузить подсети Flowseal и включить режим «По списку»",
            "ips",
          ),
          row(
            "file",
            "Обновить hosts",
            "Просмотреть записи перед добавлением",
            "preview",
          ),
          ...(s.hosts
            ? [row("trash", "Убрать записи Zapret из hosts", "", "unhosts")]
            : []),
        );
      break;
    case "gear":
      art.innerHTML =
        box(
          toggle("power", "Автозапуск", "При загрузке системы", "auto", s.auto),
          toggle(
            "refresh",
            "Проверять обновления",
            "При открытии приложения",
            "updates",
            c.updates,
          ),
        ) +
        bar("Интерфейс") +
        box(
          toggle(
            "pulse",
            "Анимации",
            reduced.matches
              ? "Отключены в настройках системы"
              : "Волна и переходы между разделами",
            "motion",
            motionEnabled,
          ),
        ) +
        bar("Системная служба") +
        box(
          ...(s.installed
            ? [
                row(
                  "refresh",
                  "Переустановить службу",
                  "Восстановить файл systemd и перезапустить",
                  "reinstall",
                ),
                row(
                  "trash",
                  "Удалить службу",
                  "С резервной копией настроек",
                  "remove",
                ),
              ]
            : [row("download", "Установить службу", "", "install")]),
        ) +
        bar("О приложении") +
        "<p>Zapret Desktop 1.2 · " +
        esc(s.system) +
        " / " +
        esc(s.arch) +
        '</p><p>Flowseal 2.0.0 · nfqws2 1.0.9</p><p class="hint">Закрытие окна не останавливает запущенную службу.</p>';
      break;
    case "test":
      await testPage();
      break;
  }
  if (previousPage === page) {
    for (const el of all('[role="switch"]')) {
      const old = switches.get(el.dataset.act);
      if (old !== undefined && old !== el.getAttribute("aria-checked"))
        el.querySelector(".toggle").classList.add("changed");
    }
  }
}
const listFiles = [
  [
    "list-general-user.txt",
    "Мои домены",
    "Добавьте свои домены для обработки.",
  ],
  [
    "list-exclude-user.txt",
    "Мои исключения",
    "Эти домены будут исключены из обработки.",
  ],
  [
    "ipset-exclude-user.txt",
    "Мои исключения IP",
    "Исключите отдельные адреса или целые подсети.",
  ],
  [
    "list-general.txt",
    "Основные домены",
    "Общий список доменов для стратегий Zapret.",
  ],
  [
    "list-google.txt",
    "Google и YouTube",
    "Домены сервисов Google и видеопотоков YouTube.",
  ],
  [
    "list-exclude.txt",
    "Исключения",
    "Общие исключения для доменных стратегий.",
  ],
  [
    "ipset-all.txt",
    "Активный IPSet",
    "Сохранение меняет режим фильтра. Обновление IPSet заменит этот файл.",
  ],
  [
    "ipset-exclude.txt",
    "Исключения IP",
    "Локальные и служебные сети, исключённые из обработки.",
  ],
  [
    "ipset-all.txt.backup",
    "Резервный IPSet",
    "Применяется в режиме «По списку». При выходе из него копия заменяется активным списком.",
  ],
];
const groups = [
  ["Личные", [0, 1, 2]],
  ["Домены", [3, 4, 5]],
  ["IP-адреса", [6, 7, 8]],
];
let opened = null;
function dirtyState() {
  window.webkit.messageHandlers.native.postMessage(
    JSON.stringify({ action: "dirty", data: drafts.size > 0 }),
  );
  all("[data-file]").forEach((el) => {
    const i = Number(el.dataset.file);
    el.classList.toggle("edited", drafts.has(i));
    if (el.tagName === "OPTION")
      el.textContent = (drafts.has(i) ? "• " : "") + listFiles[i][0];
  });
}
function filesView() {
  const [name, title, help] = listFiles[file];
  const picker = groups
    .map(
      ([group, ids]) =>
        '<optgroup label="' +
        group +
        '">' +
        ids
          .map(
            (i) =>
              '<option data-file="' +
              i +
              '" value="' +
              i +
              '" ' +
              (i === file ? "selected" : "") +
              ">" +
              listFiles[i][0] +
              "</option>",
          )
          .join("") +
        "</optgroup>",
    )
    .join("");
  const tree = groups
    .map(
      ([group, ids]) =>
        '<div class="filegroup"><small>' +
        group +
        "</small>" +
        ids
          .map(
            (i) =>
              '<button data-file="' +
              i +
              '" data-act="file:' +
              i +
              '" aria-pressed="' +
              (i === file) +
              '">' +
              listFiles[i][0] +
              "</button>",
          )
          .join("") +
        "</div>",
    )
    .join("");
  return (
    '<div class="listlayout"><div class="filetree">' +
    tree +
    '</div><div class="listbody">' +
    '<select id="filepick" aria-label="Файл из lists">' +
    picker +
    "</select>" +
    '<div class="listtitle"><h2>' +
    title +
    "</h2>" +
    ib("previous", "clock", "Открыть предыдущую версию") +
    "</div>" +
    '<p class="listpath">' +
    (s.installed ? "/opt/zapret-dy/lists/" : "lists/") +
    name +
    "</p>" +
    '<p class="listhelp">' +
    help +
    " " +
    (name.startsWith("ipset-") ? "Один IP или CIDR" : "Один домен") +
    " на строку. <code>#</code> — комментарий.</p>" +
    '<div class="editbox"><div class="findline"><input id="find" type="search" placeholder="Поиск в файле" aria-label="Поиск в файле" disabled><small id="matches"></small>' +
    ib("findprev", "right", "Предыдущее совпадение") +
    ib("findnext", "right", "Следующее совпадение") +
    "</div>" +
    '<textarea id="editor" spellcheck="false" autocorrect="off" autocapitalize="off" wrap="off" aria-label="' +
    name +
    '" disabled></textarea>' +
    '<div class="liststatus"><small id="count">Загрузка…</small><small id="dirty"></small></div></div>' +
    '<div class="listbuttons">' +
    btn("discard", "Сбросить", "soft") +
    btn("save", "Сохранить", "primary", "check") +
    "</div></div></div>"
  );
}
async function loadList() {
  const i = file,
    field = $("#editor");
  opened = null;
  for (const k of ["save", "discard", "previous"])
    $('[data-act="' + k + '"]').disabled = true;
  dirtyState();
  const draft = drafts.get(i);
  const doc = draft?.base ?? (await api("document", { index: i }));
  if (!field.isConnected || file !== i) return;
  opened = doc;
  field.value = draft?.text ?? doc.text;
  field.disabled = !s.installed;
  $("#find").disabled = false;
  $('[data-act="previous"]').disabled = !doc.history;
  if (!s.installed) {
    $(".listbuttons").innerHTML = btn(
      "install",
      "Установить службу для правки",
      "primary",
    );
  }
  count();
}
function count() {
  const field = $("#editor");
  if (!field || !opened) return;
  const text = field.value,
    dirty = text !== opened.text;
  if (dirty) drafts.set(file, { base: opened, text });
  else drafts.delete(file);
  dirtyState();
  const n = text.match(/^[^\S\r\n]*[^#\s]/gm)?.length || 0;
  $("#count").textContent = "Записей — " + n.toLocaleString("ru-RU");
  $("#dirty").textContent = dirty
    ? "Не сохранено"
    : !s.installed
      ? "Только чтение"
      : "";
  for (const k of ["save", "discard"]) {
    const button = $('[data-act="' + k + '"]');
    if (button) button.disabled = !dirty;
  }
  if ($("#find").value) findInList(0);
}
function findInList(direction) {
  const field = $("#editor"),
    q = $("#find").value.toLowerCase(),
    text = field.value.toLowerCase();
  const display = $("#matches");
  if (!q) {
    display.textContent = "";
    return;
  }
  const positions = [];
  for (let at = text.indexOf(q); at >= 0; at = text.indexOf(q, at + q.length))
    positions.push(at);
  const total = positions.length;
  if (!total) {
    display.textContent = "Нет совпадений";
    return;
  }
  if (!direction) {
    display.textContent = "Найдено " + total;
    return;
  }
  let i = positions.findIndex(
    (p) => p >= (direction > 0 ? field.selectionEnd : field.selectionStart),
  );
  if (i < 0) i = total;
  i = (i + (direction < 0 ? -1 : 0) + total) % total;
  const pos = positions[i];
  field.focus();
  field.setSelectionRange(pos, pos + q.length);
  const line = text.slice(0, pos).split("\n").length - 1;
  field.scrollTop = Math.max(
    0,
    line * parseFloat(getComputedStyle(field).lineHeight) -
      field.clientHeight / 2,
  );
  display.textContent = i + 1 + " / " + total;
}
async function previousList() {
  const i = file,
    field = $("#editor");
  const prior = await api("document", { index: i, previous: true });
  if (!field.isConnected || i !== file) return;
  if (prior.revision !== opened.revision)
    throw Error("Файл изменился. Обновите список перед восстановлением.");
  confirmAction(
    "Открыть предыдущую версию?",
    "Она заменит текст в редакторе. Изменения попадут на диск только после сохранения.",
    "Открыть",
    () => {
      close();
      field.value = prior.text;
      count();
      field.focus();
    },
  );
}
async function refresh(force = false) {
  const next = await api("state"),
    prev = s;
  s = next;
  last = Date.now();
  if (
    force ||
    !prev ||
    (page === "home" &&
      $("#shade").hidden &&
      JSON.stringify({ ...prev, uptime: 0 }) !==
        JSON.stringify({ ...s, uptime: 0 }))
  )
    await render();
  clock();
}

function scores(r) {
  return (
    '<div class="box compact">' +
    Object.entries(r)
      .sort((a, b) => b[1].score - a[1].score)
      .map(([n, x]) =>
        row(
          "pulse",
          label(n),
          "Обрывов 16–20 КБ — " + x.stalls,
          "detail:" + n,
          x.score + " ответов",
        ),
      )
      .join("") +
    "</div>"
  );
}
let results;
async function report(name) {
  results = await api("report", { name });
  modal(
    "Результаты проверки",
    "<p>По числу ответов HTTP и TLS. Ответ с ошибкой сайта тоже учитывается.</p>" +
      scores(results),
  );
}
async function testPage() {
  if (!selection.size) selection.add(s.settings.profile);
  $("article").innerHTML =
    '<div class="tools">' +
    select(
      "suite",
      { normal: "HTTP, TLS и ping", dpi: "DPI · 16–20 КБ" },
      "normal",
    ) +
    btn("run", "Начать тест", "primary", "test") +
    '</div><p class="hint">На время проверки служба приостановится. После теста вернутся прежние настройки.</p>' +
    bar(
      "Стратегии для проверки",
      btn(
        "all",
        selection.size === s.profiles.length ? "Снять выбор" : "Выбрать все",
        "link",
      ),
    ) +
    '<div class="box compact choices">' +
    s.profiles
      .map(
        (n) =>
          '<label class="row"><input type="checkbox" value="' +
          n +
          '" ' +
          (selection.has(n) ? "checked" : "") +
          ">" +
          label(n) +
          "</label>",
      )
      .join("") +
    '</div><div id="history"></div>';
  const history = $("#history"),
    files = await api("reports");
  if (files.length)
    history.innerHTML =
      bar("История") +
      box(
        ...files.map((n) =>
          row(
            "clock",
            new Date(Number(n.slice(5, -5)) / 1e6).toLocaleString("ru-RU"),
            "",
            "report:" + n,
          ),
        ),
      );
}
function fields() {
  const v = $("#mode")?.value;
  for (const proto of ["tcp", "udp"])
    if ($("#" + proto))
      $("#" + proto).parentElement.hidden = !["all", proto].includes(v);
}
const setting = (data) => change("settings", data);
function guard() {
  if (s.installed) return true;
  confirmAction(
    "Служба не установлена",
    "Установить системную службу и включить автозапуск?",
    "Установить",
    () => change("install", {}, "Устанавливаем службу…"),
  );
  return false;
}
async function action(key) {
  const [a, v] = key.split(":"),
    c = s.settings;
  if (busy) return;
  switch (a) {
    case "close":
      return close();
    case "ok":
      return answer?.();
    case "page":
      page = v;
      $("main").scrollTop = 0;
      return render();
    case "motion":
      motionEnabled = !motionEnabled;
      try {
        localStorage.setItem("zapret-motion", motionEnabled ? "on" : "off");
      } catch {}
      syncMotion();
      return render();
    case "reload":
      await refresh(true);
      notice("Состояние обновлено");
      return;
    case "version":
      version = await api("versions");
      await render();
      return modal(
        "Версия Flowseal",
        "<p>Исходная сборка — 2.0.0<br>Последняя версия на GitHub — " +
          esc(version) +
          "</p>",
      );
    case "install":
      guard();
      return;
    case "findprev":
      return findInList(-1);
    case "findnext":
      return findInList(1);
    case "previous":
      return previousList();
    case "discard":
      return confirmAction(
        "Сбросить правки?",
        "Заново откроется файл с диска. Черновики других файлов сохранятся.",
        "Сбросить",
        () => {
          drafts.delete(file);
          close();
          return render();
        },
      );
    case "file":
      file = Number(v);
      return render();
    case "all": {
      const on = selection.size !== s.profiles.length;
      selection.clear();
      all(".choices input").forEach((el) => {
        el.checked = on;
        if (on) selection.add(el.value);
      });
      $('[data-act="all"]').textContent = on ? "Снять выбор" : "Выбрать все";
      return;
    }
    case "cache": {
      const paths = await api("cache");
      if (!paths.length) return notice("Кэш Discord не найден");
      return modal(
        "Очистить кэш Discord?",
        "<p>Сначала закройте Discord. Будут удалены только эти каталоги.</p><pre>" +
          esc(paths.join("\n")) +
          "</pre>",
        "Очистить",
        () => change("clear", { paths }),
        true,
      );
    }
    case "report":
      return report(v);
    case "detail": {
      const r = results?.[v];
      if (!r) return;
      let text = r.details
        .map(
          (x) =>
            x.host +
            "\n" +
            Object.entries(x)
              .filter(([k]) => k !== "host")
              .map(
                ([k, y]) =>
                  k +
                  "  " +
                  (typeof y === "boolean"
                    ? y
                      ? "OK"
                      : "—"
                    : y.stats + " " + y.error),
              )
              .join("\n"),
        )
        .join("\n\n");
      return modal(
        label(v),
        "<p>Код ответа, байты и секунды</p><pre>" + esc(text) + "</pre>",
        "Применить стратегию",
        () => setting({ profile: v }),
      );
    }
  }
  if (!guard()) return;
  switch (a) {
    case "profile":
      return modal(
        "Стратегия",
        "<p>Смена стратегии перезапустит активную службу.</p><label>Профиль" +
          select(
            "mode",
            Object.fromEntries(s.profiles.map((n) => [n, label(n)])),
            c.profile,
          ) +
          "</label>",
        "Применить",
        () => setting({ profile: $("#mode").value }),
      );
    case "set":
      if (v === c.profile) return;
      return confirmAction(
        label(v),
        "Применить стратегию и перезапустить службу, если она активна?",
        "Применить",
        () => setting({ profile: v }),
      );
    case "game":
      modal(
        "Игровой фильтр",
        "<p>Порты через запятую или диапазон, например 1024-5000,8000.</p><label>Протоколы" +
          select("mode", games, c.game) +
          "</label>" +
          ["tcp", "udp"]
            .map(
              (k) =>
                "<label>Порты " +
                k.toUpperCase() +
                '<input id="' +
                k +
                '" value="' +
                esc(c[k]) +
                '"></label>',
            )
            .join(""),
        "Сохранить",
        () => {
          const d = { game: $("#mode").value };
          for (const k of ["tcp", "udp"])
            if (!$("#" + k).parentElement.hidden) {
              let spec = $("#" + k).value.replaceAll(" ", "");
              if (
                !spec.split(",").every((t) => {
                  let [x, y = x] = t.split("-").map(Number);
                  return (
                    /^[1-9]\d{0,4}(-[1-9]\d{0,4})?$/.test(t) &&
                    x <= y &&
                    y <= 65535
                  );
                })
              )
                return notice("Проверьте диапазон портов от 1 до 65535");
              d[k] = spec;
            }
          return setting(d);
        },
      );
      return fields();
    case "ws":
    case "ip": {
      const ip = a === "ip";
      return modal(
        ip ? "Фильтр IPSet" : "YouTube WS",
        "<p>" +
          (ip
            ? "«Все адреса» снимает ограничение по подсетям. Это может увеличить нагрузку."
            : "Выберите режим обработки соединений Googlevideo.") +
          "</p><label>Режим" +
          select("mode", ip ? ips : modes, ip ? s.ip : c.ws) +
          "</label>",
        "Сохранить",
        () =>
          ip
            ? change("ip", { mode: $("#mode").value })
            : setting({ ws: $("#mode").value }),
      );
    }
    case "fake": {
      const r = await api("samples");
      return modal(
        v === "GAME" ? "Образец для игр" : "Образец для Discord",
        "<p>Текущий файл — " +
          esc(r[v] || "пользовательский") +
          "</p><label>Образец UDP" +
          select("mode", Object.fromEntries(r.names.map((x) => [x, x])), r[v]) +
          "</label>",
        "Заменить",
        () => change("fake", { target: v, name: $("#mode").value }),
      );
    }
    case "save":
      if (!opened || !drafts.has(file) || $("#editor").disabled) return;
      return change("save", {
        index: file,
        text: $("#editor").value,
        revision: opened.revision,
      });
    case "auto":
      return change(s.auto ? "disable" : "enable");
    case "updates":
      return setting({ updates: !c.updates });
    case "remove":
      if (drafts.size) {
        throw Error(
          "Сохраните или сбросьте черновики в разделе «Списки» перед удалением службы.",
        );
      }
      return confirmAction(
        "Удалить службу?",
        "Служба остановится. Записи Zapret будут удалены из hosts, настройки останутся в резервной копии. Окно приложения сохранится.",
        "Удалить",
        () => change("remove"),
        true,
      );
    case "reinstall":
      return confirmAction(
        "Переустановить службу?",
        "Файл systemd будет восстановлен, служба запустится с текущими настройками.",
        "Переустановить",
        () => change("reinstall"),
      );
    case "preview": {
      const r = await api("preview");
      return modal(
        "Изменения /etc/hosts",
        "<p>Просмотрите записи Flowseal. Существующий блок Zapret будет заменён. Сохранится резервная копия.</p><pre>" +
          esc(r.text) +
          "</pre>",
        "Добавить",
        () => change("hosts", { sha: r.sha }),
      );
    }
    case "unhosts":
      return confirmAction(
        "Убрать записи?",
        "Будет удалён только блок Zapret из /etc/hosts.",
        "Убрать",
        () => change("unhosts"),
        true,
      );
    case "run": {
      if (!selection.size) return notice("Выберите хотя бы одну стратегию");
      const dpi = $("#suite").value === "dpi";
      return confirmAction(
        "Начать тест?",
        "Выбрано стратегий — " +
          selection.size +
          ". Будут отправлены сетевые запросы. " +
          (dpi
            ? "На время проверки IPSet переключится в режим «Все адреса». "
            : "") +
          "Не закрывайте приложение до завершения.",
        "Начать",
        () =>
          change(
            "test",
            { names: [...selection], dpi },
            "Проверяем стратегии…",
          ),
      );
    }
    case "start":
    case "stop":
    case "restart":
    case "diag":
    case "log":
    case "ips":
      return change(a);
  }
}
document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-act]");
  if (el) action(el.dataset.act).catch(fail);
  else if (e.target === $("#shade")) close();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") close();
  if (page !== "list" || busy || !$("#shade").hidden || !opened) return;
  if (e.ctrlKey && e.code === "KeyS") {
    e.preventDefault();
    action("save").catch(fail);
  }
  if (e.ctrlKey && e.code === "KeyF") {
    e.preventDefault();
    $("#find").focus();
    $("#find").select();
  }
  if (e.target.id === "find" && e.key === "Enter") {
    e.preventDefault();
    findInList(e.shiftKey ? -1 : 1);
  }
  if (e.key === "F3") {
    e.preventDefault();
    findInList(e.shiftKey ? -1 : 1);
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id === "editor") {
    count();
  }
  if (e.target.id === "find") findInList(0);
  if (e.target.id === "search")
    $("#results").innerHTML = profiles(e.target.value);
});
document.addEventListener("change", (e) => {
  if (e.target.id === "filepick") action("file:" + e.target.value).catch(fail);
  if (e.target.id === "mode") fields();
  if (e.target.closest(".choices")) {
    selection[e.target.checked ? "add" : "delete"](e.target.value);
    $('[data-act="all"]').textContent =
      selection.size === s.profiles.length ? "Снять выбор" : "Выбрать все";
  }
});
window.addEventListener("resize", wave);
setInterval(clock, 1000);
setInterval(() => {
  if (!busy && $("#shade").hidden && page === "home") refresh().catch(() => {});
}, 5000);
refresh(true)
  .then(async () => {
    if (s.settings.updates) {
      try {
        version = await api("versions");
        if (version.replace(/^v/i, "") !== "2.0.0")
          notice("Версия Flowseal на GitHub — " + version);
      } catch {}
    }
  })
  .catch(fail);
