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
  home: translate("Обзор"),
  layers: translate("Стратегии"),
  sliders: translate("Фильтры"),
  list: translate("Списки"),
  test: translate("Тестирование"),
  pulse: translate("Диагностика"),
  download: translate("Обновления"),
  gear: translate("Настройки"),
};
const games = {
    disabled: translate("Выключен"),
    all: translate("TCP и UDP"),
    tcp: translate("Только TCP"),
    udp: translate("Только UDP"),
  },
  ips = {
    none: translate("Выключен"),
    any: translate("Все адреса"),
    loaded: translate("По списку"),
  },
  modes = {
    disabled: translate("Выключен"),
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
    error ? p.no(Error(translate(error))) : p.ok(result);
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
      busy ? "" : ib("close", "close", translate("Закрыть")),
    ) +
    html +
    (ok
      ? '<div class="actions">' +
        btn("close", translate("Отмена"), "") +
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
    translate("Не удалось выполнить действие"),
    "<pre>" + esc(e.message || e) + "</pre>",
  );
}
function confirmAction(title, text, ok, fn, danger = false) {
  modal(title, "<p>" + esc(text) + "</p>", ok, fn, danger);
}
async function change(
  action,
  data = {},
  text = translate("Применяем изменения…"),
) {
  if (busy) return;
  busy = true;
  modal(
    text,
    '<p class="inline"><span class="inline spin">' +
      icon("refresh") +
      translate(
        '</span>Подтвердите действие в системном окне, если потребуется.</p><div id="progress"></div>',
      ),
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
            translate('<p class="spaced">Проверено ') +
            Object.keys(r).length +
            translate(" из ") +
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
    if (action === "diag")
      return modal(
        translate("Диагностика"),
        translate(
          "<p>Перед отправкой проверьте сетевые адреса в отчёте.</p><pre>",
        ) +
          esc(result) +
          "</pre>",
        translate("Сохранить отчёт"),
        async () => {
          if (await api("exportReport", { report: result, en: english }))
            close();
        },
      );
    if (pref("notifications") !== "off" && !["test", "log"].includes(action))
      window.webkit.messageHandlers.native.postMessage(
        JSON.stringify({
          action: "notify",
          data: translate(result || translate("Готово")),
        }),
      );
    if (["log", "remove"].includes(action))
      modal(
        {
          diag: translate("Диагностика"),
          log: translate("Журнал службы"),
          remove: translate("Служба удалена"),
        }[action],
        "<pre>" + esc(result) + "</pre>",
      );
    else if (action === "test") await report((await api("reports"))[0]);
    else notice(translate(result) || translate("Готово"));
  } finally {
    clearInterval(timer);
    busy = false;
  }
}
function navigation() {
  const n = (k) => btn("page:" + k, pages[k], k === page ? "current" : "", k);
  $("nav").innerHTML =
    ["home", "layers", "sliders", "list"].map(n).join("") +
    translate("<small>Инструменты</small>") +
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
    translate("Время работы  ·  ") +
    [Math.floor(v / 3600), Math.floor(v / 60) % 60, v % 60]
      .map((x) => String(x).padStart(2, "0"))
      .join(":");
}
function filters() {
  return box(
    row(
      "game",
      translate("Игровой фильтр"),
      "",
      "game",
      games[s.settings.game],
    ),
    row("globe", translate("Фильтр IPSet"), "", "ip", ips[s.ip]),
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
      ? translate("Служба работает")
      : !ready
        ? translate("Первый запуск")
        : s.status === "failed"
          ? translate("Ошибка службы")
          : translate("Служба остановлена")) +
    '</div><p id="uptime">' +
    (ready
      ? translate("Системная служба Zapret")
      : translate("Установите службу для запуска Zapret")) +
    '</p><div class="actions">' +
    btn(
      live ? "stop" : ready ? "start" : "install",
      live
        ? translate("Остановить")
        : ready
          ? translate("Запустить")
          : translate("Установить службу"),
      "primary",
      "power",
    ) +
    (live ? ib("restart", "refresh", translate("Перезапустить")) : "") +
    "</div></div>" +
    bar(translate("Управление")) +
    box(
      '<button class="row" data-act="profile">' +
        icon("layers") +
        translate(
          '<div class="grow"><h3>Стратегия</h3></div><span class="chip">',
        ) +
        label(s.settings.profile) +
        icon("down") +
        "</span></button>",
      toggle(
        "power",
        translate("Автозапуск"),
        translate("Запускать службу при загрузке системы"),
        "auto",
        s.auto,
      ),
    ) +
    bar(
      translate("Фильтры"),
      translate('<button data-act="page:sliders">Все настройки ') +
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
    : translate('<p class="row">Совпадений нет</p>');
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
    (page === "home"
      ? btn("log", translate("Журнал"), "mini muted", "terminal")
      : "") +
    ib("tray", "down", translate("Свернуть в трей")) +
    ib("reload", "refresh", translate("Обновить состояние")) +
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
        translate(
          '<div class="tools"><input type="search" placeholder="Поиск по 24 стратегиям" aria-label="Поиск" id="search">',
        ) +
        btn("page:test", translate("Сравнить"), "soft", "test") +
        '</div><div class="box compact" id="results">' +
        profiles() +
        "</div>";
      break;
    case "sliders":
      art.innerHTML =
        filters() +
        bar(translate("Образцы UDP")) +
        box(
          row("game", translate("Игры"), "ACTIVE_GAME_UDP.bin", "fake:GAME"),
          row("pulse", "Discord", "ACTIVE_DISCORD_UDP.bin", "fake:DISCORD"),
        ) +
        translate(
          '<p class="hint">Изменения применяются с перезапуском активной службы.</p>',
        );
      break;
    case "list":
      art.innerHTML = filesView();
      await loadList();
      break;
    case "pulse":
      art.innerHTML =
        '<p class="hint">' +
        (s.missing?.length
          ? translate("Отсутствуют команды · ") + esc(s.missing.join(", "))
          : translate("Все системные команды доступны")) +
        "</p>" +
        box(
          row(
            "pulse",
            translate("Проверить систему"),
            translate("Профиль, сетевые интерфейсы, DNS и очередь NFQUEUE"),
            "diag",
          ),
          row(
            "terminal",
            translate("Журнал службы"),
            translate("Последние 100 записей systemd"),
            "log",
          ),
        ) +
        bar("Discord") +
        box(
          row(
            "trash",
            translate("Очистить кэш"),
            translate("Stable, PTB, Canary и Development"),
            "cache",
          ),
        );
      break;
    case "download":
      art.innerHTML =
        box(
          row(
            "download",
            "Zapret Desktop 1.3.0",
            english
              ? "Check for an app update"
              : "Проверить обновления приложения",
            "desktopVersion",
          ),
          row(
            "globe",
            "GitHub",
            translate("Открыть последний выпуск на GitHub"),
            "releases",
          ),
          ...(s.repair
            ? [
                row(
                  "refresh",
                  s.pending
                    ? translate("Завершить восстановление")
                    : translate("Обновить службу"),
                  translate("Версия службы · ") +
                    s.release +
                    translate(" · сохранить настройки и списки"),
                  "upgrade",
                ),
              ]
            : []),
          ...(s.rollback && s.installed
            ? [
                row(
                  "clock",
                  translate("Откатить службу"),
                  translate(
                    "Вернуть предыдущую версию с её списками и настройками",
                  ),
                  "rollback",
                ),
              ]
            : []),
        ) +
        bar("Flowseal") +
        box(
          row(
            "refresh",
            translate("Проверить версию"),
            translate("Исходная сборка Flowseal 2.0.0"),
            "version",
            version,
          ),
          toggle(
            "clock",
            translate("Проверять при запуске"),
            translate("Показывать доступную версию без автоустановки"),
            "updates",
            c.updates,
          ),
        ) +
        bar(translate("Сетевые списки")) +
        box(
          row(
            "globe",
            translate("Обновить IPSet"),
            translate(
              "Загрузить подсети Flowseal и включить режим «По списку»",
            ),
            "ips",
          ),
          row(
            "file",
            translate("Обновить hosts"),
            translate("Просмотреть записи перед добавлением"),
            "preview",
          ),
          ...(s.hosts
            ? [
                row(
                  "trash",
                  translate("Убрать записи Zapret из hosts"),
                  "",
                  "unhosts",
                ),
              ]
            : []),
        );
      break;
    case "gear":
      art.innerHTML =
        box(
          toggle(
            "power",
            translate("Автозапуск"),
            translate("При загрузке системы"),
            "auto",
            s.auto,
          ),
          toggle(
            "refresh",
            translate("Проверять обновления"),
            translate("При открытии приложения"),
            "updates",
            c.updates,
          ),
        ) +
        bar(translate("Интерфейс")) +
        box(
          row(
            "sliders",
            translate("Оформление"),
            translate("Светлая или тёмная тема"),
            "theme",
            document.documentElement.classList.contains("light")
              ? translate("Светлая")
              : translate("Тёмная"),
          ),
          row(
            "globe",
            translate("Язык / Language"),
            "",
            "language",
            english ? "English" : translate("Русский"),
          ),
          toggle(
            "pulse",
            translate("Уведомления"),
            translate("Показывать результаты операций"),
            "notifications",
            pref("notifications") !== "off",
          ),
        ) +
        box(
          toggle(
            "pulse",
            translate("Анимации"),
            reduced.matches
              ? translate("Отключены в настройках системы")
              : translate("Волна и переходы между разделами"),
            "motion",
            motionEnabled,
          ),
        ) +
        bar(translate("Параметры службы")) +
        box(
          row(
            "download",
            translate("Экспорт настроек"),
            translate("Сохранить параметры в JSON"),
            "exportSettings",
          ),
          row(
            "file",
            translate("Импорт настроек"),
            translate("Выбрать файл JSON"),
            "openSettings",
          ),
          row(
            "refresh",
            translate("Сбросить настройки"),
            translate("Списки останутся без изменений"),
            "reset",
          ),
        ) +
        bar(translate("Системная служба")) +
        box(
          ...(s.installed
            ? [
                row(
                  "refresh",
                  translate("Переустановить службу"),
                  translate("Восстановить файл systemd и перезапустить"),
                  "reinstall",
                ),
                row(
                  "trash",
                  translate("Удалить службу"),
                  translate("С резервной копией настроек"),
                  "remove",
                ),
              ]
            : [row("download", translate("Установить службу"), "", "install")]),
        ) +
        bar(translate("О приложении")) +
        "<p>Zapret Desktop 1.3 · " +
        esc(s.system) +
        " / " +
        esc(s.arch) +
        translate(
          '</p><p>Flowseal 2.0.0 · nfqws2 1.0.9</p><p class="hint">Закрытие окна не останавливает запущенную службу.</p>',
        );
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
    translate("Мои домены"),
    translate("Добавьте свои домены для обработки."),
  ],
  [
    "list-exclude-user.txt",
    translate("Мои исключения"),
    translate("Эти домены будут исключены из обработки."),
  ],
  [
    "ipset-exclude-user.txt",
    translate("Мои исключения IP"),
    translate("Исключите отдельные адреса или целые подсети."),
  ],
  [
    "list-general.txt",
    translate("Основные домены"),
    translate("Общий список доменов для стратегий Zapret."),
  ],
  [
    "list-google.txt",
    translate("Google и YouTube"),
    translate("Домены сервисов Google и видеопотоков YouTube."),
  ],
  [
    "list-exclude.txt",
    translate("Исключения"),
    translate("Общие исключения для доменных стратегий."),
  ],
  [
    "ipset-all.txt",
    translate("Активный IPSet"),
    translate(
      "Сохранение меняет режим фильтра. Обновление IPSet заменит этот файл.",
    ),
  ],
  [
    "ipset-exclude.txt",
    translate("Исключения IP"),
    translate("Локальные и служебные сети, исключённые из обработки."),
  ],
  [
    "ipset-all.txt.backup",
    translate("Резервный IPSet"),
    translate(
      "Применяется в режиме «По списку». При выходе из него копия заменяется активным списком.",
    ),
  ],
];
const groups = [
  [translate("Личные"), [0, 1, 2]],
  [translate("Домены"), [3, 4, 5]],
  [translate("IP-адреса"), [6, 7, 8]],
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
    translate('<select id="filepick" aria-label="Файл из lists">') +
    picker +
    "</select>" +
    '<div class="listtitle"><h2>' +
    title +
    "</h2>" +
    ib("previous", "clock", translate("Открыть предыдущую версию")) +
    "</div>" +
    '<p class="listpath">' +
    (s.installed ? "/opt/zapret-dy/lists/" : "lists/") +
    name +
    "</p>" +
    '<p class="listhelp">' +
    help +
    " " +
    (name.startsWith("ipset-")
      ? translate("Один IP или CIDR")
      : translate("Один домен")) +
    translate(" на строку. <code>#</code> — комментарий.</p>") +
    translate(
      '<div class="editbox"><div class="findline"><input id="find" type="search" placeholder="Поиск в файле" aria-label="Поиск в файле" disabled><small id="matches"></small>',
    ) +
    ib("findprev", "right", translate("Предыдущее совпадение")) +
    ib("findnext", "right", translate("Следующее совпадение")) +
    "</div>" +
    '<textarea id="editor" spellcheck="false" autocorrect="off" autocapitalize="off" wrap="off" aria-label="' +
    name +
    '" disabled></textarea>' +
    translate(
      '<div class="liststatus"><small id="count">Загрузка…</small><small id="dirty"></small></div></div>',
    ) +
    '<div class="listbuttons">' +
    btn("discard", translate("Сбросить"), "soft") +
    btn("save", translate("Сохранить"), "primary", "check") +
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
      translate("Установить службу для правки"),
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
  $("#count").textContent = translate("Записей — ") + n.toLocaleString("ru-RU");
  $("#dirty").textContent = dirty
    ? translate("Не сохранено")
    : !s.installed
      ? translate("Только чтение")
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
    display.textContent = translate("Нет совпадений");
    return;
  }
  if (!direction) {
    display.textContent = translate("Найдено ") + total;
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
async function previousList(number) {
  if (number === undefined && opened.versions?.length > 1)
    return modal(
      translate("История изменений"),
      translate("<label>Версия") +
        select(
          "history",
          Object.fromEntries(
            opened.versions.map((v) => [
              v.index,
              v.index + 1 + " · " + new Date(v.date * 1000).toLocaleString(),
            ]),
          ),
          0,
        ) +
        "</label>",
      translate("Открыть"),
      () => previousList(Number($("#history").value)),
    );
  const i = file,
    field = $("#editor");
  const prior = await api("document", { index: i, previous: true, number });
  if (!field.isConnected || i !== file) return;
  if (prior.revision !== opened.revision)
    throw Error(
      translate("Файл изменился. Обновите список перед восстановлением."),
    );
  confirmAction(
    translate("Открыть предыдущую версию?"),
    translate(
      "Она заменит текст в редакторе. Изменения попадут на диск только после сохранения.",
    ),
    translate("Открыть"),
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
          translate("Обрывов 16–20 КБ — ") + x.stalls,
          "detail:" + n,
          x.score + translate(" ответов"),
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
    translate("Результаты проверки"),
    translate(
      "<p>По числу ответов HTTP и TLS. Ответ с ошибкой сайта тоже учитывается.</p>",
    ) + scores(results),
  );
}
async function testPage() {
  if (!selection.size) selection.add(s.settings.profile);
  $("article").innerHTML =
    '<div class="tools">' +
    select(
      "suite",
      {
        normal: translate("HTTP, TLS и ping"),
        dpi: translate("DPI · 16–20 КБ"),
      },
      "normal",
    ) +
    btn("run", translate("Начать тест"), "primary", "test") +
    translate(
      '</div><p class="hint">На время проверки служба приостановится. После теста вернутся прежние настройки.</p>',
    ) +
    bar(
      translate("Стратегии для проверки"),
      btn(
        "all",
        selection.size === s.profiles.length
          ? translate("Снять выбор")
          : translate("Выбрать все"),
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
      bar(translate("История")) +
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
    s.repair
      ? translate("Обновить службу?")
      : translate("Служба не установлена"),
    s.repair
      ? translate("Восстановить файлы службы?")
      : translate("Установить системную службу и включить автозапуск?"),
    translate("Установить"),
    () => change("install", {}, translate("Устанавливаем службу…")),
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
    case "desktopVersion": {
      const release = await api("latest");
      if (!release)
        return notice(english ? "Up to date" : "Установлена последняя версия");
      return confirmAction(
        "Zapret Desktop " + release.tag,
        english
          ? "Download the DEB, verify its SHA-256 and open it in your system installer? After installation, reopen Zapret and update the service."
          : "Скачать DEB, проверить SHA-256 и открыть в системном установщике? Затем заново откройте Zapret и обновите службу.",
        english ? "Download" : "Скачать",
        () => change("package", { tag: release.tag }),
      );
    }
    case "tray":
    case "releases":
      return api(a);
    case "language":
      if (drafts.size)
        throw Error(translate("Сохраните или сбросьте черновики."));
      setPref("language", english ? "ru" : "en");
      location.reload();
      return;
    case "theme":
      setPref(
        "theme",
        document.documentElement.classList.toggle("light") ? "light" : "dark",
      );
      return render();
    case "notifications":
      setPref(a, pref(a) === "off" ? "on" : "off");
      return render();
    case "exportSettings":
      if (await api(a, { en: english })) notice(translate("Готово"));
      return;
    case "openSettings": {
      if (!guard()) return;
      const settings = await api(a, { en: english });
      if (settings)
        return confirmAction(
          translate("Применить настройки?"),
          settings.profile +
            " · TCP " +
            settings.tcp +
            " · UDP " +
            settings.udp,
          translate("Применить"),
          () => change("import", { settings }),
        );
      return;
    }
    case "reset":
      if (!guard()) return;
      return confirmAction(
        translate("Сбросить настройки?"),
        translate("Списки останутся без изменений"),
        translate("Сбросить"),
        () => change(a),
        true,
      );
    case "upgrade":
    case "rollback":
      if (drafts.size)
        throw Error(translate("Сохраните или сбросьте черновики."));
      return confirmAction(
        a === "rollback"
          ? translate("Откатить службу?")
          : translate("Обновить службу?"),
        a === "rollback"
          ? translate("Вернутся параметры и списки из резервной копии.")
          : translate(
              "Перед обновлением будет создана резервная копия. Активная служба перезапустится.",
            ),
        translate("Продолжить"),
        () => change(a),
      );
    case "motion":
      motionEnabled = !motionEnabled;
      try {
        localStorage.setItem("zapret-motion", motionEnabled ? "on" : "off");
      } catch {}
      syncMotion();
      return render();
    case "reload":
      await refresh(true);
      notice(translate("Состояние обновлено"));
      return;
    case "version":
      version = await api("versions");
      await render();
      return modal(
        translate("Версия Flowseal"),
        translate(
          "<p>Исходная сборка — 2.0.0<br>Последняя версия на GitHub — ",
        ) +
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
        translate("Сбросить правки?"),
        translate(
          "Заново откроется файл с диска. Черновики других файлов сохранятся.",
        ),
        translate("Сбросить"),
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
      $('[data-act="all"]').textContent = on
        ? translate("Снять выбор")
        : translate("Выбрать все");
      return;
    }
    case "cache": {
      const paths = await api("cache");
      if (!paths.length) return notice(translate("Кэш Discord не найден"));
      return modal(
        translate("Очистить кэш Discord?"),
        translate(
          "<p>Сначала закройте Discord. Будут удалены только эти каталоги.</p><pre>",
        ) +
          esc(paths.join("\n")) +
          "</pre>",
        translate("Очистить"),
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
        translate("<p>Код ответа, байты и секунды</p><pre>") +
          esc(text) +
          "</pre>",
        translate("Применить стратегию"),
        () => setting({ profile: v }),
      );
    }
  }
  if (!guard()) return;
  switch (a) {
    case "profile":
      return modal(
        translate("Стратегия"),
        translate(
          "<p>Смена стратегии перезапустит активную службу.</p><label>Профиль",
        ) +
          select(
            "mode",
            Object.fromEntries(s.profiles.map((n) => [n, label(n)])),
            c.profile,
          ) +
          "</label>",
        translate("Применить"),
        () => setting({ profile: $("#mode").value }),
      );
    case "set":
      if (v === c.profile) return;
      return confirmAction(
        label(v),
        translate(
          "Применить стратегию и перезапустить службу, если она активна?",
        ),
        translate("Применить"),
        () => setting({ profile: v }),
      );
    case "game":
      modal(
        translate("Игровой фильтр"),
        translate(
          "<p>Порты через запятую или диапазон, например 1024-5000,8000.</p><label>Протоколы",
        ) +
          select("mode", games, c.game) +
          "</label>" +
          ["tcp", "udp"]
            .map(
              (k) =>
                translate("<label>Порты ") +
                k.toUpperCase() +
                '<input id="' +
                k +
                '" value="' +
                esc(c[k]) +
                '"></label>',
            )
            .join(""),
        translate("Сохранить"),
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
                return notice(
                  translate("Проверьте диапазон портов от 1 до 65535"),
                );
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
        ip ? translate("Фильтр IPSet") : "YouTube WS",
        "<p>" +
          (ip
            ? translate(
                "«Все адреса» снимает ограничение по подсетям. Это может увеличить нагрузку.",
              )
            : translate("Выберите режим обработки соединений Googlevideo.")) +
          translate("</p><label>Режим") +
          select("mode", ip ? ips : modes, ip ? s.ip : c.ws) +
          "</label>",
        translate("Сохранить"),
        () =>
          ip
            ? change("ip", { mode: $("#mode").value })
            : setting({ ws: $("#mode").value }),
      );
    }
    case "fake": {
      const r = await api("samples");
      return modal(
        v === "GAME"
          ? translate("Образец для игр")
          : translate("Образец для Discord"),
        translate("<p>Текущий файл — ") +
          esc(r[v] || translate("пользовательский")) +
          translate("</p><label>Образец UDP") +
          select("mode", Object.fromEntries(r.names.map((x) => [x, x])), r[v]) +
          "</label>",
        translate("Заменить"),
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
          translate(
            "Сохраните или сбросьте черновики в разделе «Списки» перед удалением службы.",
          ),
        );
      }
      return confirmAction(
        translate("Удалить службу?"),
        translate(
          "Служба остановится. Записи Zapret будут удалены из hosts, настройки останутся в резервной копии. Окно приложения сохранится.",
        ),
        translate("Удалить"),
        () => change("remove"),
        true,
      );
    case "reinstall":
      return confirmAction(
        translate("Переустановить службу?"),
        translate(
          "Файл systemd будет восстановлен, служба запустится с текущими настройками.",
        ),
        translate("Переустановить"),
        () => change("reinstall"),
      );
    case "preview": {
      const r = await api("preview");
      return modal(
        translate("Изменения /etc/hosts"),
        translate(
          "<p>Просмотрите записи Flowseal. Существующий блок Zapret будет заменён. Сохранится резервная копия.</p><pre>",
        ) +
          esc(r.text) +
          "</pre>",
        translate("Добавить"),
        () => change("hosts", { sha: r.sha }),
      );
    }
    case "unhosts":
      return confirmAction(
        translate("Убрать записи?"),
        translate("Будет удалён только блок Zapret из /etc/hosts."),
        translate("Убрать"),
        () => change("unhosts"),
        true,
      );
    case "run": {
      if (!selection.size)
        return notice(translate("Выберите хотя бы одну стратегию"));
      const dpi = $("#suite").value === "dpi";
      return confirmAction(
        translate("Начать тест?"),
        translate("Выбрано стратегий — ") +
          selection.size +
          translate(". Будут отправлены сетевые запросы. ") +
          (dpi
            ? translate(
                "На время проверки IPSet переключится в режим «Все адреса». ",
              )
            : "") +
          translate("Не закрывайте приложение до завершения."),
        translate("Начать"),
        () =>
          change(
            "test",
            { names: [...selection], dpi },
            translate("Проверяем стратегии…"),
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
      selection.size === s.profiles.length
        ? translate("Снять выбор")
        : translate("Выбрать все");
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
        const desktop = await api("latest").catch(() => null);
        if (desktop?.tag) notice("Zapret Desktop " + desktop.tag);
        version = await api("versions");
        if (!desktop?.tag && version.replace(/^v/i, "") !== "2.0.0")
          notice(translate("Версия Flowseal на GitHub — ") + version);
      } catch {}
    }
  })
  .catch(fail);
