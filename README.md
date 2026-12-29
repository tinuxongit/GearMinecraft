# GearMinecraft

Block worlds of up to 100 million blocks, written in [Gear](https://gear.commonpowered.com). Play with them at [test.commonpowered.com](https://test.commonpowered.com).

Gear builds the worlds, as a WebAssembly module for the browser and as a Windows program that draws with Vulkan. The page draws with WebGL 2.

```sh
sh web/build.sh
toolchain/gear.exe build src/million.gear
```

[ARCHITECTURE.md](ARCHITECTURE.md) explains how everything fits together.

## Credits

- Block textures adapted from [Spectral](https://modrinth.com/resourcepack/spectral) by Fulmine, [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
- [Pixelify Sans](assets/PixelifySans-OFL.txt), SIL Open Font License
