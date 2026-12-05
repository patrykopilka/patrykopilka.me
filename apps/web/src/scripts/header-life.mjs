import { evolve, seed, plant, pointToCell } from "./header-life-rules.mjs";

// Shared portfolio header. The journal uses its own layout and never loads this.
export function setupHeaderLife(header) {
  const canvas = header.querySelector("[data-header-life]");
  const logo = header.querySelector("[data-header-trefoil]");
  const motion = header.querySelector("[data-header-motion]");
  const icon = header.querySelector("[data-header-motion-icon]");
  const keyboardSeed = header.querySelector("[data-header-seed]");
  if (!canvas || !logo || !motion || !icon || !keyboardSeed) return;
  const ctx = canvas.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const key = "portfolio-header-motion-paused";
  let saved = false;
  try { saved = localStorage.getItem(key) === "1"; } catch { /* storage optional */ }
  let paused = reduce.matches || saved;
  let visible = true, timer = 0;
  let board, age;
  let width = 0, height = 0, cols = 0, rows = 0, pitch = 8, scale = 1, variant = 0;
  const colors = ["", "#92ffacba", "#59de8b9e", "#3bac6c88", "#27935776"];
  function draw() {
    if (!ctx || !board) return;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const ox = (width - cols * pitch) / 2, oy = (height - rows * pitch) / 2;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (!board[i]) continue;
      ctx.fillStyle = colors[age[i]];
      ctx.fillRect(ox + x * pitch + 1, oy + y * pitch + 1, pitch - 2, pitch - 2);
    }
  }
  function fit() {
    if (!ctx) return;
    width = canvas.clientWidth; height = canvas.clientHeight;
    if (!width || !height) return;
    pitch = width < 550 ? 7 : 9;
    scale = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.ceil(width * scale); canvas.height = Math.ceil(height * scale);
    const c = Math.max(5, Math.floor(width / pitch)), r = Math.max(5, Math.floor(height / pitch));
    if (c !== cols || r !== rows || !board) {
      cols = c; rows = r;
      board = seed(cols, rows); age = new Uint8Array(board);
    }
    draw();
  }
  function tick() {
    board = evolve(board, cols, rows);
    for (let i = 0; i < age.length; i++) age[i] = board[i] ? Math.min(4, age[i] + 1) : 0;
    draw();
  }
  function sync() {
    clearInterval(timer); timer = 0;
    const play = !paused && !document.hidden && visible;
    if (play && board) timer = setInterval(tick, 460);
    const image = play ? "/images/trefoil-knot.gif" : "/images/trefoil-knot.png";
    if (logo.getAttribute("src") !== image) logo.src = image;
    header.toggleAttribute("data-header-paused", paused);
    motion.setAttribute("aria-label", paused ? "Play header motion" : "Pause header motion");
    icon.textContent = paused ? "▶" : "Ⅱ";
  }
  function add(cx, cy) {
    if (!board) return;
    for (const i of plant(board, cols, rows, cx, cy, variant++)) age[i] = 1;
    draw();
  }
  motion.addEventListener("click", () => {
    paused = !paused;
    try { localStorage.setItem(key, paused ? "1" : "0"); } catch { /* storage optional */ }
    sync();
  });
  reduce.addEventListener("change", e => { if (e.matches) paused = true; sync(); });
  document.addEventListener("visibilitychange", sync);
  if (ctx) {
    header.toggleAttribute("data-header-life-ready", true);
    keyboardSeed.hidden = false;
    keyboardSeed.addEventListener("click", () => add(Math.floor(cols/2), Math.floor(rows/2)));
    header.addEventListener("click", e => {
      if (!(e.target instanceof Element) || e.target.closest("a, button, input, [role=button]")) return;
      const box = canvas.getBoundingClientRect();
      if (box.width && box.height) add(pointToCell(e.clientX - box.left, width, pitch, cols), pointToCell(e.clientY - box.top, height, pitch, rows));
    });
    new ResizeObserver(() => { fit(); if (!timer) sync(); }).observe(header);
    fit();
  }
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(header);
  motion.hidden = false;
  sync();
}
