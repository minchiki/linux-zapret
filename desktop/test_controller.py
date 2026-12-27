"""Run with python3 -m pytest desktop on Linux, without root."""

import hashlib
import shutil

import pytest


import controller as app


@pytest.fixture()
def installed(tmp_path, monkeypatch):
    live = tmp_path / "opt"
    shutil.copytree(app.BUNDLE, live)
    monkeypatch.setattr(app, "LIVE", live)
    monkeypatch.setattr(app, "UNIT", live / "zapret-dy.service")
    monkeypatch.setattr(app.z, "active", lambda: False)
    monkeypatch.setattr(app.z, "check", lambda c: None)
    yield live
    app.z.ROOT = app.BUNDLE


def test_modes(installed):
    app.admin("ip", {"mode": "loaded"})
    assert app.z.ipmode() == "loaded"
    app.admin("ip", {"mode": "any"})
    assert app.z.ipmode() == "any"
    app.admin("ip", {"mode": "none"})
    assert app.z.ipmode() == "none"
    app.admin("settings", {"ws": "ws-fake", "tcp": "555,770-775", "game": "tcp"})
    assert app.z.config()["ws"] == "ws-fake"
    with pytest.raises(ValueError):
        app.admin("settings", {"tcp": "555,9999999"})


def test_assets(installed):
    app.admin("fake", dict(name="stun.bin", target="GAME"))
    assert app.public("samples", {})["GAME"] == "stun.bin"
    with pytest.raises(ValueError):
        app.admin("fake", dict(name="../zapret.py", target="GAME"))
    app.admin("save", dict(index=1, text="example.com"))
    assert app.public("read", dict(index=1)) == "example.com\n"
    with pytest.raises(ValueError):
        app.admin("save", dict(index=2, text="abc"))


def test_hosts_preview(installed, monkeypatch):
    testfile = installed / "hosts"
    testfile.write_text("127.0.0.1 localhost\n")
    data = "192.0.2.1 test.example"
    monkeypatch.setattr(app.z, "download", lambda _: data)
    with pytest.raises(ValueError):
        app.z.hosts(path=testfile, approved_sha="wrong")
    app.z.hosts(path=testfile, approved_sha=hashlib.sha256(data.encode()).hexdigest())
    assert data in testfile.read_text()
    app.z.hosts(True, path=testfile)
    assert testfile.read_text() == "127.0.0.1 localhost\n"
