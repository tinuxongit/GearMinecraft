# Million-block test

A world of 256 x 256 columns with 1,096,964 solid blocks. The camera circles it and keeps all of it in view, without fog and without vsync.

| Key | Effect |
| --- | --- |
| `1` | Draws only the faces that touch air |
| `2` | Draws every block as a full cube, also the buried ones |
| Escape | Closes |

`--bench` measures each mode for 10 seconds after a 2 second warm-up at 1920 x 1080. It prints the average and 1% low FPS, checks in every frame that the world is in view, and writes `surface.bmp` and `every_cube.bmp`.

| File | Job |
| --- | --- |
| `million.gear` | Window, loop and measuring |
| `volume.gear` | Blocks of a whole world or one part of it |
| `island.gear` | Terrain, lakes and trees |
| `noise.gear` | Smooth random heights |
| `palette.gear` | Block numbers and colors |
| `faces.gear` | Corners and winding of a cube |
| `occlusion.gear` | How dark each corner of a face is |
| `terrain_mesh.gear` | Visible faces per 32 x 32 chunk, on all cores |
| `scene.gear` | GPU buffers and draws of both modes |
| `orbit.gear` | Camera and the check that all is in view |
| `stats.gear` | FPS numbers |
| `overlay.gear` | Text on screen |
| `bitmap.gear` | BMP files |

See [web.md](web.md) for the browser version.
