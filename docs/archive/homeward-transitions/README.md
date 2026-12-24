# Page to Stardust

The [Homeward gallery](returns/) preserves all ten return transitions, including **01 Reprise**. Each one works from all four pages. About returns to Earth, Projects to Jupiter, Writing to Neptune and the résumé to Saturn. The gallery, its 40 thumbnails and the nine other effects stay outside the published site.

| Key | Transition | Renderer |
| --- | --- | --- |
| 1 | Reprise | [`reprise`](returns/core.mjs) |
| 2 | Daybreak | [`daybreak`](returns/film.mjs) |
| 3 | Paper Plane | [`airplane`](returns/paper.mjs) |
| 4 | Glider | [`glider`](returns/machines.mjs) |
| 5 | Helix | [`helix`](returns/film.mjs) |
| 6 | Periapsis | [`periapsis`](returns/core.mjs) |
| 7 | Relay | [`relay`](returns/machines.mjs) |
| 8 | Prism | [`prism`](returns/paper.mjs) |
| 9 | Sidereal | [`sidereal`](returns/machines.mjs) |
| 0 | Aperture | [`aperture`](returns/film.mjs) |

## Reopen the gallery

Use Node.js 24, npm 11 and a Git clone containing commit `3b5996c`. Run this command from the repository root.

```sh
bash docs/archive/homeward-transitions/restore.sh
```

The script extracts the original Signature site into a fresh, ignored folder under `review/`, installs the pinned dependencies and builds both an offline file and a local preview. Writing uses the public Journal with the Hello World article. The gallery needs no private manuscripts or credentials.

Open the printed `Homeward.html` path in a browser. Choose a page, then a transition or **Play all 10**. Drag the timeline to pause and use the number keys or **←** and **→** to compare designs at the same point. After landing, choose a planet to open its page with Signature. Use **Go home** or the page’s home link to watch the selected return. Links beyond the gallery can open the live site.

Press **G** for the gallery, **R** to replay, **Esc** for the starting page, **L** to change the homepage color scheme and **H** to toggle the controls. With reduced motion enabled, use the playback controls or timeline.

To try the browser’s Back button after opening a planet, run `node serve.mjs` in the folder containing `Homeward.html` and open [the local gallery](http://localhost:4385/?gallery=1). After editing an effect there, run `node build.mjs --quick` to rebuild both previews from the saved pages.
