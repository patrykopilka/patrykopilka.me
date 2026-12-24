import { copyOverlap, evolve, plant, seedField } from "./life-rules.mjs";
import { firefly, updateAges } from "./life-colors.mjs";
import { capture, drawInfall } from "./liquid-orbit/gravity.mjs";

const STEP = .26;

export function setupOrbitalLife(light) {
  const canvas = document.querySelector("[data-orbital-life]");
  const ctx = canvas?.getContext("2d");
  if (!ctx) return () => {};

  let board, ages, cols, rows, well;
  let variant = 0, generation = 0, nextStep;
  const falling = [];
  const colors = () => light.matches ? firefly.light : firefly.dark;

  // Six backing pixels per cell with a one-pixel gutter.
  function draw() {
    if (!ages) return;
    const palette = colors();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < ages.length; i++) {
      if (!ages[i]) continue;
      ctx.fillStyle = palette[ages[i] - 1];
      ctx.fillRect((i % cols) * 6, Math.floor(i / cols) * 6, 5, 5);
    }
  }

  function fit() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const pitch = Math.max(width < 550 ? 7 : 9, Math.sqrt(width * height / 60000));
    const nextCols = Math.max(5, Math.round(width / pitch));
    const nextRows = Math.max(5, Math.round(height / pitch));
    well = null;
    if (cols === nextCols && rows === nextRows) return;
    const previousAges = ages;
    board = seedField(nextCols, nextRows, board, cols);
    ages = board.slice();
    if (previousAges) copyOverlap(ages, nextCols, previousAges, cols);
    cols = nextCols;
    rows = nextRows;
    canvas.width = cols * 6;
    canvas.height = rows * 6;
    draw();
  }

  function seedAt(col, row, rotation) {
    for (const i of plant(board, cols, rows, col, row, rotation)) ages[i] = 1;
  }

  function step(time) {
    capture(board, ages, cols, well, time, falling);
    const previous = board;
    board = evolve(previous, cols, rows);
    updateAges(ages, previous, board);

    // Feed an occasional real colony at the edge if the well has cleared
    // the surrounding field. It stays on the grid until the next generation.
    if (generation % 3 === 0 && falling.length < 24) {
      const angle = generation / 3 * 2.4 + .35;
      const d = well.reach - well.dx * .55;
      seedAt(Math.floor((well.x + d * Math.cos(angle)) / well.dx),
             Math.floor((well.y + d * Math.sin(angle)) / well.dy), generation / 3);
    }
    generation++;
  }

  document.addEventListener("click", event => {
    if (!board || !event.target.closest("#main, .site-footer--home") ||
        event.target.closest("a, button") ||
        event.defaultPrevented || window.getSelection()?.isCollapsed === false) return;
    const box = canvas.getBoundingClientRect();
    seedAt(Math.floor((event.clientX - box.left) * cols / box.width),
           Math.floor((event.clientY - box.top) * rows / box.height), variant++);
    draw();
  });
  document.body.dataset.lifeReady = "";
  light.addEventListener("change", draw);
  const resize = new ResizeObserver(fit);
  resize.observe(canvas);
  resize.observe(document.getElementById("main"));
  fit();

  // Use Orbital's clock for both the discrete board and continuous infall.
  // Pausing, reduced motion and background tabs all freeze the same frame.
  return (core, width, height, radius, time) => {
    if (!board || !radius) return;
    if (!well || well.width !== width || well.height !== height) {
      const field = canvas.getBoundingClientRect();
      const chamber = core.canvas.parentElement.getBoundingClientRect();
      well = { width, height, dx: field.width / cols, dy: field.height / rows,
        x: chamber.left + width / 2 - field.left, y: chamber.top + height / 2 - field.top };
    }
    well.radius = radius;
    well.reach = Math.min(radius * 2.55, Math.min(width, height) / 2 - well.dx);
    // Pre-roll twelve generations once, including when motion starts paused.
    if (nextStep === undefined) nextStep = time - 11 * STEP;
    if (time >= nextStep) {
      while (nextStep <= time + 1e-6) {
        step(nextStep);
        nextStep += STEP;
      }
      draw();
    }
    drawInfall(core, falling, well, time, colors());
  };
}
