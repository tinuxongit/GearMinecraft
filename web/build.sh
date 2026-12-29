#!/bin/sh
set -e
cd "$(dirname "$0")/.."
toolchain/gear.exe build src/web_world.gear --target wasm --stack 1MB
mv src/web_world.wasm web/public/world.wasm
cp assets/PixelifySans.ttf web/public/
