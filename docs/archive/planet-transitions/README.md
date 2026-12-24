# Stardust to page

The [Arrivals gallery](arrivals/) preserves all ten planet transitions, including **01 Signature**. Each effect works on all four routes. Earth opens About, Jupiter opens Projects, Neptune opens Writing and Saturn opens the résumé. The gallery, controls, thumbnails and alternative animations stay outside the published site.

| Key | Transition | Renderer |
| --- | --- | --- |
| 1 | Signature | [`signature`](arrivals/kinetic.mjs) |
| 2 | Atmosphere | [`atmosphere`](arrivals/cinema.mjs) |
| 3 | Slingshot | [`slingshot`](arrivals/kinetic.mjs) |
| 4 | Genesis | [`genesis`](arrivals/engineering.mjs) |
| 5 | Atlas | [`atlas`](arrivals/engineering.mjs) |
| 6 | Gravity | [`gravity`](arrivals/cinema.mjs) |
| 7 | Folio | [`folio`](arrivals/kinetic.mjs) |
| 8 | Ripple | [`ripple`](arrivals/optics.mjs) |
| 9 | Signal | [`signal`](arrivals/kinetic.mjs) |
| 0 | Sundial | [`sundial`](arrivals/optics.mjs) |

## Reopen the gallery

Use Node.js 24, npm 11 and a Git clone containing commit `5fd40c1`. Run this command from the repository root.

```sh
bash docs/archive/planet-transitions/restore.sh
```

The script extracts the original Starfall homepage and four destinations into a fresh, ignored folder under `review/`. It installs the pinned dependencies and builds an offline file and a local preview. Writing uses the public Journal with the Hello World article. The gallery needs no private manuscripts or credentials.

Open the printed `Arrivals.html` path in a browser. Press **G** for the gallery. Choose a destination and design, then select **Orbit** to return and click another planet. Drag the timeline to pause and use the number keys or **←** and **→** to compare designs at the same point. **R** replays the effect, **L** changes the homepage color scheme and **H** shows or hides the toolbar. With reduced motion enabled, use Play or the timeline. Links beyond the preview can open the live site.

For the local preview, run `node serve.mjs` in the folder containing `Arrivals.html` and open [the gallery](http://localhost:4360/?gallery=1). After editing an effect in that folder, run `node build.mjs --quick` to rebuild both previews from the saved pages.
