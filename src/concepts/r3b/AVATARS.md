# Avatars in concept B

Faces come from [DiceBear](https://www.dicebear.com/) (`@dicebear/core` and `@dicebear/collection`, MIT),
rendered locally at runtime. No network, no photos.

- Style: **Lorelei** by Lisa Wischofsky
  (source: https://www.figma.com/community/file/1198749693280469639).
- Licence of the artwork: **CC0 1.0** (public domain dedication),
  https://creativecommons.org/publicdomain/zero/1.0/. Confirmed from the style's own metadata
  (`meta.license` in `@dicebear/lorelei/lib/index.js`, v9.4.3).
- Why Lorelei: it takes a skin colour and a hair colour, so the cast can be varied and warm in one
  consistent line style.

Every option is pinned per person in `avatars.ts` (hair, hair colour, skin, eyes, mouth, glasses,
beard), so a face never changes between renders. Each person's soft hue is their avatar's
background and is used nowhere else in the UI:

| Person | Background |
| ------ | ---------- |
| Maya   | `#c9a3b2`  |
| Leo    | `#a3b4cf`  |
| Sam    | `#adc2aa`  |
| Alex   | `#cfbd9f`  |
| Priya  | `#b6aacf`  |
| Jonas  | `#a7bfc8`  |
| Kai    | `#c4bd9c`  |
| Nora   | `#d4b09d`  |
