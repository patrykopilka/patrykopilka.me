const { abs, ceil, floor, min, max } = Math;

// The résumé reuses two capitals from the monogram via <use>.
function drawSignature(c, svg) {
  const transform = ({ a, b, c: skew, d, e, f }) => c.transform(a, b, skew, d, e, f);
  function draw(node) {
    if (!node) return;
    if (node.localName === "path") {
      const path = new Path2D(node.getAttribute("d"));
      const style = getComputedStyle(node);
      if (style.fill !== "none") c.fill(path);
      if (style.stroke !== "none") {
        c.lineWidth = parseFloat(style.strokeWidth);
        c.stroke(path);
      }
      return;
    }
    c.save();
    const transforms = node.transform?.baseVal;
    for (let i = 0; i < (transforms?.numberOfItems ?? 0); i++) transform(transforms.getItem(i).matrix);
    if (node.localName === "use") {
      c.translate(node.x.baseVal.value, node.y.baseVal.value);
      draw(svg.ownerDocument.getElementById(node.href.baseVal.slice(1)));
    } else {
      for (const child of node.children) draw(child);
    }
    c.restore();
  }
  transform(svg.getScreenCTM());
  c.lineCap = c.lineJoin = "round";
  for (const child of svg.children) draw(child);
}

// Use the browser's glyph positions for tracking, line wraps and the
// slanted second half of the Journal title.
function drawTitle(c, heading, range) {
  const walker = heading.ownerDocument.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const style = getComputedStyle(node.parentElement);
    c.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const metrics = c.measureText("Hg");
    const ascent = metrics.fontBoundingBoxAscent ?? metrics.actualBoundingBoxAscent;
    const descent = metrics.fontBoundingBoxDescent ?? metrics.actualBoundingBoxDescent;
    const skew = style.transform === "none" ? 0 : new DOMMatrix(style.transform).c;
    for (let i = 0; i < node.length; i++) {
      const char = node.data[i];
      if (!char.trim()) continue;
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const box = range.getBoundingClientRect();
      if (!box.width) continue;
      c.save();
      c.translate(box.x + abs(skew) * box.height / 2, box.y + box.height / 2);
      c.transform(1, 0, skew, 1, 0, 0);
      c.fillText(style.textTransform === "uppercase" ? char.toUpperCase() : char, 0, (ascent - descent) / 2);
      c.restore();
    }
  }
}

// Sample the heading in CSS pixels. Keep the full word as it flies in, even
// if the last strokes settle just below the fold on a short landscape phone.
export function headingPlane(heading, offset = 0) {
  if (!heading?.isConnected) return null;
  const doc = heading.ownerDocument;
  const range = doc.createRange();
  range.selectNodeContents(heading);
  const svg = heading.querySelector("svg");
  const bounds = (svg || range).getBoundingClientRect();
  if (!bounds.width || !bounds.height) return null;
  const pad = ceil(parseFloat(getComputedStyle(heading).fontSize) / 4);
  const x = max(0, floor(bounds.left) - pad), y = max(0, floor(bounds.top + offset) - pad);
  const width = min(innerWidth, ceil(bounds.right) + pad) - x;
  const height = min(innerHeight, ceil(bounds.bottom + offset) + pad - y);
  if (width <= 0 || height <= 0) return null;
  const scale = min(2, 3000 / max(width, height));
  const plane = doc.createElement("canvas");
  plane.width = ceil(width * scale);
  plane.height = ceil(height * scale);
  const c = plane.getContext("2d", { willReadFrequently: true });
  if (!c) return null;
  c.scale(scale, scale);
  c.translate(-x, offset - y);
  c.fillStyle = c.strokeStyle = "#fff";
  if (svg) drawSignature(c, svg);
  else drawTitle(c, heading, range);

  return { plane, x, y, width, height, scale };
}

export function sampleInk(image) {
  if (!image) return null;
  const { plane, x, y, width, height, scale } = image;
  const c = plane.getContext("2d");
  const data = c.getImageData(0, 0, plane.width, plane.height).data;
  const ink = [];
  let left = Infinity, top = Infinity, right = 0, bottom = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] <= 70) continue;
    const px = x + ((i / 4) % plane.width) / scale;
    const py = y + floor(i / 4 / plane.width) / scale;
    left = min(left, px);
    top = min(top, py);
    right = max(right, px);
    bottom = max(bottom, py);
    ink.push([px, py]);
  }
  if (!ink.length) return null;
  const center = { x: (left + right) / 2, y: (top + bottom) / 2 };
  return { plane, x, y, width, height, ink, center, wide: right - left, tall: bottom - top };
}
