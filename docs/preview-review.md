# Selected portfolio designs

The selected designs are **Caustic** above **Orbital** for the homepage, **Horizon** for About, **Signal** for Projects, **Longhand** for the résumé, **Gazette** for the Journal and **Broadsheet** for articles.

- `/` opens with the full-screen glass trefoil. The hero motion control pauses the animated navigation logo and the [interactive waves](matrix-waves.md). Scroll down or use the down arrow to reach `/#orbital`. Scroll up or use the arrow at the top of Orbital to return to the hero. The four planets, black hole and footer share the second screen, where the page ends.
- Each planet links directly to its destination. Hovering or focusing a planet highlights its rim. Orbital uses Halo with a cloud of orbiting particles. [Orbit credits](../apps/web/public/licenses/solar-orbits.txt) include both CodePens and their license. The background follows the system color scheme. **Pause motion** freezes the field, Halo and the planets together.
- Click or tap open space to plant cells in Conway’s Game of Life. The [Firefly palette](../apps/web/src/scripts/life-colors.mjs) changes from lime to teal as cells age. Dead cells leave a trace for one generation. The [nine archived palettes](archive/orbital-life-palettes.json) preserve both light and dark colors in the same order (birth, second, third, fourth or later, trace).
- `/about/` opens directly on a full-screen Earth horizon with links to Projects, the Journal and email. Small scroll gestures keep the introduction in place. A longer scroll, swipe or Page Down reveals the credits and footer. The CSS background remains visible without JavaScript.
- `/projects/` pairs a swipeable carousel of wireframe illustrations with the selected project’s details and a pausable Matrix background. The details move below the cards on narrow screens. Without JavaScript, all three projects appear in reading order.
- `/resume/` uses a ruled notebook layout with a blue monogram. The approved IBM sentence and start date (May 18, 2026) come from the shared experience data. The print layout omits the rules and site navigation.
- `/blog/` leads with the newest article and a computer engraving. Earlier notes appear alongside it on wide screens and below it on phones. All topics expands without JavaScript. Topic pages keep the Ledger layout.
- Journal articles use a centered headline, a ruled byline and a contents column on the right. On phones, the contents move above the article. The Topics and Memory study controls work without JavaScript.

The production build excludes the design review hub and alternate page routes. The private review stays local. RSS, an editing interface and content-collection migration remain optional later work.
