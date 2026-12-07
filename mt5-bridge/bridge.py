"""Alphentra Bridge local discovery service. No trading or remote pairing is exposed yet."""
from __future__ import annotations
import json
import os
import platform
import sys
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

VERSION = "0.1.0"
HOST = "127.0.0.1"
PORT = int(os.environ.get("ALPHENTRA_BRIDGE_PORT", "8765"))
ALLOWED_ORIGIN = os.environ.get("ALPHENTRA_ALLOWED_ORIGIN", "http://localhost:3000").rstrip("/")
MAX_REQUEST_BYTES = 4096


def discover_mt5_installations() -> list[dict[str, str]]:
    """Find likely MT5 terminal installations without opening or controlling them."""
    if os.name != "nt":
        return []
    found: dict[str, dict[str, str]] = {}
    try:
        import winreg
        roots = [
            (winreg.HKEY_CURRENT_USER, r"Software\MetaQuotes\Terminal"),
            (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\MetaQuotes\Terminal"),
            (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\MetaQuotes\Terminal"),
        ]
        for hive, key_path in roots:
            try:
                with winreg.OpenKey(hive, key_path) as root:
                    index = 0
                    while True:
                        try:
                            subkey = winreg.EnumKey(root, index)
                            index += 1
                        except OSError:
                            break
                        try:
                            with winreg.OpenKey(root, subkey) as terminal_key:
                                value, _ = winreg.QueryValueEx(terminal_key, "Path")
                                terminal_path = Path(value)
                                exe = terminal_path / "terminal64.exe"
                                if not exe.exists():
                                    exe = terminal_path / "terminal.exe"
                                if exe.exists():
                                    found[str(exe).lower()] = {
                                        "name": terminal_path.parent.name or "MetaTrader 5",
                                        "executable": str(exe),
                                        "source": "windows_registry",
                                    }
                        except OSError:
                            continue
            except OSError:
                continue
    except ImportError:
        pass

    candidates = [
        Path(os.environ.get("ProgramFiles", r"C:\Program Files")) / "MetaTrader 5" / "terminal64.exe",
        Path(os.environ.get("ProgramFiles(x86)", r"C:\Program Files (x86)")) / "MetaTrader 5" / "terminal.exe",
    ]
    for exe in candidates:
        if exe.exists():
            found[str(exe).lower()] = {
                "name": exe.parent.name,
                "executable": str(exe),
                "source": "standard_location",
            }
    return sorted(found.values(), key=lambda item: item["executable"].lower())


class Handler(BaseHTTPRequestHandler):
    server_version = "AlphentraBridge/" + VERSION

    def _send(self, status: int, payload: dict) -> None:
        body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        origin = self.headers.get("Origin", "")
        if origin == ALLOWED_ORIGIN:
            self.send_header("Access-Control-Allow-Origin", ALLOWED_ORIGIN)
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(body)

    def _origin_allowed(self) -> bool:
        origin = self.headers.get("Origin")
        # Native local health checks may omit Origin; browsers may not.
        return origin is None or origin == ALLOWED_ORIGIN

    def do_OPTIONS(self) -> None:
        if not self._origin_allowed():
            self._send(403, {"error": "origin_not_allowed"})
            return
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", ALLOWED_ORIGIN)
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Max-Age", "300")
        self.send_header("Vary", "Origin")
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path not in ("/health", "/api/terminals"):
            self._send(404, {"error": "not_found"})
            return
        if not self._origin_allowed():
            self._send(403, {"error": "origin_not_allowed"})
            return
        if parsed.path == "/health":
            self._send(200, {
                "service": "Alphentra Bridge",
                "version": VERSION,
                "status": "local_service_running",
                "platform": platform.system().lower(),
                "mt5_discovery": "available" if os.name == "nt" else "windows_only",
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "trading_enabled": False,
                "paired": False,
            })
            return
        terminals = discover_mt5_installations()
        self._send(200, {
            "terminals": terminals,
            "count": len(terminals),
            "discovery_only": True,
            "message": "Installation paths only. No terminal has been opened or connected.",
        })

    def log_message(self, fmt: str, *args) -> None:
        print("[bridge] " + (fmt % args))


def main() -> None:
    if os.name != "nt":
        print("Warning: terminal discovery is supported on Windows only.")
    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"Alphentra Bridge {VERSION} listening at http://{HOST}:{PORT}")
    print(f"Allowed browser origin: {ALLOWED_ORIGIN}")
    print("Discovery only: no MT5 account connection, pairing, or trading is enabled.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopping Alphentra Bridge...")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
