# Through the black hole

The [Singularity gallery](singularity/) preserves ten ways to travel from the black hole to a surprise page. **02 Wormhole** won the comparison. The gallery keeps its original blue and violet tunnel. The production version uses greens from the homepage.

| Key | Transition | Renderer |
| --- | --- | --- |
| 1 | Accretion | [accretion](singularity/gravity.mjs) |
| 2 | Wormhole | [wormhole](singularity/light.mjs) |
| 3 | Lensing | [lensing](singularity/lens.mjs) |
| 4 | Genesis | [genesis](singularity/lens.mjs) |
| 5 | Quasar | [quasar](singularity/light.mjs) |
| 6 | Orrery | [orrery](singularity/graphic.mjs) |
| 7 | Tesseract | [tesseract](singularity/graphic.mjs) |
| 8 | Inkwell | [inkwell](singularity/graphic.mjs) |
| 9 | Roulette | [roulette](singularity/gravity.mjs) |
| 0 | Horizon | [horizon](singularity/light.mjs) |

## Reopen the gallery

Use Node.js 24, npm 11 and a Git clone containing commit `751077b`. From the repository root, run

```sh
bash docs/archive/black-hole-transitions/restore.sh
```

The script extracts the site from before Wormhole into a fresh, ignored directory under `review/`, installs the pinned dependencies and builds an offline gallery and local preview. This archive stays outside the production build.

The public build has eight destinations, including the Journal, Hello World and its topics. Roulette generates title cards from those routes. The local offline backup preserves all 20 destinations and the original Roulette captures. No private manuscripts or credentials are needed.

Open the printed `Singularity.html` path in a browser. Pick a card, try **Play all 10** or close the gallery to click the black hole. Leave **Destination** on **Random page** for a surprise, or select one page to compare the transitions. Links beyond the gallery can open the public site.

Drag the timeline to pause. Use the number keys or **←** and **→** to switch designs at that point. Press **G** for the gallery, **R** to replay, **Esc** to return to orbit, **L** for the homepage color scheme and **H** for the controls. With reduced motion, use the playback controls to preview the animation.

For browser Back and Forward, run `node serve.mjs` in the folder containing `Singularity.html` and open [the local gallery](http://localhost:4386/?gallery=1). After editing the source there, use `node build.mjs --quick` to refresh both previews.
