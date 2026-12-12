# Portraits

People are shown as **Aurora** tiles: their own light, not a drawn face. Nothing is licensed or
downloaded; `portrait.ts` draws each tile as a small SVG at runtime.

## Why not faces

Drawn faces (the DiceBear Lorelei portraits used before) give everyone a look, and so a gender,
picked by a hash. People were shown as someone they are not. A light and a letter say who you are
without saying what you look like.

## How a tile is made

- The user's id seeds everything, so a person looks the same on every device and load.
- One of ten curated palettes of three hues. Each palette keeps its hues close enough that the
  lights never mix to mud where they overlap.
- Three blurred lights at seeded spots over a dark base of the first hue, a fine grain, a dark
  fall at the bottom and a sheen at the top.
- The first letter of the name (a whole grapheme) is set over it by `Face` in the page's font: at
  40 px and up as a pane of glass lit along its top edge, below that solid white so it stays
  readable.
- The tile is a rounded square with 30% corners; the speaking ring follows them.
