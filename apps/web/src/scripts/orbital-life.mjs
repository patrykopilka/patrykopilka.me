import { copyOverlap, evolve, plant, seedField } from "./life-rules.mjs";
import { firefly, updateAges } from "./life-colors.mjs";

export function setupOrbitalLife() {
  const canvas = document.querySelector("[data-orbital-life]");
  const ctx = canvas?.getContext("2d");
  if (!ctx) return () => {};

  const light = matchMedia("(prefers-color-scheme: light)");
  let board, ages, cols, rows;
  let paused = true, visible = false, timer = 0, variant = 0;

  // The backing store uses six pixels per cell, even on high-DPI screens.
  // CSS scales the board to the viewport with a one-pixel gutter per square.
  function draw() {
    if (!ages) return;
    const colors = light.matches ? firefly.light : firefly.dark;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < ages.length; i++) {
      if (!ages[i]) continue;
      ctx.fillStyle = colors[ages[i] - 1];
      ctx.fillRect((i % cols) * 6, Math.floor(i / cols) * 6, 5, 5);
    }
  }

  function advance() {
    const previous = board;
    board = evolve(previous, cols, rows);
    updateAges(ages, previous, board);
  }

  function fit() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const pitch = Math.max(width < 550 ? 7 : 9, Math.sqrt(width * height / 60000));
    const nextCols = Math.max(5, Math.round(width / pitch));
    const nextRows = Math.max(5, Math.round(height / pitch));
    if (cols === nextCols && rows === nextRows) return;
    const previousAges = ages;
    board = seedField(nextCols, nextRows, board, cols);
    ages = board.slice();
    if (previousAges) copyOverlap(ages, nextCols, previousAges, cols);
    cols = nextCols;
    rows = nextRows;
    canvas.width = cols * 6;
    canvas.height = rows * 6;
    // Start with real age variation, even if motion stays paused.
    if (!previousAges) {
      for (let i = 0; i < 8; i++) advance();
    }
    draw();
  }

  function tick() {
    advance();
    draw();
  }

  function sync() {
    clearInterval(timer);
    if (visible && !document.hidden && !paused && board) timer = setInterval(tick, 260);
  }

  function add(x, y) {
    const box = canvas.getBoundingClientRect();
    const col = Math.floor((x - box.left) * cols / box.width);
    const row = Math.floor((y - box.top) * rows / box.height);
    for (const i of plant(board, cols, rows, col, row, variant++)) ages[i] = 1;
    draw();
  }

  // Delegate from the content so links, text selection and touch scrolling
  // stay native even where the orbit overlays the canvas.
  document.addEventListener("click", event => {
    if (!event.target.closest("#main, .site-footer--home") ||
        event.target.closest("a, button") ||
        event.defaultPrevented || window.getSelection()?.isCollapsed === false) return;
    add(event.clientX, event.clientY);
  });
  document.body.dataset.lifeReady = "";
  light.addEventListener("change", draw);
  document.addEventListener("visibilitychange", sync);
  new ResizeObserver(fit).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(document.getElementById("main"));
  fit();
  return stop => {
    paused = stop;
    sync();
  };
}
