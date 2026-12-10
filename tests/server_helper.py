import os
import pathlib
import socket
import subprocess
import time
import urllib.request

CLIENT_DIR = pathlib.Path(__file__).resolve().parent.parent / "client"


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _wait_ready(url: str, timeout: float = 30.0) -> None:
    deadline = time.time() + timeout
    last_err = None
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(url, timeout=2) as resp:
                if resp.status == 200:
                    return
        except Exception as exc:
            last_err = exc
            time.sleep(0.3)
    raise RuntimeError(f"ChronoHealth server did not start at {url}: {last_err}")


class PreviewServer:
    def __init__(self) -> None:
        self.external_url = os.environ.get("CHRONOHEALTH_URL")
        self.proc = None
        self.url = self.external_url or ""

    def __enter__(self) -> str:
        if self.external_url:
            _wait_ready(self.external_url)
            return self.external_url

        if not (CLIENT_DIR / "dist" / "index.html").exists():
            raise RuntimeError(
                f"Built web assets missing at {CLIENT_DIR / 'dist'}. Run 'npm run build' first."
            )

        port = _find_free_port()
        self.url = f"http://127.0.0.1:{port}"
        npx_cmd = "npx.cmd" if os.name == "nt" else "npx"
        self.proc = subprocess.Popen(
            [npx_cmd, "vite", "preview", "--host", "127.0.0.1", "--port", str(port), "--strictPort"],
            cwd=str(CLIENT_DIR),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
        )
        _wait_ready(self.url, timeout=30.0)
        return self.url

    def __exit__(self, exc_type, exc_val, exc_tb) -> None:
        if self.proc is not None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.proc.kill()
