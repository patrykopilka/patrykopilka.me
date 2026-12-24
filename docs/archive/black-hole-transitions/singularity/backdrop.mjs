export function backdrop(frame) {
  const {document, innerWidth, innerHeight} = frame.contentWindow;

  const canvas = document.createElement("canvas");
  // Bound both the synchronous readback and the amount held in session storage.
  const scale = Math.min(1, 1440 / Math.max(innerWidth, innerHeight));
  canvas.width = Math.round(innerWidth * scale);
  canvas.height = Math.round(innerHeight * scale);
  const c = canvas.getContext("2d", { alpha: false });
  c.scale(scale, scale);
  const bg = getComputedStyle(document.body).backgroundColor;
  c.fillStyle = bg;
  c.fillRect(0, 0, innerWidth, innerHeight);
  for (const layer of document.querySelectorAll("[data-orbital-life], #paths, #core, .sphere canvas")) {

    const box = layer.getBoundingClientRect();
    c.imageSmoothingEnabled = !layer.hasAttribute("data-orbital-life");
    c.globalAlpha = Number(getComputedStyle(layer).opacity);
    c.drawImage(layer, box.x, box.y, box.width, box.height);
  }
  c.globalAlpha = 1;
  // Let the arrow, labels and footer dissolve along with the star field.
  const arrow = document.querySelector(".orbital-up path");
  if (arrow) {
    c.save();
    const m = arrow.getScreenCTM();
    c.transform(m.a, m.b, m.c, m.d, m.e, m.f);
    c.strokeStyle = getComputedStyle(arrow).stroke;
    c.lineWidth = 1.5;
    c.stroke(new Path2D(arrow.getAttribute("d")));
    c.restore();
  }
  const footer = document.querySelector(".site-footer--home");
  const box = footer.getBoundingClientRect();
  c.fillStyle = getComputedStyle(footer).backgroundColor;
  c.fillRect(box.x, box.y, box.width, box.height);
  c.fillStyle = getComputedStyle(footer).borderTopColor;
  c.fillRect(box.x, box.y, box.width, 1);
  c.textBaseline = "middle";
  c.textAlign = "center";
  for (const label of document.querySelectorAll(".planet-link strong, .site-footer--home :is(a, p, button)")) {
    const box = label.getBoundingClientRect();
    if (!box.width) continue;
    const style = getComputedStyle(label);
    c.fillStyle = style.backgroundColor;
    c.fillRect(box.x, box.y, box.width, box.height);
    if (label.tagName === "BUTTON") {
      c.strokeStyle = style.borderColor;
      c.strokeRect(box.x, box.y, box.width, box.height);
    }
    c.fillStyle = style.color;
    c.font = style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
    c.fillText(label.textContent.trim(), box.x + box.width / 2, box.y + box.height / 2);
  }
  return canvas;
}
