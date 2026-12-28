# Browser version

[test.commonpowered.com](https://test.commonpowered.com) shows seven worlds of up to 100 million solid blocks. The 10M world is a snow castle with a gorilla on its tower, the 100M world an astronaut on the moon. Gear cannot use the GPU in the browser yet, so Gear makes the blocks and faces as WebAssembly and WebGL 2 draws them.

```sh
sh web/build.sh
cd web && npx wrangler@4 deploy
```

`gear.exe` writes the WebAssembly module by itself, so `build.sh` needs no other tool. Do not add `--fast`, because that mode needs Zig. Deploying needs a Wrangler login to the account that owns `commonpowered.com`.

| File | Job |
| --- | --- |
| `src/web_world.gear` | Reads the world settings and writes the world to standard output |
| `src/world_stream.gear` | Faces of one 64 x 64 chunk |
| `web/public/worlds.json` | The selectable worlds |
| `web/public/worlds.js` | Reads and checks that file |
| `web/public/loader.js` | Shares the chunks among up to 16 workers, 6 on touch devices. Workers stay open between worlds |
| `web/public/world-worker.js`, `wasi.js` | Run the module off the main thread and split its output into chunks |
| `web/public/castle.txt`, `astronaut.txt` | The 10M and 100M worlds, see [models.md](models.md) |
| `web/public/renderer.js`, `shaders.js`, `program.js` | WebGL buffers and draws |
| `web/public/shadows.js`, `lighting.js` | Sun shadows and light, see [looks.md](looks.md) |
| `web/public/textures.js`, `textures.json`, `textures.png` | Block textures, see [looks.md](looks.md) |
| `web/public/faces.js` | The six sides of a cube |
| `web/public/camera.js` | Camera that fits the whole world at zoom 1 |
| `web/public/pointer.js` | Dragging, pinching and the wheel |
| `web/public/benchmark.js` | FPS without the limit of the screen |
| `web/public/app.js` | Buttons and the main loop |
| `web/wrangler.jsonc` | Worker name and domain |

## Worlds

A new entry in `worlds.json` needs no code.

| Field | Meaning |
| --- | --- |
| `kind` | `island` or `model` |
| `side` | Columns per side |
| `height` | Highest possible block, up to 1023. The ground of an island stays 16 below it |
| `depth` | Island: extra layers of rock under everything |
| `relief` | Island: size of hills and lakes in percent |
| `file` | Model: its text file |
| `sky` | Model: a name from `SKIES` in `worlds.js`, see [looks.md](looks.md) |
| `angle`, `tilt` | Model: first view in degrees |
| `focus` | Model: height the camera looks at when zoomed in |
| `outline` | Model: rings of height and radius that enclose it. The camera fits them on screen |

## Data

- Gear makes one chunk at a time, so memory stays small for every world size. Chunks are sorted from the center. Gear reads the number of the next chunk from standard input, after the model if there is one, and stops at the end of the input. See [speed.md](speed.md).
- The output is the palette (count, then RGBA), then each chunk: left, front, right, back, solid, water and six counts as 32-bit words, then the items.
- A position word has x (6 bits), z (6), y (10) and block (10), counted from the corner of the chunk.
- A face has 8 bytes: position and block in one word, four corner shades in the other. Faces are grouped by direction, so whole groups that look away are not drawn. Buried blocks have no faces, because nobody can see them.
- On upright screens the world is fitted between the panel and the buttons.
- Blocks smaller than a pixel must not get brighter than their color: the shade is `centroid` and clamped, the color is `flat`. Otherwise antialiasing leaves white dots.
- The FPS number stops at the refresh rate of the screen. Benchmark draws for 5 seconds without that limit and waits for the GPU after each frame.
- Triangles counts what the last frame drew.
