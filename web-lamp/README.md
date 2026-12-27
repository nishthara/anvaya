# The lamp design

Grey's pages in the light of a lamp. [DESIGN.md](DESIGN.md) is its language: read that first.

```sh
npm run dev:api            # one terminal
npm run dev -w web-lamp    # another: http://localhost:5173
```

- Every page, every word and every `data-step` is that of `web-grey`, and what they do comes from `web/src/flows`. A new page in grey is there in the lamp too.
- `src/main.tsx` starts grey's app, with grey's styles first and those of `src/look/` on top.
- A file in `src/parts/` or `src/screens/` that stands at the same place as one of grey's is taken instead of it, for grey's pages too. `vite.config.ts` does that. `src/instead.ts` lists these files, and the types there make sure that each offers all that grey's does.
- `src/look/tokens.css` has every colour, letter and corner, under grey's names. `kit.css` has the shapes, `night.css` the sky, the light, the first page and the round faces, `home.css` home and its hills.
- `src/puppets/` has everybody who can appear, all drawn here. `who.ts` decides who looks like whom: by what whoever looks calls them, and else by who it is, never by a name.
- `src/quiet.ts` lists the pages without figures and big letters.
- `src/look/fonts/anvaya-capitals.woff2` is Anton with a capital in the place of each small letter, so that the page itself keeps the words as they are written. OFL.txt has the licence of all the typefaces.
