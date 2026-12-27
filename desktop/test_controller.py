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
    app.admin(
        "save",
        dict(
            index=1,
            text="example.com",
            revision=app.public("document", {"index": 1})["revision"],
        ),
    )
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


@pytest.mark.parametrize("i,name", list(enumerate(app.FILES)))
def test_list_editor(installed, i, name):
    import io
    import json

    doc = app.public("document", dict(index=i))
    assert not doc["history"]
    record = "192.0.2.7" if name.startswith("ipset-") else "test.example"
    text = doc["text"] + "\n# проверка\n" + record + "\n"
    payload = json.dumps(dict(index=i, text=text, revision=doc["revision"])).encode()
    app.admin("save", app.read_request(io.BytesIO(payload)))
    current = app.public("document", dict(index=i))
    assert current["history"] and current["text"].endswith(record + "\n")
    previous = app.public("document", dict(index=i, previous=True))
    assert previous["text"] == doc["text"]
    assert previous["revision"] == current["revision"]
    with pytest.raises(ValueError, match="изменился"):
        app.admin("save", dict(index=i, text=record, revision=doc["revision"]))


@pytest.mark.parametrize("i", [-1, 9, True, "../hosts"])
def test_invalid_index(installed, i):
    with pytest.raises(ValueError):
        app.public("document", dict(index=i))


def test_editor_rollback(installed, monkeypatch):
    doc = app.public("document", dict(index=3))

    def reject(c):
        raise RuntimeError("fail")

    monkeypatch.setattr(app.z, "check", reject)
    with pytest.raises(RuntimeError):
        app.admin("save", dict(index=3, text="test.example", revision=doc["revision"]))
    assert app.public("document", dict(index=3)) == doc


@pytest.mark.parametrize(
    "i,text",
    [
        (3, "# empty"),
        (4, "https://test.example"),
        (7, "192.0.2.0/44"),
        (8, "test.example"),
    ],
)
def test_bad_entry(installed, i, text):
    doc = app.public("document", dict(index=i))
    with pytest.raises(ValueError):
        app.admin("save", dict(index=i, text=text, revision=doc["revision"]))
    assert app.public("document", dict(index=i)) == doc
