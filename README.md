<p align="center">
  <a href="https://test.commonpowered.com"><img src="docs/images/banner.jpg" alt="GearMinecraft" width="100%"></a>
</p>

<p align="center">
  A voxel engine demo that generates and renders worlds of up to 100 million blocks.<br>
  Written in <a href="https://gear.commonpowered.com">Gear</a>, compiled to WebAssembly, drawn with WebGL 2.
</p>

<p align="center">
  <a href="https://test.commonpowered.com"><img src="https://img.shields.io/badge/live_demo-online-f0963e?style=flat-square" alt="Live demo"></a>
  <a href="https://gear.commonpowered.com"><img src="https://img.shields.io/badge/language-Gear-14182b?style=flat-square" alt="Language: Gear"></a>
  <img src="https://img.shields.io/badge/WebAssembly-110_KB-654ff0?style=flat-square&logo=webassembly&logoColor=white" alt="WebAssembly, 110 KB">
  <img src="https://img.shields.io/badge/WebGL-2.0-990000?style=flat-square&logo=webgl&logoColor=white" alt="WebGL 2.0">
  <img src="https://img.shields.io/badge/Vulkan-1.0-ac162c?style=flat-square&logo=vulkan&logoColor=white" alt="Vulkan 1.0">
</p>

<p align="center">
  <a href="https://test.commonpowered.com"><b>Live demo</b></a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#performance">Performance</a> ·
  <a href="#why-it-is-fast">Why it is fast</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#adding-a-world">Adding a world</a> ·
  <a href="ARCHITECTURE.md">Docs</a>
</p>

<table>
  <tr>
    <td width="33%"><img src="docs/images/island.jpg" alt="Island with lakes, forests and mountains"></td>
    <td width="33%"><img src="docs/images/castle.jpg" alt="Snow castle with a gorilla on its tower"></td>
    <td width="33%"><img src="docs/images/astronaut.jpg" alt="Astronaut on a cratered moon"></td>
  </tr>
  <tr>
    <td align="center">Island, 50M</td>
    <td align="center">Snow castle, 10M</td>
    <td align="center">Astronaut, 100M</td>
  </tr>
</table>

## Features

- Seven worlds between 1M and 100M solid blocks, always drawn in full. No fog, no LOD.
- Multithreaded generation: up to 16 workers pull 64 × 64 chunks from a shared atomic counter.
- 8 bytes per face, drawn with instancing and grouped by direction to skip whole groups that face away.
- Baked ambient occlusion and a static shadow map that each chunk is rendered into once.
- Models are plain text files with shapes, repetition and mirroring.
- Deterministic output: the same settings give the same bytes.
- No runtime dependencies in the page and no bundler.
- Native Windows build that uses Gear's Vulkan backend.

This is a rendering demo. There is no player, physics or block editing.

## Quick start

The Gear compiler for Windows x64 ships in `toolchain/`. Run the commands in Git Bash.

### Web

