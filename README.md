# GearMinecraft

Worlds of up to 100 million blocks that you can look at in your browser, all at once and without fog. They are written in [Gear](https://gear.commonpowered.com), a new programming language.

**Try it: [test.commonpowered.com](https://test.commonpowered.com)**

![An astronaut waving on a cratered moon, made of 100 million blocks](docs/images/astronaut.jpg)

| 10 million blocks | 50 million blocks |
| --- | --- |
| ![A snowy castle with a gorilla on its tower](docs/images/castle.jpg) | ![An island with lakes, forests and mountains](docs/images/island.jpg) |

It is a demo to see how fast Gear is. You can turn the worlds around and zoom in, but there is no player and you cannot place or break blocks.

## What you can do on the page

| Control | What it does |
| --- | --- |
| Drag | Turns the world |
| Mouse wheel, or two fingers | Zooms |
| 1M to 100M | Picks a world by its number of blocks |
| Shadows, Textures | Turns them on or off |
| Stats | Shows the time per frame, memory, loading times and your graphics card |
| Max FPS | Draws as fast as it can for 5 seconds, to see how many frames your graphics card can manage |

You need a browser with WebGL 2, which every current browser has.

## How it works

1. **Gear makes the world.** The page runs Gear as WebAssembly on several processor cores. Each one takes a piece of 64 x 64 columns, decides where every block goes and hands it back.
2. **Hidden blocks are skipped.** Rock deep inside a mountain cannot be seen, so it is counted and never sent to the graphics card. Only block sides that touch air are drawn. That turns 100 million blocks into a few million triangles.
3. **The graphics card draws it.** JavaScript sends the sides to WebGL 2 once, 8 bytes each. After that a frame needs only a few hundred commands.

The islands come from random numbers that always give the same result. The castle and the astronaut are text files with one shape per line, such as `fill ball` or `carve tube`. See [castle.txt](web/public/castle.txt).

## Run it yourself

The Gear compiler for Windows is in `toolchain/`, so there is nothing to install for building the page. Run these commands in Git Bash.

### In the browser

```sh
sh web/build.sh
cd web
npx wrangler@4 dev
```

Then open the address that it prints. `npx` comes with [Node.js](https://nodejs.org).

### As a Windows program

This is a smaller version with one world of a million blocks, drawn by Gear itself through Vulkan. Building it needs [GCC](https://www.mingw-w64.org) on your PATH.

```sh
toolchain/gear.exe build src/million.gear
mv src/million.exe .
./million.exe
```

`1` draws only the sides you can see, `2` draws every block as a full cube, and Escape closes it. `./million.exe --bench` measures both ways.

## Make your own world

Add an entry to [worlds.json](web/public/worlds.json) and it gets a button on the page:

```json
{ "name": "3M", "kind": "island", "side": 420, "height": 64, "depth": 2, "relief": 120 }
```

`side` is the width in blocks, `height` the highest possible block, `depth` adds rock below and `relief` is the size of hills and lakes in percent. [web.md](docs/web.md) has every field, and [models.md](docs/models.md) shows how to build your own model from shapes.

## Where things are

| Folder | Content |
| --- | --- |
| `src/` | Everything written in Gear: terrain, models, and the Windows program |
| `web/public/` | The page: drawing, camera, buttons and the list of worlds |
| `docs/` | How each part works and why |
| `toolchain/`, `vendor/` | The Gear compiler and the parts of its library that are used here |

Start with [ARCHITECTURE.md](ARCHITECTURE.md) if you want to change the code.

## Credits

- The block textures are adapted from [Spectral](https://modrinth.com/resourcepack/spectral) by Fulmine under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). They cannot be used commercially.
- The font is [Pixelify Sans](assets/PixelifySans-OFL.txt), under the SIL Open Font License.

This project has nothing to do with Mojang or Microsoft and contains nothing from Minecraft.
