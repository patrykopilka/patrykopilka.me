// Remove live cells before the next neighbor count. Beyond the capture radius
// the grid still follows B3/S23. Inside it, each square has a continuous orbit.
export function capture(board, ages, cols, well, time, falling) {
  const { x, y, dx, dy, radius, reach } = well;
  const left = Math.max(0, Math.floor((x - reach) / dx));
  const right = Math.min(cols, Math.ceil((x + reach) / dx));
  const top = Math.max(0, Math.floor((y - reach) / dy));
  const bottom = Math.min(board.length / cols, Math.ceil((y + reach) / dy));
  for (let row = top; row < bottom; row++) {
    for (let col = left; col < right; col++) {
      const i = row * cols + col;
      if (!board[i]) continue;
      const u = (col + 5 / 12) * dx - x;
      const v = (row + 5 / 12) * dy - y;
      const distance = Math.hypot(u, v);
      if (distance > reach) continue;
      if (distance > radius && falling.length < 160) {
        // Store radii relative to the horizon so flights survive a resize.
        const start = distance / radius;
        falling.push({
          angle: Math.atan2(v, u), start, time, shade: ages[i] - 1,
          duration: 2.25 * (start - 1) * (.92 + .16 * ((i * .618) % 1)),
        });
      }
      board[i] = ages[i] = 0;
    }
  }
}

// Drift away from the grid, then accelerate both inward and around the rim.
// The angular speed increases as the orbital radius falls.
export function flight(cell, progress) {
  const p = Math.min(1, Math.max(0, progress));
  const radius = cell.start - (cell.start - 1) * (.34 * p + .66 * p * p);
  const angle = cell.angle + cell.duration * (.29 * p + .68 * p ** 2 + 1.16 * p ** 5);
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle), angle };
}

export function drawInfall(ctx, falling, well, time, colors) {
  const { radius, dx } = well;
  ctx.save();
  ctx.translate(well.width / 2, well.height / 2);
  for (let i = falling.length - 1; i >= 0; i--) {
    const cell = falling[i];
    const p = (time - cell.time) / cell.duration;
    if (p >= 1) {
      falling.splice(i, 1);
      continue;
    }
    // A few discrete echoes keep the grid visible all the way to the rim.
    const size = Math.min(dx * 5 / 6, radius * .21) * (1 - .74 * p * p);
    for (let k = 4; k >= 0; k--) {
      const q = p - k * .042 / cell.duration;
      if (q < 0) continue;
      const pos = flight(cell, q);
      const side = size * (1 - k * .15);
      ctx.save();
      ctx.translate(pos.x * radius, pos.y * radius);
      ctx.rotate(pos.angle - cell.angle);
      ctx.globalAlpha = k ? (.65 - k * .13) * Math.min(1, p * 5) : 1;
      ctx.fillStyle = colors[k ? (k > 2 ? 3 : 2) : p > .81 ? 0 : p > .56 ? 1 : cell.shade];
      ctx.fillRect(-side / 2, -side / 2, side, side);
      ctx.restore();
    }
  }
  ctx.restore();
}
