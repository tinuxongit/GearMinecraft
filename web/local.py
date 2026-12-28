import functools
import os
import re
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import block_textures

WEB = Path(__file__).parent
LOCAL = WEB / "local"


class Handler(SimpleHTTPRequestHandler):
    def translate_path(self, path: str) -> str:
        served = Path(super().translate_path(path))
        own = LOCAL / served.name
        return str(own if own.is_file() else served)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        super().end_headers()

    def log_message(self, format: str, *args: object) -> None:
        pass


class Server(ThreadingHTTPServer):
    request_queue_size = 128


def newest_minecraft() -> Path:
    versions = Path(os.environ["APPDATA"]) / ".minecraft" / "versions"
    found: list[tuple[tuple[int, ...], Path]] = []
    for folder in versions.iterdir():
        jar = folder / f"{folder.name}.jar"
        if re.fullmatch(r"\d+(\.\d+)+", folder.name) and jar.is_file():
            found.append((tuple(map(int, folder.name.split("."))), jar))
    if not found:
        raise SystemExit(f"No Minecraft release in {versions}")
    return max(found)[1]


def main() -> None:
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8080
    source = newest_minecraft()
    block_textures.build(source, LOCAL)
    print(f"Textures from {source.name}: http://127.0.0.1:{port}", flush=True)
    handler = functools.partial(Handler, directory=str(WEB / "public"))
    Server(("127.0.0.1", port), handler).serve_forever()


main()
