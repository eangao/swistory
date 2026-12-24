# Fonts

The two fonts of the look, kept as files so a build fetches nothing: `next/font/google` downloads from Google on every build, and that failed in `ci`.

| File | Font | Weights |
|---|---|---|
| `baloo-2-latin-wght-normal.woff2` | Baloo 2, headings | 400 to 800, one variable file |
| `nunito-latin-wght-normal.woff2` | Nunito, body | 200 to 1000, one variable file |

Both are the Latin subset, upright only, from the Fontsource packages `@fontsource-variable/baloo-2` and `@fontsource-variable/nunito`, version 5.3.1. Both are under the SIL Open Font License 1.1; the licence texts sit beside them and must stay with the files.

Each app loads them in its root layout with `next/font/local`, as the `--font-baloo` and `--font-nunito` variables the theme reads. A language that needs letters outside Latin needs its subset added here first.
