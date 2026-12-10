# Portraits

People are drawn with
[DiceBear](https://www.dicebear.com/) from npm, generated locally at runtime (no network):

- `@dicebear/core` 9.x and `@dicebear/lorelei` 9.x (code: MIT).
- Style: **Lorelei** (`@dicebear/lorelei`), design by Lisa Wischofsky
  (<https://www.figma.com/community/file/1198749693280469639>), licensed
  **CC0 1.0** (<https://creativecommons.org/publicdomain/zero/1.0/>), as stated in the
  package's `LICENSE` ("Design ... License: CC0 1.0"). No attribution is required; it is given
  here anyway.

Why Lorelei: it has real skin tones and hair colours, a calm line, and friendly faces that hold
up at 24 px. Notionists and Open Peeps are also CC0 but are monochrome (Notionists) or too
cartoonish in expression (Open Peeps) next to a product UI.

## Consistency

`portrait.ts` seeds each face with the user's id, so the same person looks the same on every
device. Skin tones and hair colours come from a fixed natural palette, mouths are limited to the
smiling variants, brows to level ones, and glasses, beards, earrings, freckles and hair
accessories are off, so everyone reads as one cast. Each portrait sits on a soft background of
the hue of the user's API colour (`hsl(hue 38% 80%)`), used nowhere else in the UI.
