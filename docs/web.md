# Browser version

[test.commonpowered.com](https://test.commonpowered.com) shows the same world. Gear has no GPU in the browser yet, so Gear makes the blocks and faces as WebAssembly and WebGL 2 draws them.

```sh
sh web/build.sh
cd web && npx wrangler@4 deploy
```

`build.sh` uses Zig, which `gear.exe` needs for WebAssembly. Deploying needs a Wrangler login to the account that owns `commonpowered.com`.

| File | Job |
| --- | --- |
| `src/web_world.gear` | Writes the world, its faces and its cubes to standard output |
| `web/public/world-worker.js` | Runs the module off the main thread and reads that output |
| `web/public/renderer.js` | WebGL buffers, shaders and draws |
| `web/public/camera.js` | Camera that always fits the whole world |
| `web/public/app.js` | Buttons, dragging, FPS and benchmark |
| `web/wrangler.jsonc` | Worker name and domain |

- The FPS number stops at the refresh rate of the screen. Benchmark draws for 5 seconds without that limit and waits for the GPU after each frame.
- The output is 5 numbers (side, height, solid, water, chunks), then each chunk (x, z, vertex bytes, index count, vertices, indices), then 8 bytes per cube. All numbers are 32-bit little-endian.
