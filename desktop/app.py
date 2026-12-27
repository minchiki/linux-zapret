#!/usr/bin/python3 -I
import json
import os
from pathlib import Path
import subprocess as sp
import sys
import threading
import gi

gi.require_version("Gtk", "3.0")
gi.require_version("WebKit2", "4.1")
from gi.repository import GLib, Gtk, WebKit2, Gdk

BASE = Path(__file__).resolve().parent
sys.path.insert(0, str(BASE))
import controller

GLib.set_prgname("zapret-desktop")
GLib.set_application_name("Zapret")
window = Gtk.Window(title="Zapret")
window.set_icon_name("zapret-desktop")
screen = Gdk.Display.get_default()
monitor = screen.get_primary_monitor() or screen.get_monitor(0)
area = monitor.get_workarea()
window.set_default_size(min(1080, area.width - 30), min(798, area.height - 52))
window.set_size_request(min(740, area.width - 30), min(525, area.height - 52))
window.set_position(Gtk.WindowPosition.CENTER)
manager = WebKit2.UserContentManager()
manager.register_script_message_handler("native")
web = WebKit2.WebView.new_with_user_content_manager(manager)
web.set_background_color(Gdk.RGBA(0.063, 0.067, 0.075, 1))
web.get_settings().set_enable_developer_extras(False)
web.connect("context-menu", lambda *_: True)
uri = (BASE / "ui/index.html").as_uri()


def policy(view, decision, kind):
    if kind in (
        WebKit2.PolicyDecisionType.NAVIGATION_ACTION,
        WebKit2.PolicyDecisionType.NEW_WINDOW_ACTION,
    ):
        if decision.get_navigation_action().get_request().get_uri() != uri:
            decision.ignore()
            return True
    return False


web.connect("decide-policy", policy)
public = {
    "state",
    "samples",
    "read",
    "document",
    "preview",
    "versions",
    "latest",
    "reports",
    "report",
    "cache",
    "clear",
}
busy = threading.Lock()
dirty = False


def reply(i, data, error):
    script = "window.receive(" + json.dumps([i, data, error]) + ")"
    web.evaluate_javascript(script, -1, None, None, None, None, None)
    return False


def open_package(i, path):
    from gi.repository import Gio

    try:
        Gio.AppInfo.launch_default_for_uri(path.as_uri(), None)
        reply(i, str(path), None)
    except GLib.Error:
        reply(i, None, "DEB: " + str(path))
    return False


def worker(req):
    i = req["id"]
    try:
        action = req["action"]
        if action == "package":
            path = controller.fetch_deb(req["data"]["tag"])
            GLib.idle_add(open_package, i, path)
            return
        if action in public:
            value = controller.public(action, req["data"])
        else:
            if not busy.acquire(False):
                raise ValueError("Операция уже выполняется")
            try:
                p = sp.run(
                    ["/usr/bin/pkexec", str(BASE / "controller.py")],
                    input=json.dumps(req),
                    text=True,
                    capture_output=True,
                    errors="replace",
                )
                if p.returncode:
                    raise RuntimeError(
                        "Подтверждение отменено"
                        if p.returncode in (126, 127)
                        else (p.stderr or p.stdout)[-2000:]
                    )
                value = p.stdout.strip()
            finally:
                busy.release()
        GLib.idle_add(reply, i, value, None)
    except Exception as e:
        GLib.idle_add(reply, i, None, str(e))


import shutil


prefs = Path(GLib.get_user_config_dir()) / "zapret-desktop/window.json"
try:
    geometry = json.loads(prefs.read_text())
    width, height, x, y = map(int, geometry)
    window.set_default_size(min(width, area.width), min(height, area.height))
    window.set_position(Gtk.WindowPosition.NONE)
    window.move(
        max(area.x, min(x, area.x + area.width - 100)),
        max(area.y, min(y, area.y + area.height - 80)),
    )
except (OSError, ValueError, TypeError):
    pass


def remember(*args):
    try:
        prefs.parent.mkdir(exist_ok=True, parents=True)
        prefs.write_text(json.dumps([*window.get_size(), *window.get_position()]))
    except OSError:
        pass


