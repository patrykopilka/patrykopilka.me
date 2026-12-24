# Trefoil to Stardust

The [gallery sources](transitions/) preserve all ten scroll transitions, including **01 Starfall**, the homepage selection. The gallery controls, thumbnails and other nine effects stay outside the published site.

| Key | Transition | Renderer |
| --- | --- | --- |
| 1 | Starfall | [`nova`](transitions/scatter.mjs) |
| 2 | Through the glass | [`portal`](transitions/passages.mjs) |
| 3 | Unwind | [`unwind`](transitions/weave.mjs) |
| 4 | Firefly | [`lattice`](transitions/scatter.mjs) |
| 5 | Grand tour | [`orbits`](transitions/passages.mjs) |
| 6 | Prism | [`prism`](transitions/optical.mjs) |
| 7 | Undertow | [`tide`](transitions/weave.mjs) |
| 8 | Lightspeed | [`warp`](transitions/optical.mjs) |
| 9 | Totality | [`eclipse`](transitions/passages.mjs) |
| 0 | Northern lights | [`aurora`](transitions/passages.mjs) |

## Reopen the gallery

Use Node.js 24, npm 11 and a Git clone containing commit `766c203`. Run this command from the repository root.

```sh
bash docs/archive/home-transitions/restore.sh
```

The script creates a fresh, ignored folder under `review/`, extracts the original homepage from Git, installs its locked dependencies and builds both previews there. It leaves existing previews and the current homepage intact.

Open the printed `Passages.html` path in a browser. This file works offline. Links to other pages open the public site. Press **G** for the gallery. Scroll or swipe in either direction, or use the on-page arrows. Drag the slider to pause midway, then use **←** and **→** or the number keys to compare designs at that point. Press **L** to change the color scheme, **H** to hide or show the controls and **R** to replay. With reduced motion enabled, use Play or the slider to preview an effect.

For local navigation, run this command in the folder containing `Passages.html` and open the [gallery](http://localhost:4340/?gallery=1).

```sh
python3 -m http.server 4340 --bind 127.0.0.1 --directory dist
```
