# Architecture

## Run

```sh
toolchain/gear.exe build src/million.gear && mv src/million.exe .
./million.exe
./million.exe --bench
```

GCC must be on PATH. `million.exe` reads `assets/` from its own folder, so it stays in the project root.

| Area | Read |
| --- | --- |
| Million-block test | [docs/million.md](docs/million.md) |
| Browser version | [docs/web.md](docs/web.md) |
| Models: the snow castle and the astronaut | [docs/models.md](docs/models.md) |
| Why worlds load fast | [docs/speed.md](docs/speed.md) |
| Numbers on screen in the browser | [docs/stats.md](docs/stats.md) |
| Skies, shadows and block textures in the browser | [docs/looks.md](docs/looks.md) |

## Rules

- Run `gear fmt --check` and `gear check` before a commit.
- `volume.gear`, `island.gear` and `model.gear` know nothing about the GPU. `scene.gear` owns every GPU buffer of the world.
- `vendor/gear_std/` is copied from Gear and never edited here.
