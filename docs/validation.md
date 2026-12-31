# Validation

Run the ordered commands in the [README](../README.md#check-a-change). The [CI workflow](../.github/workflows/ci.yml) uses the Node.js version in [apps/web/.node-version](../apps/web/.node-version) and runs on pull requests and pushes to `main`.

## What the checks cover

- `web test`: approved content, selected page designs, orbit controls, focus/reduced-motion behavior, and wave interaction simulations.
- `web run check:orbit`: strict TypeScript checks for the interaction scripts and experience data. This is **not** a full Astro project check.
- `build:web`: Astro compilation, static routes, and processed assets.
- `web run test:build`: generated route list, headings/IDs, internal page links/assets, canonical URLs, selected content, planet artwork, and the bundled wave license.

CI runs simulated gesture tests and the Chrome checks below. A physical phone still helps verify touch input and scrolling.

## Chrome interaction tests

With Google Chrome installed, build the site and run `npm --workspace web run preview`. In a second terminal, run the following from the repository root. Set `TEST_SITE` if the local preview uses a URL other than `http://localhost:4321`.

```sh
npm --workspace web run test:browser
```

CI runs the same command in the `browser-tests` job on every pull request.

The homepage checks cover the two-screen layout, the animated logo, keyboard focus when entering Orbital, independent motion controls, system colors, click and touch input for Game of Life, and navigation without JavaScript. Short wheel steps, slow swipes and Page Down or Page Up should settle on the next screen in either direction. Check that Starfall draws particles both ways, skips the effect with reduced motion, and restores the correct screen after a change in viewport height or a Back and Forward action during the transition.

The Signature checks follow all four moving planets to their destination pages on desktop and emulated mobile. They sample particles during the animation and check cleanup, keyboard activation, Back and Forward, reduced motion, paused orbits and interruptions. Visually check that the particles settle into each heading, including the handwritten name on Résumé.

The Reprise checks follow the home links on all four pages back to their respective planets on desktop and emulated mobile. They check particle rendering, visible and clickable planets after landing, Back from a scrolled résumé, a stale hero fragment, reload, Escape, reduced motion, forced colors, paused orbits, unavailable storage and opening a new tab.

The Wormhole checks click the black hole, sample the green tunnel on the destination and verify that the page becomes usable. They cover a random pick, About, Projects, Résumé, the Journal homepage, taps on an emulated phone, keyboard activation, Escape, Back and Forward, reduced motion, forced colors, a paused orbit and unavailable tab storage.

The About checks cover the full-screen intro, short and sustained scroll gestures, keyboard scrolling and credit links at 200% text size.

The Projects tests send native touch and keyboard input to headless Chrome. They check a rapid tap after a swipe, pinch zoom with the second finger inside and outside the carousel, and vertical scrolling after a sideways nudge.

Keyboard tests cover landscape phones and portrait tablets, including a page with no vertical scroll range. They check focus with normal and reduced motion, rapid Tab followed by Space, pressing Shift while a card is moving, and pressing Enter on an already readable caption. After a pinch, the focused card should fit inside the visual viewport at the same zoom level. When space is limited, the caption or project name should remain visible.

At high zoom, Shift+Tab from a card should reveal the full background motion button and its focus ring. Toggle it with Space and tab forward to confirm that the selected project is still readable.

## Browser checklist

Use `npm --workspace web run preview` after a fresh build, then repeat the relevant checks on the Pages preview:

- Open Home, About, Projects, Résumé and the Journal. Check navigation, Back/Forward, and narrow-screen overflow.
- Tab through links and the motion control; confirm visible focus and usable targets.
- Pause and resume animation. Check the initial reduced-motion setting and background-tab behavior after interaction changes.
- For gesture changes, check a real touch device: swipe response, scrolling, pinch zoom, link taps, and cancellation.
- Confirm `/licenses/wodniack-waves.txt` is available and `/explore/` does not show a review interface.

Report the commit, commands, and browser/device coverage actually tested. Keep release-specific results in the PR rather than treating old counts or screenshots as evidence for later changes.

## Common failures

- **`test:build` cannot find `dist/` or sees old content:** run `npm run build:web` first.
- **Canonical URL assertion fails:** check the `site` value in `apps/web/astro.config.mjs` and the expected domain in `test/build.test.mjs`. The current config does not load `PUBLIC_SITE_URL` overrides from shell or `.env`.

## Dependency upgrades

Run `npm audit` after a clean install to check the web workspace and its build tools. The root `package.json` overrides the selector dependencies of SVGO 4.1.0 because its version ranges exclude the patched releases. Recheck those ranges when upgrading Astro or SVGO and remove the overrides when upstream includes the fixes.

### Cross-site transitions

Neptune and one of the black hole's four choices lead to [the Journal](https://journal.patrykopilka.me/). Each site loads the other's hidden `/handoff/` page. It accepts only the paired origin and parent window, and stores a single animation in that tab. A missing frame, blocked storage or a 150 ms timeout leaves the link usable. Back stays native. The Portfolio link flies back to Neptune.

On a Pages preview, follow the menu, Neptune and Projects card to the public Journal. Expect ordinary links because the preview hostname is outside the trusted pair. Check that `/blog`, `/blog/endianness/#byte-lab`, a topic and a withdrawn article redirect permanently, with the article fragment intact. Astro preview alone does not apply Pages redirects.

The Chrome animation tests use a small stand-in for the Journal, built from this site's transition scripts, as a second origin. To exercise the proposed portfolio with the public Journal, set `TEST_SITE` to the Pages preview URL. Playwright serves the preview at the portfolio origin inside the test browser. Neither site's settings change.

To test on loopback, run from the repository root. Use the same two origins for both builds. Never publish a loopback build.

```sh
TRANSITION_PREVIEW=1 npm run build:web
node apps/web/test/transition-server.mjs
# In another terminal
node --test apps/web/test/transition.browser.cjs
npx --no-install playwright-core install firefox
BROWSER=firefox node --test apps/web/test/transition.browser.cjs
```

The server binds only to 127.0.0.1. By default it serves the stand-in on port 4174 with its Portfolio link pointing back to port 4173. To use a real Journal build instead, pass its dist directory as the server's first argument. The PR workflow also checks both trips and the black hole with Apple's SafariDriver.

For a hosted review, build both sites with `TRANSITION_PREVIEW=1` and set `TRANSITION_PORTFOLIO` and `TRANSITION_JOURNAL` to the exact HTTPS origins without a trailing slash. Use sibling addresses on the same site to avoid third-party storage restrictions. Keep review addresses out of source control.
