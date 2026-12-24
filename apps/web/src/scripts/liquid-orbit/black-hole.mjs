// Canvas adaptations of lans' WQGZoZ and Soufiane Lasri's bBrKoM.
// Original Pens and MIT notices: /licenses/solar-orbits.txt
const TAU = 2 * Math.PI;

export function initBlackHole() {
  const scheme = matchMedia("(prefers-color-scheme: light)");

  // lans: concentrate the grains near the rim and let the outer ones move
  // faster. Distances are in halo radii so the cloud fits the mobile canvas.
  const dust = Array.from({ length: 2400 }, () => {
    const orbit = 1 / (.4 + Math.random() * .58);
    return {
      orbit,
      opacity: (.4 + Math.random() * .54) / orbit,
      speed: orbit * (.12 + Math.random() * .09),
      angle: Math.random() * TAU,
      size: .45 + Math.random() * 1.5,
    };
  });

  // Soufiane Lasri: six fading sparks per degree. Stagger the lifetimes so
  // even the very first frame (including reduced motion) has a full ring.
  const sparks = Array.from({ length: 360 * 6 }, (_, i) => ({
    angle: Math.floor(i / 6) * TAU / 360,
    age: Math.random(),
    velocity: Math.random() - .4,
    fade: .005 + Math.random() * .03,
    drift: Math.random() * TAU,
    size: .75 + Math.random() * 1.3,
  }));

  return (ctx, width, height, radius, time, hover) => {
    const light = scheme.matches;
    const r = radius * 1.3 * (1 + hover * .1);
    ctx.save();
    ctx.translate(width / 2, height / 2);
    horizon(ctx, r, light);
    orbit(ctx, dust, r, time, light);
    emit(ctx, sparks, r, time, light);
    ctx.restore();
  };
}

function horizon(ctx, r, light) {
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 2.5 * r);
  glow.addColorStop(0, "#000");
  glow.addColorStop(.37, "#000");
  glow.addColorStop(.392, "#124639");
  glow.addColorStop(.4, "#effffc");
  glow.addColorStop(.41, light ? "#00b78e" : "#7ffaddac");
  glow.addColorStop(.48, light ? "#00896c38" : "#44eab428");
  glow.addColorStop(.68, light ? "#00896c0d" : "#36d8aa0d");
  glow.addColorStop(1, "#27be9c00");
  ctx.fillStyle = glow;
  ctx.fillRect(-2.5 * r, -2.5 * r, r * 5, r * 5);
}

function orbit(ctx, dust, r, time, light) {
  const scale = Math.min(1, r / 55);
  ctx.fillStyle = light ? "#004636" : "#baf9ec";
  for (const grain of dust) {
    const angle = grain.angle + time * grain.speed;
    const distance = grain.orbit * r;
    const size = grain.size * scale;
    ctx.globalAlpha = grain.opacity;
    ctx.fillRect(Math.cos(angle) * distance - size / 2, Math.sin(angle) * distance - size / 2, size, size);
  }
}

function emit(ctx, sparks, r, time, light) {
  const scale = Math.min(1, r / 52);
  ctx.fillStyle = "#ddfff8";
  for (const spark of sparks) {
    const age = (spark.age + time * 60 * spark.fade) % 1;
    const frames = age / spark.fade;
    // Integrate radial motion and wobble from elapsed time, independent of FPS.
    const drift = Math.sin(frames * .22 + spark.drift) * Math.sqrt(frames);
    const angle = spark.angle + drift * .012;
    const distance = r * (1 + spark.velocity * frames * .013);
    const size = spark.size * scale;
    if (light) ctx.fillStyle = distance > r * 1.045 ? "#007054" : "#ddfff8";
    ctx.globalAlpha = (1 - age) * .96;
    ctx.beginPath();
    ctx.arc(Math.cos(angle) * distance, Math.sin(angle) * distance, size * .56, 0, TAU);
    ctx.fill();
  }
}
