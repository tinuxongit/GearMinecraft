#!/bin/sh
set -e
cd "$(dirname "$0")/.."
command -v zig >/dev/null || PATH="$(cygpath "$LOCALAPPDATA")/Programs/zig-0.14.1/ziglang:$PATH"
toolchain/gear.exe build src/web_world.gear --fast --target wasm
mv src/web_world.wasm web/public/world.wasm
cp assets/PixelifySans.ttf web/public/
