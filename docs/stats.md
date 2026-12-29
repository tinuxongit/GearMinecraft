# Numbers on screen

The page shows FPS, blocks, triangles and max FPS all the time. The button Stats shows the rest, which starts hidden on small screens.

| Number | Where it comes from |
| --- | --- |
| FPS, frame time | Average of the last half second. The refresh rate of the screen is the limit |
| Max FPS | `benchmark.js` draws for 5 seconds without that limit and waits for the GPU after each frame. That waiting costs time, so a higher FPS from right before the test wins |
| 1% low FPS | The slowest 1% of the last 600 frames |
| CPU per frame | Time in our JavaScript on the main thread. Browsers do not tell how busy the whole CPU is |
| GPU per frame | `EXT_disjoint_timer_query_webgl2`. Browsers without it show "Not available" |
| Triangles, draw calls | What the last frame drew, without the shadow map |
| Load time | From the click until the last chunk is on the GPU |
| Load CPU time | Time that all workers spent, added up |
| Page memory | `measureUserAgentSpecificMemory`, again 10 seconds after each answer. The first answer can take 20 seconds. The row is hidden in browsers without it |
| Gear memory | WebAssembly memory of all workers at the end of loading. The browser frees it afterwards |
| GPU memory | Faces, block textures and the shadow map. The canvas is not in it |

- `benchmark.js` draws in bursts of 16 ms, so the page keeps moving. Bursts of 60 ms gave the same number and made the page stutter. Bursts of 8 ms gave less for large worlds.
- The size of the panel can change, so a `ResizeObserver` fits the world again on upright screens.
