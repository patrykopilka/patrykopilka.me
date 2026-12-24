import { evolve, plant, seedField } from "./life-rules.mjs";

export function setupOrbitalLife() {
  const canvas = document.querySelector("[data-orbital-life]");
  const ctx = canvas?.getContext("2d");
  if (!ctx) return () => {};

  const light = matchMedia("(prefers-color-scheme: light)");
  let board, cols, rows;
  let paused = true, visible = false, timer = 0, variant = 0;

  // The backing store uses six pixels per cell, even on high-DPI screens.
  // CSS scales the board to the viewport with a one-pixel gutter per square.
  function square(i) {
    ctx.fillRect((i % cols) * 6, Math.floor(i / cols) * 6, 5, 5);
  }

  function draw(previous = board) {
    const established = light.matches ? "#00714926" : "#39df9644";
    const newborn = light.matches ? "#008a5c47" : "#5afcb66e";
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < board.length; i++) {
      if (!board[i]) continue;
      ctx.fillStyle = previous[i] ? established : newborn;
      square(i);
    }
  }

  function fit() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    const pitch = Math.max(width < 550 ? 7 : 9, Math.sqrt(width * height / 60000));
    const nextCols = Math.max(5, Math.round(width / pitch));
    const nextRows = Math.max(5, Math.round(height / pitch));
    if (cols === nextCols && rows === nextRows) return;
    board = seedField(nextCols, nextRows, board, cols);
    cols = nextCols;
    rows = nextRows;
    canvas.width = cols * 6;
    canvas.height = rows * 6;
    draw();
  }

  function tick() {
    const previous = board;
    board = evolve(previous, cols, rows);
    draw(previous);
  }

  function sync() {
    clearInterval(timer);
    if (visible && !document.hidden && !paused && board) timer = setInterval(tick, 260);
  }

  function add(x, y) {
    const box = canvas.getBoundingClientRect();
    const col = Math.floor((x - box.left) * cols / box.width);
    const row = Math.floor((y - box.top) * rows / box.height);
    ctx.fillStyle = light.matches ? "#03865e" : "#7fffc6";
    for (const i of plant(board, cols, rows, col, row, variant++)) square(i);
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
  light.addEventListener("change", () => draw());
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