Requires [Node.js](https://nodejs.org) for the dev server.

```sh
sh web/build.sh
cd web
npx wrangler@4 dev
```

### Native

Requires GCC ([MinGW-w64](https://www.mingw-w64.org)) on `PATH`. This build has a single world of 1M blocks.

```sh
toolchain/gear.exe build src/million.gear
mv src/million.exe .
./million.exe
```

| Key | Action |
| --- | --- |
| <kbd>1</kbd> | Draw visible faces only |
| <kbd>2</kbd> | Draw every block as a full cube |
| <kbd>Esc</kbd> | Quit |

`./million.exe --bench` runs both modes for 10 seconds each at 1920 × 1080 and prints average and 1% low FPS.

## Performance

Chromium at 1280 × 800 on a desktop GPU, with shadows and textures on.

| World | Blocks | Triangles drawn | Draw calls | GPU time | GPU memory | Load time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1M | 1,096,964 | 238,578 | 48 | 2.2 ms | 33 MB | 15 ms |
| 10M | 10,101,185 | 1,359,354 | 145 | 2.9 ms | 40 MB | 121 ms |
| 50M | 50,299,027 | 3,881,782 | 750 | 5.8 ms | 54 MB | 121 ms |
| 100M | 100,668,683 | 2,499,172 | 329 | 3.4 ms | 49 MB | 435 ms |

- Load time is the median with 11 worker threads and the module already compiled.
- 32 MB of the GPU memory is the 4096 × 4096 shadow map.
- Triangles and draw calls depend on the camera angle.

The **Stats** button on the page shows these numbers for your machine. **Max FPS** measures the frame rate without the display's refresh limit.

## Why it is fast

Gear generates the worlds and builds the mesh. JavaScript only starts the workers and uploads the result.

### What Gear provides

- **Compiled code.** Gear compiles ahead of time to a 110 KB WebAssembly module. Whole numbers and floats become WebAssembly locals, which the browser can keep in CPU registers.
- **No garbage collector.** Every list and buffer has one owner and is freed when it leaves scope, so generation has no collector pauses.
- **Reused memory.** Each worker keeps one block volume and one set of face buffers, and refills them for every chunk. Functions change them in place through `edit` parameters.
- **Compact blocks.** A chunk is one `Bytes` buffer with one byte per block. The six neighbors of a block are at fixed distances in it.

Gear checks every index and every integer overflow, also in this build. The times above include those checks.

### What the generator does

- **Skips buried rock.** Each column stores its solid core as two numbers. The mesher only visits blocks near the surface, so load time follows the visible surface more than the block count. The 50M island has 46 times the blocks of the 1M island and takes 15 times as long on one thread.
- **Rejects early.** Shapes are cut to their bounding box in each column before any block is tested. The moon only computes blocks as deep as its craters can reach.
- **Shares noise.** Each corner of the noise grid is computed once per chunk, and the columns between corners interpolate.
- **Emits visible faces only.** Faces between two blocks never leave the module. The rest take 8 bytes each.

These algorithms cut the 100M world from 13.4 s to 2.4 s on one thread, with identical output. Worker threads bring it down to the load time in the table. [docs/speed.md](docs/speed.md) has the measurements.

## Architecture

```mermaid
flowchart LR
    A[worlds.json] --> B[Loader]
    B --> C[Workers]
    C --> D[Gear module<br>WebAssembly]
    D -->|faces, 8 bytes each| E[Renderer<br>WebGL 2]
    E --> F[Shadow map]
    F --> E
```

1. The loader starts the workers. Each one runs its own instance of the Gear module and takes the next chunk when it finishes one.
2. The module generates the blocks of a chunk, removes faces that no one can see, computes ambient occlusion and streams the result through standard output.
3. The renderer uploads every chunk once. A frame only sets uniforms and issues instanced draws.

```
src/          World generation, models and the native app, in Gear
web/public/   Page, renderer and world list
web/          Build script, dev tools and Cloudflare config
docs/         Design notes for each area
toolchain/    Gear compiler
vendor/       Parts of the Gear standard library
```

| Topic | Document |
| --- | --- |
| Web version and data format | [docs/web.md](docs/web.md) |
| Generation speed | [docs/speed.md](docs/speed.md) |
| Skies, shadows and textures | [docs/looks.md](docs/looks.md) |
| Model format | [docs/models.md](docs/models.md) |
| Stats panel | [docs/stats.md](docs/stats.md) |
| Native version | [docs/million.md](docs/million.md) |

## Adding a world

Add an entry to [`web/public/worlds.json`](web/public/worlds.json). The page creates the button for it.

```json
{ "name": "3M", "kind": "island", "side": 420, "height": 64, "depth": 2, "relief": 120 }
```

| Field | Description |
| --- | --- |
| `side` | Columns per side, 64 to 4096 |
| `height` | Highest possible block, 32 to 1023 |
| `depth` | Extra layers of rock below the terrain |
| `relief` | Size of hills and lakes in percent, 50 to 400 |

Worlds of kind `model` load a text file instead:

```
at 0 0 0 0 0 0
around 9
fill pole ice 143 -3 20 2 149 3 23 0.6
```

See [docs/models.md](docs/models.md) for the commands and [`castle.txt`](web/public/castle.txt) for a full example.

## Credits

- Block textures adapted from [Spectral](https://modrinth.com/resourcepack/spectral) by Fulmine, licensed under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Non-commercial use only.
- [Pixelify Sans](assets/PixelifySans-OFL.txt), licensed under the SIL Open Font License.

Not affiliated with Mojang or Microsoft. The repository contains no Minecraft assets.
