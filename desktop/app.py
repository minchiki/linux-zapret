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


def worker(req):
    i = req["id"]
    try:
        action = req["action"]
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


def message(_, result):
    if web.get_uri() != uri:
        return
    req = json.loads(result.get_js_value().to_string())
    if req["action"] == "dirty":
        global dirty
        dirty = bool(req["data"])
        return
    threading.Thread(target=worker, args=(req,), daemon=True).start()


manager.connect("script-message-received::native", message)


def closing(*_):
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
