# Loading speed

These rules work for every island and model.

## In Gear

- Each column of `volume.gear` has a core: a range of buried rock that is stored as two numbers. Loops over cells must skip it.
- `show_core` writes only the edges of the core that a neighbor can see. Call it before reading cells directly.
- `open_core` shrinks the core before a shape changes something inside it.
- Every column has one empty cell above and below, so the six neighbors are at fixed distances and need no bounds checks of our own.
- `noise.add_smooth` and `Table.look_up` compute each noise corner once per area.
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

These times are from modules that Zig compiled. Gear now writes the module itself, with the same output byte for byte. One thread in Node on 2026-12-29, best of 7:

| World | Gear of 2026-12-28 | Gear of 2026-12-29 | The same with Zig (`--fast`) |
| --- | --- | --- | --- |
| 1M | 24 ms | 24 ms | 21 ms |
| 10M | 387 ms | 381 ms | 299 ms |
| 50M | 365 ms | 365 ms | 336 ms |
| 100M | 2732 ms | 2070 ms | 1198 ms |

- `ground_at` in `moon.gear` takes 38% of the 100M world, because it tests every near crater for each block of the crust.
- `stamp_column` in `sculpt.gear` writes its point field by field. The same line with vector operators made models 3 to 5% slower.
- `Int16` for the lists of `volume.gear` changed nothing. The blocks are `Bytes` already.

## Memory

Every worker has its own module, and each module reserves its whole stack. `web/build.sh` sets the stack to 1 MB with `--stack`, because the default of Gear is 16 MB. All worlds also ran with 64 KB. A full stack stops the module with "memory access out of bounds".

Gear memory in Chromium with 11 workers on 2026-12-29. Load times did not change:

| World | Stack of 16 MB | Stack of 1 MB |
| --- | --- | --- |
| 1M | 184.5 MB | 19.3 MB |
| 10M | 219.2 MB | 54.4 MB |
| 50M | 189.3 MB | 24 MB |
| 100M | 238.4 MB | 72.6 MB |