def make_indicator():
    try:
        gi.require_version("AyatanaAppIndicator3", "0.1")
        from gi.repository import AyatanaAppIndicator3 as A
    except (ImportError, ValueError):
        return None
    item = A.Indicator.new(
        "zapret-desktop", "zapret-desktop", A.IndicatorCategory.APPLICATION_STATUS
    )
    menu = Gtk.Menu()
    for title, fn in [("Zapret", window.present), ("Exit / Выход", window.close)]:
        row = Gtk.MenuItem(label=title)
        row.connect("activate", lambda _, f=fn: f())
        menu.append(row)
    menu.show_all()
    item.set_menu(menu)
    item.set_status(A.IndicatorStatus.ACTIVE)
    return item


indicator = make_indicator()


def local(req):
    action = req["action"]
    data = req["data"]
    if action == "tray":
        if not indicator or not indicator.get_property("connected"):
            raise ValueError(
                "Системный трей недоступен. Проверьте поддержку AppIndicator."
            )
        remember()
        window.hide()
        return True
    if action == "releases":
        from gi.repository import Gio

        Gio.AppInfo.launch_default_for_uri(
            "https://github.com/minchiki/linux-zapret/releases/latest", None
        )
        return True
    opening = action == "openSettings"
    english = data.get("en")
    title = (
        ("Open" if opening else "Save")
        if english
        else ("Открыть" if opening else "Сохранить")
    )
    dialog = Gtk.FileChooserDialog(
        title=title,
        transient_for=window,
        action=Gtk.FileChooserAction.OPEN if opening else Gtk.FileChooserAction.SAVE,
    )
    dialog.add_buttons(
        "Cancel" if english else "Отмена",
        Gtk.ResponseType.CANCEL,
        title,
        Gtk.ResponseType.OK,
    )
    if not opening:
        dialog.set_do_overwrite_confirmation(True)
        dialog.set_current_name(
            "zapret-settings.json"
            if action == "exportSettings"
            else "zapret-report.txt"
        )
    try:
        if dialog.run() != Gtk.ResponseType.OK:
            return None
        path = Path(dialog.get_filename())
    finally:
        dialog.destroy()
    if opening:
        if not path.is_file() or path.stat().st_size > 16384:
            raise ValueError("Нужен JSON до 16 КБ")
        return controller.import_settings(
            json.loads(path.read_text(encoding="utf-8-sig"))
        )
    text = (
        json.dumps(controller.public("state", {})["settings"], indent=2)
        if action == "exportSettings"
        else str(data["report"])
    )
    path.write_text(text + "\n", encoding="utf-8")
    return True


def message(_, result):
    if web.get_uri() != uri:
        return
    req = json.loads(result.get_js_value().to_string())
    if req["action"] in (
        "openSettings",
        "exportSettings",
        "exportReport",
        "tray",
        "releases",
    ):
        try:
            reply(req["id"], local(req), None)
        except Exception as e:
            reply(req["id"], None, str(e))
        return
    if req["action"] == "notify":
        if shutil.which("notify-send"):
            sp.Popen(
                ["notify-send", "-a", "Zapret", "--", "Zapret", str(req["data"])[:200]]
            )
        return
    if req["action"] == "dirty":
        global dirty
        dirty = bool(req["data"])
        return
    threading.Thread(target=worker, args=(req,), daemon=True).start()


manager.connect("script-message-received::native", message)


def closing(*_):
    remember()
    if busy.locked():
        dlg = Gtk.MessageDialog(
            transient_for=window,
            modal=True,
            message_type=Gtk.MessageType.INFO,
            buttons=Gtk.ButtonsType.OK,
            text="Дождитесь завершения операции",
        )
        dlg.run()
        dlg.destroy()
        return True
    if dirty:
        dlg = Gtk.MessageDialog(
            transient_for=window,
            modal=True,
            message_type=Gtk.MessageType.QUESTION,
            buttons=Gtk.ButtonsType.NONE,
            text="Закрыть без сохранения изменений в списках?",
        )
        dlg.add_button("Вернуться", Gtk.ResponseType.CANCEL)
        dlg.add_button("Закрыть без сохранения", Gtk.ResponseType.ACCEPT)
        dlg.set_default_response(Gtk.ResponseType.CANCEL)
        result = dlg.run()
        dlg.destroy()
        return result != Gtk.ResponseType.ACCEPT
    return False


window.connect("delete-event", closing)
window.connect("destroy", Gtk.main_quit)
window.add(web)
web.load_uri(uri)
window.show_all()
Gtk.main()
