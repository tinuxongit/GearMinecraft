# Browser version

[test.commonpowered.com](https://test.commonpowered.com) shows six worlds, from 1 to 50 million solid blocks. Gear has no GPU in the browser yet, so Gear makes the blocks and faces as WebAssembly and WebGL 2 draws them.

```sh
sh web/build.sh
cd web && npx wrangler@4 deploy
```

`build.sh` uses Zig, which `gear.exe` needs for WebAssembly. Deploying needs a Wrangler login to the account that owns `commonpowered.com`.

| File | Job |
| --- | --- |
| `src/web_world.gear` | Reads the world settings and writes the world to standard output |
| `src/world_stream.gear` | Faces or cubes of one 64 x 64 chunk |
| `web/public/worlds.json` | The selectable worlds |
| `web/public/worlds.js` | Reads and checks that file |
| `web/public/world-worker.js`, `wasi.js` | Run the module off the main thread and split its output into chunks |
| `web/public/renderer.js`, `shaders.js` | WebGL buffers and draws |
| `web/public/camera.js` | Camera that always fits the whole world |
| `web/public/benchmark.js` | FPS without the limit of the screen |
| `web/public/app.js` | Buttons, dragging and the main loop |
| `web/wrangler.jsonc` | Worker name and domain |

## Worlds

A new entry in `worlds.json` needs no code.

| Field | Meaning |
| --- | --- |
| `side` | Columns per side, up to 1024 |
| `height` | Highest possible block. The ground stays 16 below it |
| `depth` | Extra layers of rock under everything |
| `relief` | Size of hills and lakes in percent |

## Data

- Gear makes one chunk at a time, so memory stays small for every world size.
- The output is the palette (count, then RGBA), then each chunk: left, front, right, back, solid, water and six counts as 32-bit words, then the items.
- A face has 8 bytes: position and block in one word, four corner shades in the other. Faces are grouped by direction, so whole groups that look away are not drawn. A cube has 4 bytes.
- The FPS number stops at the refresh rate of the screen. Benchmark draws for 5 seconds without that limit and waits for the GPU after each frame.
- Triangles counts what the last frame drew.
