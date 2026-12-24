# Orbital design archive

These are the ten original interactive planet studies, including the selected **03 Stardust**. The gallery, controls and alternate renderers stay outside the published site.

| Key | Design | Renderer |
| --- | --- | --- |
| 1 | Cell worlds | `mosaic` |
| 2 | Glass tide | `lantern` |
| 3 | Stardust | `swarm` |
| 4 | Grid atlas | `atlas` |
| 5 | Nightfall | `archipelago` |
| 6 | Isobars | `contours` |
| 7 | Cut jade | `prism` |
| 8 | Eclipse | `eclipse` |
| 9 | Orrery | `orrery` |
| 0 | Helix | `helix` |

## Reopen the gallery

Use a Git clone with the Firefly commit `16e98e9` in its history and Node.js 24. From the repository root, run

```sh
bash docs/archive/orbital-designs/restore.sh
```

Open the printed `Orbital.html` path in a browser. Press **G** for the gallery, **←** or **→** to step through designs, **L** to change the color scheme, or **H** to hide the controls. Click open space near the rim to plant Firefly cells. The planet links and center button in this file open the public site.

Each run creates a fresh, ignored folder under `review/`. The script extracts the original homepage from Git, applies [the gravity changes](preview.patch) to that copy, restores [the design sources](orbital/), installs the locked dependencies there, and builds the standalone file. The current checkout and any existing previews stay intact.

For local navigation, run the following command from the folder containing `Orbital.html` and open [Stardust](http://localhost:4330/?design=swarm&theme=dark#orbital).

```sh
python3 -m http.server 4330 --bind 127.0.0.1 --directory dist
```
