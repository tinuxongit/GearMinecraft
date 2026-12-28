# Loading speed

These rules work for every island and model.

## In Gear

- Each column of `volume.gear` has a core: a range of buried rock that is stored as two numbers. Loops over cells must skip it.
- `show_core` writes only the edges of the core that a neighbor can see. Call it before reading cells directly.
- `open_core` shrinks the core before a shape changes something inside it.
- Every column has one empty cell above and below, so the six neighbors are at fixed distances and need no bounds checks of our own.
- `noise.add_smooth` and `noise.look_up` compute each noise corner once per area.
- `sculpt.gear` cuts each column of blocks with the box of the shape and tests only what is left.
- `moon.gear` works out how deep the craters of a column can be, and computes only the blocks near the surface. Colors are chosen last, only for blocks that touch air.

## In the page

- A worker takes the next chunk when it is done with one, through a counter in shared memory. That needs the two `Cross-Origin` headers in `_headers`. Without them each worker takes every n-th chunk.
- `index.html` preloads every file, so nothing waits for another download. A new module needs its own `modulepreload` line.

## Times

One thread in Node, on a busy desktop computer:

| World | Before | After |
| --- | --- | --- |
| 1M | 417 ms | 117 ms |
| 10M | 1380 ms | 278 ms |
| 50M | 3953 ms | 980 ms |
| 100M | 13379 ms | 2392 ms |

The output of these four worlds was the same byte for byte before and after. The 10M row is the island that the snow castle replaced. The castle takes about 1.1 s on one thread.
