"""Connectivity checks run only on explicit request."""

import json
import re
import subprocess as sp
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

import zapret as z


def targets(dpi):
    if dpi:
        url = "https://hyperion-cs.github.io/dpi-checkers/ru/tcp-16-20/suite.v2.json"
        return [
            "https://" + r["host"]
            for r in json.loads(z.download(url))
            if re.fullmatch(r"[a-zA-Z0-9.-]+", r["host"])
        ]
    return re.findall(r'(?m)^\w+\s*=\s*"([^"]+)"', (z.ROOT / "targets.txt").read_text())


def probe(url, dpi):
    host = url[5:] if url.startswith("PING:") else urlsplit(url).hostname
    if not host or not re.fullmatch(r"[a-zA-Z0-9.:-]+", host) or host.startswith("-"):
        raise ValueError(url)
    result = {"host": host}
    if not dpi:
        result["ping"] = (
            sp.call(
                ["ping", "-c", "1", "-W", "2", host],
                stdout=sp.DEVNULL,
                stderr=sp.DEVNULL,
            )
            == 0
        )
    if url.startswith("PING:"):
        return result
    for label, flags in [
        ("HTTP", ["--http1.1"]),
        ("TLS1.2", ["--tlsv1.2", "--tls-max", "1.2"]),
        ("TLS1.3", ["--tlsv1.3", "--tls-max", "1.3"]),
    ]:
        cmd = [
            "curl",
            "-q",
            "-sS",
            "--proto",
            "=https,http",
            "-o",
            "/dev/null",
            "-m",
            "8",
            "-w",
            "%{http_code} %{size_download} %{time_total}",
        ] + flags
        if dpi:
            cmd += ["--range", "0-65535"]
        p = sp.run(cmd + ["--", url], capture_output=True, text=True)
        fields = p.stdout.split()
        size = int(fields[1]) if len(fields) == 3 else 0
        result[label] = {
            "ok": p.returncode == 0 and bool(fields) and fields[0] != "000",
            "stats": p.stdout,
            "error": p.stderr.strip(),
            "stall16_20": bool(p.returncode and 16384 <= size <= 20480),
        }
    return result


def selection(spec):
    if not spec:
        return z.PROFILES
    chosen = []
    for a, b in z.ports(spec):
        if b > len(z.PROFILES):
            raise ValueError("Номер вне диапазона")
        chosen.extend(z.PROFILES[a - 1 : b])
    return list(dict.fromkeys(chosen))


def benchmark(c, *, names=None, dpi=False):
    interactive = names is None
    if interactive:
        dpi = z.choose(["HTTP, TLS и ping", "DPI 16–20 КБ"], "Набор") == "DPI 16–20 КБ"
        for i, name in enumerate(z.PROFILES, 1):
            print(i, name)
        names = selection(input("Номера, например 1,3-5. Enter — все > ").strip())
    elif not names or not set(names) <= set(z.PROFILES):
        raise ValueError("Выберите стратегии")
    urls = targets(dpi)
    if not urls:
        raise ValueError("Нет целей")
    print(
        "Будут запросы к",
        len(urls),
        "адресам для каждой стратегии. Служба временно остановится.",
    )
    if interactive and input("Начать? [y/N] ").lower() != "y":
        return
    live = z.active()
    if (
        not live
        and sp.call(
            ["nft", "list", "table", "inet", z.TABLE],
            stdout=sp.DEVNULL,
            stderr=sp.DEVNULL,
        )
        == 0
    ):
        raise RuntimeError("Сначала остановите вручную запущенный экземпляр")
    original = z.LIST.read_bytes()
    report = z.ROOT / ("test-" + str(time.time_ns()) + ".json")
    results = {}
    try:
        if live:
            sp.run(["systemctl", "stop", z.UNIT], check=True)
        if dpi:
            z.atomic(z.LIST, b"")
        for name in names:
            print("Тест", name, flush=True)
            with sp.Popen(
                [sys.executable, str(z.ROOT / "zapret.py"), "run", name],
                start_new_session=True,
                stdout=sp.DEVNULL,
            ) as p:
                try:
                    for _ in range(350):
                        if p.poll() is not None:
                            raise RuntimeError("Не запущен " + name)
                        if (
                            sp.call(
                                ["nft", "list", "table", "inet", z.TABLE],
                                stdout=sp.DEVNULL,
                                stderr=sp.DEVNULL,
                            )
                            == 0
                        ):
                            break
                        time.sleep(0.1)
                    else:
                        raise RuntimeError("Очередь не запущена")
                    with ThreadPoolExecutor(5) as pool:
                        rows = list(pool.map(lambda u: probe(u, dpi), urls))
                    if p.poll() is not None:
                        raise RuntimeError("Движок остановился")
                    score = sum(
                        v["ok"]
                        for row in rows
                        for v in row.values()
                        if isinstance(v, dict)
                    )
                    stalls = sum(
                        v["stall16_20"]
                        for row in rows
                        for v in row.values()
                        if isinstance(v, dict)
                    )
                    results[name] = dict(score=score, stalls=stalls, details=rows)
                    print(name, score, "ответов,", stalls, "обрывов 16–20 КБ")
                    z.atomic(report, json.dumps(results, indent=2).encode())
                finally:
                    p.terminate()
    finally:
        if dpi:
            z.atomic(z.LIST, original)
        if live:
            sp.run(["systemctl", "start", z.UNIT], check=True)
    print(
        "Лучшая по числу ответов",
        max(results, key=lambda k: results[k]["score"]),
        report,
    )
