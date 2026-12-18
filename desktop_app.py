import socket
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

from backend.config import BASE_DIR, WORKSPACE_DIR


def _find_free_port(preferred: int = 8765) -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        if s.connect_ex(("127.0.0.1", preferred)) != 0:
            return preferred
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def _wait_for_server(url: str, timeout: float = 25.0) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            with urllib.request.urlopen(f"{url}/api/health", timeout=1.0) as resp:
                if resp.status == 200:
                    return True
        except Exception:
            time.sleep(0.2)
    return False


def _find_app_browser() -> Path | None:
    candidates = [
        Path(r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"),
        Path(r"C:\Program Files\Microsoft\Edge\Application\msedge.exe"),
        Path(r"C:\Program Files\Google\Chrome\Application\chrome.exe"),
        Path.home() / r"AppData\Local\Google\Chrome\Application\chrome.exe",
    ]
    for p in candidates:
        if p.exists():
            return p
    return None


def main() -> None:
    log_path = WORKSPACE_DIR / "clipzo_boot.log"
    port = _find_free_port(8765)
    url = f"http://127.0.0.1:{port}"

    py_exe = Path(sys.executable)
    python_cli = py_exe.parent / "python.exe"
    if not python_cli.exists():
        python_cli = py_exe

    creation_flags = getattr(subprocess, "CREATE_NO_WINDOW", 0x08000000)
    log_file = log_path.open("w", encoding="utf-8")
    server_proc = subprocess.Popen(
        [
            str(python_cli),
            "-m",
            "uvicorn",
            "backend.main:app",
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
            "--workers",
            "1",
            "--log-level",
            "warning",
        ],
        cwd=str(BASE_DIR),
        creationflags=creation_flags,
        stdout=log_file,
        stderr=log_file,
    )

    try:
        if not _wait_for_server(url):
            webbrowser.open(url)
            return

        browser_exe = _find_app_browser()
        if browser_exe is not None:
            profile_dir = BASE_DIR / "workspace" / "clipzo_profile"
            profile_dir.mkdir(parents=True, exist_ok=True)
            app_proc = subprocess.Popen(
                [
                    str(browser_exe),
                    f"--app={url}",
                    f"--user-data-dir={str(profile_dir)}",
                    "--window-size=1280,800",
                    "--no-first-run",
                    "--no-default-browser-check",
                    "--disable-extensions",
                    "--renderer-process-limit=2",
                    "--disable-background-networking",
                    "--disable-sync",
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            app_proc.wait()
        else:
            webbrowser.open(url)
            server_proc.wait()
    finally:
        try:
            server_proc.terminate()
            server_proc.wait(timeout=3)
        except Exception:
            try:
                server_proc.kill()
            except Exception:
                pass
        try:
            log_file.close()
        except Exception:
            pass


if __name__ == "__main__":
    main()
