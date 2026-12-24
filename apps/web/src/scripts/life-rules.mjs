// Conway B3/S23 on a finite wrapped rectangle. The input grid is never mutated.
export function evolve(cells, cols, rows) {
  const next = new Uint8Array(cells.length);
  for (let y = 0; y < rows; y++) {
    const up = ((y + rows - 1) % rows) * cols;
    const mid = y * cols;
    const down = ((y + 1) % rows) * cols;
    for (let x = 0; x < cols; x++) {
      const l = (x + cols - 1) % cols, r = (x + 1) % cols;
      const n = cells[up+l]+cells[up+x]+cells[up+r]+cells[mid+l]+cells[mid+r]+cells[down+l]+cells[down+x]+cells[down+r];
      next[mid+x]=Number(n===3 || (n===2 && cells[mid+x]===1));
    }
  }
  return next;
}
const patterns = [
  [[1,0],[2,1],[0,2],[1,2],[2,2]], // glider
  [[0,0],[1,0],[2,0]], // blinker
  [[1,0],[2,0],[3,0],[0,1],[1,1],[2,1]], // toad
  [[0,0],[1,0],[0,1],[1,1],[2,2],[3,2],[2,3],[3,3]], // beacon
  [[1,0],[2,0],[0,1],[1,1],[1,2]], // R-pentomino
  [[0,0],[1,0],[0,1],[1,1]], // block
];
export function seed(cols, rows) {
  const cells=new Uint8Array(cols*rows);
  for(let x=2,k=0;x<cols-4;x+=11,k++){
    const pattern=patterns[k%patterns.length];
    const y=k%2===0?1:Math.max(1,rows-5);
    for(const [dx,dy] of pattern)cells[((y+dy)%rows)*cols+x+dx]=1;
  }
  return cells;
}

// Resolve the nearest valid cell in the same centered grid used to draw it.
export function pointToCell(position, span, pitch, length) {
  const inset = (span - pitch * length) / 2;
  return Math.min(length - 1, Math.max(0, Math.floor((position - inset) / pitch)));
}

// An R-pentomino has a live center and evolves rather than appearing as a static overlay.
export function plant(cells, cols, rows, cx, cy, variant = 0) {
  return [[0,0],[0,-1],[1,-1],[-1,0],[0,1]].map(([x,y]) => {
    for (let i = 0; i < variant % 4; i++) [x,y] = [-y,x];
    const i = ((cy+y+rows)%rows)*cols + ((cx+x+cols)%cols);
    cells[i] = 1;
    return i;
  });
}

// One small colony per region, with some open space between them. Keep the
// visible part of an existing board intact when the viewport changes size.
export function seedField(cols, rows, previous, oldCols) {
  const cells = new Uint8Array(cols * rows);
  const across = Math.max(1, Math.round(cols / 20));
  const down = Math.max(1, Math.round(rows / 18));
  for (let y = 0; y < down; y++) {
    for (let x = 0; x < across; x++) {
      const pattern = patterns[(x + y * across) % patterns.length];
      const flipX = Math.random() < .5;
      const flipY = Math.random() < .5;
      const left = Math.floor((x + Math.random() * .8) * cols / across);
      const top = Math.floor((y + Math.random() * .8) * rows / down);
      for (const [dx, dy] of pattern) {
        const col = (left + (flipX ? 3 - dx : dx)) % cols;
        const row = (top + (flipY ? 3 - dy : dy)) % rows;
        cells[row * cols + col] = 1;
      }
    }
  }
  if (previous) copyOverlap(cells, cols, previous, oldCols);
  return cells;
}

// Use the same origin when resizing the binary grid and its display history.
export function copyOverlap(cells, cols, previous, oldCols) {
  const width = Math.min(cols, oldCols);
  const height = Math.min(cells.length / cols, previous.length / oldCols);
  for (let y = 0; y < height; y++) {
    cells.set(previous.subarray(y * oldCols, y * oldCols + width), y * cols);
  }
}
