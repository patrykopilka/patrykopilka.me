# Matrix-green homepage waves

The moving rays are replaced by an adaptation of Antoine Wodniack's **Wavy Lines / SVG version / Multiple paths**:
https://codepen.io/wodniack/pen/abeMZXQ

The Caustic intro uses the original SVG strings, Perlin-driven wave displacement and cursor spring response. The glass trefoil refracts the field. The down arrow leads directly to Orbital, where Conway’s Game of Life runs behind the planets.

## License

CodePen declares public Pens MIT licensed: https://blog.codepen.io/documentation/licensing/
The Pen was publicly readable and marked public on November 7, 2026. Its author is Antoine Wodniack. The readable source did not expose a reliable creation year, so the copyright notice keeps the author without inventing a year. The full MIT notice and source URL ship in `apps/web/public/licenses/wodniack-waves.txt` and the adaptation is attributed in the source. The Pen's external Noise dependency is not copied or loaded: a small independent seeded gradient-noise implementation is included locally.

## Behavior and accessibility

- Bright green and forest-green strings on nearly black, with lower contrast behind text.
- Server-rendered SVG provides the static background if JavaScript is unavailable.
- The hero motion control pauses the waves, the lighting on the glass trefoil and the animated logo in the navigation. Orbital has its own footer control for the planets, black hole and Game of Life.
- The OS reduced-motion preference starts paused; explicit Resume can opt in.
- Hidden tabs and offscreen backgrounds stop their animation loops.
- The wave effect is capped at 30fps, 151 paths, and 41 points per path; mobile has fewer strings.
- Mouse, pen, and single-finger gestures bend the waves. Touch uses passive touch listeners so the response can continue after a browser cancels pointer events for native scrolling. Coordinates use fresh element bounds while scrolling.
- Touch bending is tuned separately from mouse/pen: a 225px influence radius (previously 175px), 0.0018 force coefficient (previously 0.00065), faster finger tracking, and a 140px per-axis displacement cap. The response profile stays in effect after release so it eases back rather than snapping to the smaller mouse limit.
- Lifting/cancelling a touch releases the effect; multi-finger gestures are left to native pinch zoom. No event is cancelled, no pointer is captured, and touch-action stays auto, preserving scrolling and link taps.
- The decorative SVG is hidden from assistive technology and cannot intercept links or focus.
- Resize rebuilds paths without accumulation, and Astro swap cleanup disconnects listeners/observers.
