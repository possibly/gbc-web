#!/usr/bin/env python3
"""Serve the GBC Web gallery and player."""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
WEB_DIR = ROOT / "web"

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".wasm": "application/wasm",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon",
}


def tailnet_ip() -> str | None:
    override = os.environ.get("TAILNET_IP", "").strip()
    if override:
        return override
    try:
        out = subprocess.run(
            ["tailscale", "ip", "-4"],
            capture_output=True,
            text=True,
            timeout=2,
            check=False,
        )
    except (OSError, subprocess.TimeoutExpired):
        return None
    if out.returncode != 0:
        return None
    lines = [line.strip() for line in out.stdout.splitlines() if line.strip()]
    return lines[0] if lines else None


def pretty_title(path: Path) -> str:
    return path.stem.replace("_", " ").replace("-", " ").upper()


class GbcHandler(BaseHTTPRequestHandler):
    server_version = "GbcWeb/1.0"

    def log_message(self, format: str, *args: object) -> None:  # noqa: A002
        status = str(args[1]) if len(args) > 1 else ""
        if status.startswith(("4", "5")):
            sys.stderr.write("%s %s\n" % (self.address_string(), format % args))

    def _send(self, status: int, body: bytes, content_type: str, cache: str) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(body)
            except (BrokenPipeError, ConnectionResetError):
                pass

    def _not_found(self) -> None:
        self._send(404, b"not found\n", "text/plain; charset=utf-8", "no-store")

    def _handle(self) -> None:
        path = urlsplit(self.path).path

        if path == "/games.json" and self.server.preview_manifest is not None:
            body = json.dumps(self.server.preview_manifest).encode("utf-8")
            self._send(200, body, "application/json; charset=utf-8", "no-store")
            return

        if path in ("/rom.gbc", "/rom"):
            if self.server.rom_bytes is None:
                self._not_found()
                return
            self._send(200, self.server.rom_bytes, "application/octet-stream", "no-store")
            return

        if path == "/" and self.server.rom_bytes is not None:
            self.send_response(302)
            self.send_header("Location", "/play.html?game=preview")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        if path == "/":
            path = "/index.html"
        rel = path.lstrip("/")
        target = (WEB_DIR / rel).resolve()
        if target != WEB_DIR and WEB_DIR not in target.parents:
            self._not_found()
            return
        if not target.is_file():
            self._not_found()
            return
        body = target.read_bytes()
        ctype = CONTENT_TYPES.get(target.suffix.lower(), "application/octet-stream")
        self._send(200, body, ctype, "no-cache")

    def do_GET(self) -> None:  # noqa: N802
        self._handle()

    def do_HEAD(self) -> None:  # noqa: N802
        self._handle()


class GbcServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, address: tuple[str, int], rom_path: Path | None, title: str) -> None:
        super().__init__(address, GbcHandler)
        self.rom_bytes = rom_path.read_bytes() if rom_path else None
        self.preview_manifest = None
        if rom_path:
            self.preview_manifest = {
                "games": [
                    {
                        "slug": "preview",
                        "title": title,
                        "description": "Local ROM preview",
                        "rom": "/rom.gbc",
                    }
                ]
            }


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Serve the GBC Web gallery locally or on a network."
    )
    parser.add_argument("rom_pos", nargs="?", help="Optional ROM to preview locally")
    parser.add_argument("--rom", dest="rom_opt", help="Optional ROM to preview locally")
    parser.add_argument(
        "--port",
        type=int,
        default=int(os.environ.get("PORT", "8090")),
        help="Port to listen on (default: PORT or 8090)",
    )
    parser.add_argument(
        "--host",
        default=os.environ.get("HOST", "0.0.0.0"),
        help="Bind address (default: HOST or 0.0.0.0)",
    )
    parser.add_argument(
        "--title",
        default=os.environ.get("GBC_TITLE", ""),
        help="Preview title (default: ROM filename, uppercase)",
    )
    args = parser.parse_args()

    rom_arg = args.rom_opt or args.rom_pos or os.environ.get("GBC_ROM", "")
    rom_path = Path(rom_arg).expanduser().resolve() if rom_arg else None
    if rom_path is not None and not rom_path.is_file():
        raise SystemExit(f"ROM not found: {rom_path}")
    title = args.title.strip() or (pretty_title(rom_path) if rom_path else "")

    if not (WEB_DIR / "index.html").is_file():
        raise SystemExit(f"Missing web player files in {WEB_DIR}")

    try:
        server = GbcServer((args.host, args.port), rom_path, title)
    except OSError as exc:
        raise SystemExit(f"Could not bind {args.host}:{args.port}: {exc}") from exc

    ip = tailnet_ip()
    port = server.server_address[1]
    print("GBC Web gallery", flush=True)
    if rom_path is not None:
        print(f"Preview: {title} ({rom_path.name}, {rom_path.stat().st_size} bytes)", flush=True)
    if ip:
        print(f"Tailnet: http://{ip}:{port}/", flush=True)
    print(f"Local: http://127.0.0.1:{port}/", flush=True)
    print("Ctrl+C to stop.", flush=True)

    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.", flush=True)
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
