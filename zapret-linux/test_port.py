import hashlib
import re

import probes
import pytest
import zapret as z


@pytest.mark.parametrize("profile", z.PROFILES)
@pytest.mark.parametrize("ws", z.WS)
def test_profile(profile, ws):
    assert len(z.PROFILES) == 24
    args = z.arguments(dict(z.DEFAULT, profile=profile, ws=ws, game="all"))
    assert not any("%" in s or "--wf-" in s or "\\" in s for s in args[1:])
    assert ("--name=GooglevideoWS" in args) == (ws != "disabled")
    for arg in args:
        if "=" in arg:
            path = arg.split("=", 1)[1].lstrip("@")
            if path.startswith(("lists/", "lua/")):
                assert (z.ROOT / path).is_file()
    assert "--filter-tcp=1024-65535" in args


@pytest.mark.parametrize(
    "spec", ["0", "1-0", "3-2", "65536", "1,", "a", "80;echo", "1:3", "-1"]
)
def test_invalid_ports(spec):
    with pytest.raises(ValueError):
        z.ports(spec)


def test_rules():
    assert z.merged("80,81,443,1-100,90-150") == "1-150, 443"
    rules = z.rules(dict(z.DEFAULT, game="udp", udp="5000-65535"))
    assert "udp dport { 443, 5000-65535 }" in rules
    assert "flush" not in rules
    assert rules.count("bypass") == 4


def test_assets():
    engines = list((z.ROOT / "engines").glob("linux-*"))
    assert engines
    for engine in engines:
        arch = engine.name.removeprefix("linux-")
        expected = z.HASHES[arch]
        assert (
            hashlib.sha256(
                (z.ROOT / "engines" / ("linux-" + arch)).read_bytes()
            ).hexdigest()
            == expected
        )
    for name in re.findall(
        r'"([^"]+\.bin)"', (z.ROOT / "lua/blobs.lua").read_text(encoding="utf-8")
    ):
        assert (z.ROOT / "bin" / name).stat().st_size > 0


def test_hosts(tmp_path, monkeypatch):
    path = tmp_path / "hosts"
    path.write_text("127.0.0.1 localhost\n")
    monkeypatch.setattr(z, "download", lambda url: "192.0.2.1 test.example")
    monkeypatch.setattr("builtins.input", lambda _: "y")
    z.hosts(False, path)
    z.hosts(False, path)
    assert path.read_text().count("test.example") == 1
    z.hosts(True, path)
    assert path.read_text() == "127.0.0.1 localhost\n"


def test_revert(tmp_path, monkeypatch):
    path = tmp_path / "config"
    path.write_bytes(b"old")
    monkeypatch.setattr(z, "active", lambda: False)

    def reject(c):
        raise ValueError()

    monkeypatch.setattr(z, "check", reject)
    with pytest.raises(ValueError):
        z.change(path, b"new", z.DEFAULT)
    assert path.read_bytes() == b"old"


def test_targets():
    assert len(probes.targets(False)) == 16
    assert probes.selection("1-2,2,3") == z.PROFILES[:3]
    with pytest.raises(ValueError):
        probes.selection("25")


def test_ip_update(tmp_path, monkeypatch):
    path = tmp_path / "ipset-all.txt"
    path.write_bytes(b"203.0.113.113/32\n")
    monkeypatch.setattr(z, "LIST", path)
    monkeypatch.setattr(z, "active", lambda: False)
    monkeypatch.setattr(z, "check", lambda _: None)
    monkeypatch.setattr(z, "download", lambda url: "not an IP")
    with pytest.raises(ValueError):
        z.update_ips(z.DEFAULT)
    assert z.ipmode() == "none"
    monkeypatch.setattr(z, "download", lambda url: "192.0.2.0/24\n# comment")
    z.update_ips(z.DEFAULT)
    assert z.ipmode() == "loaded"
    assert path.read_bytes() == b"192.0.2.0/24\n"


def test_modes(tmp_path, monkeypatch):
    monkeypatch.setattr(z, "CONFIG", tmp_path / "settings.json")
    monkeypatch.setattr(z, "LIST", tmp_path / "ipset")
    monkeypatch.setattr(z, "BACKUP", tmp_path / "backup")
    z.LIST.write_bytes(b"192.0.2.0/24\n")
    monkeypatch.setattr(z, "active", lambda: False)
    monkeypatch.setattr(z, "check", lambda _: None)
    monkeypatch.setattr(z, "versions", lambda: None)
    replies = iter(
        ["4", "4", "1234", "4567", "5", "1", "5", "2", "5", "3", "6", "7", "2", "17"]
    )
    monkeypatch.setattr("builtins.input", lambda _: next(replies))
    z.menu(z.config())
    assert z.config() == dict(
        z.DEFAULT, game="all", tcp="1234", udp="4567", updates=False, ws="ws-fake"
    )
    assert z.LIST.read_bytes() == b"192.0.2.0/24\n"


def test_stall(monkeypatch):
    from subprocess import CompletedProcess

    monkeypatch.setattr(
        probes.sp,
        "run",
        lambda *a, **kw: CompletedProcess([], 28, "200 17001 8.00", "timeout"),
    )
    r = probes.probe("https://test.example", True)
    assert r["TLS1.3"]["stall16_20"] and not r["TLS1.2"]["ok"]
