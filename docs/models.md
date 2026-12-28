# Models

A model is a text file of shapes on a round moon or a floating snowy island. `model.gear` reads it from standard input and stops with "model line N is wrong" on a mistake.

| File | Job |
| --- | --- |
| `src/model.gear` | Reads the file and builds one chunk of it |
| `src/shape.gear` | Which points are inside each shape |
| `src/sculpt.gear` | Writes a shape into the blocks |
| `src/moon.gear` | The moon and its craters |
| `src/hill.gear` | The floating island with icicles below |
| `src/finish.gear` | Snow on top of shapes and patches of a second color |
| `src/palette.gear` | Color names |

## Lines

The first lines of `web/public/castle.txt` and `astronaut.txt` list the arguments of each command.

| Command | Effect |
| --- | --- |
| `size`, `moon`, `crater`, `hill` | The world and its ground |
| `at` | Next shapes stand here, measured from the top of the moon or island |
| `stand` | Next shapes stand on the moon in this direction |
| `mirror`, `around`, `row` | Repeat next shapes on the other side, in a circle or in a line. They stack |
| `single` | Stops repeating |
| `fill` | Adds blocks |
| `paint` | Colors blocks that already exist |
| `carve` | Removes blocks, with the color `air` |
| `cover` | Snow on everything made so far. Lamps stay free, steep parts get it in patches |
| `mottle` | Turns patches of one color into another, only on blocks that touch air |

- Shapes are `ball`, `box`, `tube`, `cone`, `pole`, `ring`, `cloth` and `glyph`.
- Moon and hill are optional. The radius of a moon goes from 40 to 900.
- Later lines win over earlier ones.
- A `glyph` has at most 60 cells and rows of equal width.
- A color is shown as a real block when textures are on. A new color in `palette.gear` gets one after running `block_textures.py`, see [looks.md](looks.md).
- After adding something wide, add a ring to `outline` in `worlds.json`, or phones cut it off.
