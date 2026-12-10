from concurrent.futures import ThreadPoolExecutor
import pathlib
import re
import sys
import time
import pytest
import requests

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from server_helper import PreviewServer

ROOT_DIR = pathlib.Path(__file__).resolve().parent.parent.parent
DIST_DIR = ROOT_DIR / "client" / "dist"


@pytest.fixture(scope="module")
def app_url():
    with PreviewServer() as url:
        yield url


@pytest.fixture(scope="module")
def asset_paths(app_url):
    html = requests.get(f"{app_url}/", timeout=5).text
    srcs = re.findall(r'(?:src|href)="(/assets/[^"]+)"', html)
    if not srcs:
        srcs = ["/"]
    return srcs


def _fetch_once(url: str, method: str = "GET") -> tuple[int, float, int]:
    t0 = time.perf_counter()
    resp = requests.request(method, url, timeout=10)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    return resp.status_code, elapsed_ms, len(resp.content)


def _run_concurrent_burst(url: str, concurrency: int, total_requests: int, method: str = "GET"):
    with ThreadPoolExecutor(max_workers=concurrency) as pool:
        results = list(pool.map(lambda _: _fetch_once(url, method), range(total_requests)))
    statuses = [r[0] for r in results]
    latencies = sorted(r[1] for r in results)
    sizes = [r[2] for r in results]
    avg_ms = sum(latencies) / len(latencies)
    p95_idx = max(0, int(len(latencies) * 0.95) - 1)
    p95_ms = latencies[p95_idx]
    return statuses, avg_ms, p95_ms, max(latencies), sizes


# ---------------------------------------------------------------------------
# 1. Concurrent Page Load Bursts (100 cases: TC-LOD-001 .. TC-LOD-100)
# ---------------------------------------------------------------------------
PAGE_BURST_CASES = [
    (f"TC-LOD-{i:03d}", 5 + ((i - 1) % 5) * 5, 10 + ((i - 1) % 3) * 5)
    for i in range(1, 101)
]


@pytest.mark.parametrize("tc_id,concurrency,total_reqs", PAGE_BURST_CASES)
def test_load_concurrent_page_burst(app_url, record_meta, tc_id, concurrency, total_reqs):
    statuses, avg_ms, p95_ms, max_ms, sizes = _run_concurrent_burst(
        f"{app_url}/", concurrency, total_reqs
    )
    record_meta(
        tc_id,
        "Concurrent Page Load",
        f"GET / with {concurrency} workers x {total_reqs} reqs",
        f"concurrency={concurrency}, reqs={total_reqs}",
        detail=f"avg={avg_ms:.1f}ms, p95={p95_ms:.1f}ms, max={max_ms:.1f}ms, bytes={sizes[0]}",
    )
    assert all(s == 200 for s in statuses), f"Non-200 status: {statuses}"
    assert all(sz > 100 for sz in sizes)
    assert p95_ms < 2500.0, f"P95 exceeded SLA: {p95_ms:.1f}ms"


# ---------------------------------------------------------------------------
# 2. Concurrent Static Bundle & CSS Asset Bursts (100 cases: TC-LOD-101 .. 200)
# ---------------------------------------------------------------------------
ASSET_BURST_CASES = [
    (f"TC-LOD-{i:03d}", 5 + ((i - 101) % 4) * 5, 8 + ((i - 101) % 3) * 4, i - 101)
    for i in range(101, 201)
]


@pytest.mark.parametrize("tc_id,concurrency,total_reqs,asset_idx", ASSET_BURST_CASES)
def test_load_concurrent_asset_burst(app_url, asset_paths, record_meta, tc_id, concurrency, total_reqs, asset_idx):
    path = asset_paths[asset_idx % len(asset_paths)]
    statuses, avg_ms, p95_ms, max_ms, sizes = _run_concurrent_burst(
        f"{app_url}{path}", concurrency, total_reqs
    )
    record_meta(
        tc_id,
        "Concurrent Asset Load",
        f"GET {path} with {concurrency} workers x {total_reqs} reqs",
        path,
        detail=f"avg={avg_ms:.1f}ms, p95={p95_ms:.1f}ms, max={max_ms:.1f}ms, bytes={sizes[0]}",
    )
    assert all(s == 200 for s in statuses)
    assert len(set(sizes)) == 1 and sizes[0] > 0
    assert p95_ms < 2500.0


# ---------------------------------------------------------------------------
# 3. Sustained Keep-Alive, SPA Route & Stress Checks (100 cases: TC-LOD-201 .. 300)
# ---------------------------------------------------------------------------
SPA_ROUTES = [
    "/", "/?view=dashboard", "/?view=log-symptoms", "/?view=timeline",
    "/?view=patterns", "/?view=reports", "/?view=profile", "/index.html",
    "/?theme=teal", "/?mobile=android",
]
SUSTAINED_CASES = [
    (f"TC-LOD-{i:03d}", SPA_ROUTES[(i - 201) % len(SPA_ROUTES)], "HEAD" if i % 5 == 0 else "GET")
    for i in range(201, 301)
]


@pytest.mark.parametrize("tc_id,route,method", SUSTAINED_CASES)
def test_load_sustained_keepalive_session(app_url, record_meta, tc_id, route, method):
    latencies = []
    with requests.Session() as sess:
        for _ in range(5):
            t0 = time.perf_counter()
            r = sess.request(method, f"{app_url}{route}", timeout=5)
            latencies.append((time.perf_counter() - t0) * 1000.0)
            assert r.status_code == 200
    avg_ms = sum(latencies) / len(latencies)
    max_ms = max(latencies)
    record_meta(
        tc_id,
        "Sustained Keep-Alive Load",
        f"5x persistent {method} {route}",
        f"{method} {route}",
        detail=f"avg={avg_ms:.1f}ms, max={max_ms:.1f}ms, ok=5/5",
    )
    assert max_ms < 2000.0
