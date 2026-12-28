# Skies, shadows and textures

Shadows and textures have a button on the page.

## Skies

- `SKIES` in `worlds.js` has the color, stars, snowflakes and light of `day`, `space` and `snow`.
- Snowflakes are points that the shader moves, so a frame sends no data for them. `FLAKES` in `renderer.js` is their number.
- `glow` in `palette.gear` picks the blocks that ignore shadow and shade, such as lit windows. It travels in the alpha of the palette.

## Shadows

- World and sun never move, so each chunk is drawn into the shadow map once, when it arrives. A normal frame only reads the map.
- Only sides that face the sun are drawn into it. Sides that look away from the sun skip the lookup.
- Computers use a 4096 map and 9 samples, touch devices a 2048 map and 4 samples. Both are at the top of `renderer.js`.
- With shadows off, a shader without the lookup is used, and new chunks wait until shadows are on again.
- The lookup is moved along the side of the block by the reach of the samples. Without that, blocks shade themselves.
- Sun direction and colors are in `worlds.js`, one set for each sky.
- Cost in the 50M world on a desktop GPU at 1280 x 900: 131 FPS with shadows, 142 without.

## Textures

```sh
python web/block_textures.py pack.zip Spectral
```

- It reads a Minecraft resource pack and writes `textures.png` and `textures.json`. It needs Pillow.
- `web/blocks.json` names the tiles of the ground, trees and moon. Every other color in `palette.gear` gets the block with the closest average color among `materials`. Two colors never share a block.
- The second argument picks the credits from `blocks.json`. The page must show them.
- The published textures are adapted from [Spectral](https://modrinth.com/resourcepack/spectral) by Fulmine under [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/): tinted, gaps filled and joined into one picture. `textures.png` keeps that license, so it cannot be used commercially.

## Minecraft textures

```sh
python web/local.py
```

It shows the page on this computer with the textures of the newest installed Minecraft. They belong to Mojang, so they stay in `web/local/`, which is never committed or deployed.
