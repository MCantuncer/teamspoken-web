# Portraits in Direction A

The people in the mock (Maya, Leo, Sam, Alex, Priya, Jonas, Kai) are drawn with
[DiceBear](https://www.dicebear.com/) from npm, generated locally at runtime (no network):

- `@dicebear/core` 9.x and `@dicebear/collection` 9.x (code: MIT).
- Style: **Lorelei** (`@dicebear/lorelei`), design by Lisa Wischofsky
  (<https://www.figma.com/community/file/1198749693280469639>), licensed
  **CC0 1.0** (<https://creativecommons.org/publicdomain/zero/1.0/>), as stated in the
  package's `LICENSE` ("Design ... License: CC0 1.0"). No attribution is required; it is given
  here anyway.

Why Lorelei: it has real skin tones and hair colours, a calm line, and friendly faces that hold
up at 24 px. Notionists and Open Peeps are also CC0 but are monochrome (Notionists) or too
cartoonish in expression (Open Peeps) next to a product UI.

## Consistency

`avatars.ts` fixes, per person: a seed, a skin colour, a hair colour and a hue. Mouths are
limited to the smiling variants, brows to level ones, and glasses, beards, earrings, freckles
and hair accessories are off, so the set reads as one cast. Each portrait sits on a soft
background of its own hue (`hsl(hue 38% 80%)`), used nowhere else in the UI.

| Person | Seed   | Skin     | Hair     | Hue |
| ------ | ------ | -------- | -------- | --- |
| Maya   | Maya9  | `f2c9a5` | `3b2219` | 350 |
| Leo    | Leo1   | `c98e65` | `1f1612` | 215 |
| Sam    | Sam7   | `8d5a3c` | `111111` | 140 |
| Alex   | Alex0  | `f6d6c0` | `8a5a35` | 38  |
| Priya  | Priya1 | `b97a56` | `1a1210` | 275 |
| Jonas  | Jonas2 | `f4d8c4` | `c99a5b` | 185 |
| Kai    | Kai3   | `e2b48f` | `2a2a2a` | 20  |
