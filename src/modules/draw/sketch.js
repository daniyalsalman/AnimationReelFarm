// The hand-drawn part of the Stickman look. Rough.js (MIT) draws the pencil lines and the hatching.
import { colourOf } from './colours.js';
import rough from 'roughjs';

const W = 1080;
const H = 1920;
const INK = '#191919';
const COLORS = ['#F2B705', '#E4572E', '#2E86AB', '#3BA55D', '#8E5BD9'];
const pen = rough.generator();
const cache = new Map();
const once = (key, make) => {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key);
};
const hatch = (fill, seed, more = {}) => ({
  seed: seed + 1,
  roughness: 2,
  stroke: INK,
  strokeWidth: 6,
  fill,
  fillStyle: 'hachure',
  fillWeight: 5,
  hachureGap: 15,
  hachureAngle: -41,
  ...more,
});

const SHAPES = {
  outside: (s, g) => [
    pen.circle(890, 640, 190, hatch('#F2B705', s)),
    pen.curve(
      [
        [-40, g - 40],
        [180, g - 230],
        [420, g - 90],
        [640, g - 260],
        [900, g - 120],
        [1130, g - 210],
        [1130, g + 20],
        [-40, g + 20],
      ],
      hatch('#9BD3A5', s, { strokeWidth: 5, hachureGap: 20 }),
    ),
    pen.ellipse(250, 640, 250, 100, hatch('#BFE3F2', s, { strokeWidth: 5, hachureGap: 18 })),
  ],
  city: (s, g) =>
    [
      [40, 210, 520, '#F6C9A8'],
      [270, 190, 720, '#BFD7EA'],
      [640, 200, 610, '#D9C5F2'],
      [860, 190, 470, '#F6E2A8'],
    ].flatMap(([x, w, h, c], i) => [
      pen.rectangle(x, g - h, w, h, hatch(c, s + i, { strokeWidth: 5, hachureGap: 18 })),
      ...[0, 1, 2].map((r) =>
        pen.rectangle(x + 36, g - h + 50 + r * 120, w - 72, 50, {
          seed: s + r + 1,
          stroke: INK,
          strokeWidth: 4,
          roughness: 1.6,
        }),
      ),
    ]),
  room: (s, g) => [
    pen.rectangle(425, 586, 230, 175, hatch('#BFE3F2', s, { hachureGap: 22 })),
    pen.line(540, 586, 540, 761, hatch(undefined, s)),
    pen.line(425, 673, 655, 673, hatch(undefined, s)),
    pen.rectangle(60, g - 400, 230, 400, hatch('#D9A066', s, { strokeWidth: 5, hachureGap: 20 })),
    ...[0, 1].map((r) => pen.line(60, g - 270 + r * 130, 290, g - 270 + r * 130, hatch(undefined, s + r))),
  ],
  night: (s, g) => [
    pen.circle(870, 650, 190, hatch('#F6E2A8', s)),
    ...[
      [160, 600],
      [380, 740],
      [600, 590],
      [250, 860],
      [980, 900],
    ].map(([x, y], i) =>
      pen.path(
        `M${x} ${y - 26} L${x + 8} ${y - 8} L${x + 26} ${y} L${x + 8} ${y + 8} L${x} ${y + 26} L${x - 8} ${y + 8} L${x - 26} ${y} L${x - 8} ${y - 8} Z`,
        hatch('#F2B705', s + i, { strokeWidth: 4, hachureGap: 8 }),
      ),
    ),
    pen.curve(
      [
        [-40, g - 60],
        [260, g - 240],
        [560, g - 80],
        [860, g - 230],
        [1130, g - 70],
        [1130, g + 20],
        [-40, g + 20],
      ],
      hatch('#9FB1D9', s, { strokeWidth: 5, hachureGap: 18 }),
    ),
  ],
};
const PAPER = { night: '#E9ECF7' };

// Squared notebook paper with a drawn place on it.
export function sketchBg(ctx, name, seed, ground, props) {
  ctx.fillStyle = PAPER[name] ?? '#FCF8ED';
  ctx.fillRect(-60, -60, W + 120, H + 120);
  ctx.strokeStyle = 'rgba(70,120,190,.16)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = -60; x < W + 60; x += 60) (ctx.moveTo(x, -60), ctx.lineTo(x, H + 60));
  for (let y = -60; y < H + 60; y += 60) (ctx.moveTo(-60, y), ctx.lineTo(W + 60, y));
  ctx.stroke();
  const rc = rough.canvas(ctx.canvas);
  rc.ctx = ctx;
  ctx.save();
  ctx.globalAlpha = 0.62;
  const shapes = once(`bg/${name}/${seed}`, () => (SHAPES[name] ?? SHAPES.outside)(seed * 11, ground + 14));
  const skip = props.some((p) => p.icon === (name === 'night' ? 'moon' : 'sun')) && ['outside', 'night'].includes(name);
  const noWindow = name === 'room' && props.some((p) => p.at === 'top');
  for (const d of shapes.slice(noWindow ? 3 : skip ? 1 : 0)) rc.draw(d);
  ctx.restore();
  rc.draw(
    once(`floor/${seed}`, () =>
      pen.line(-20, ground + 14, W + 20, ground + 14, hatch(undefined, seed, { strokeWidth: 9 })),
    ),
  );
}

// Colours a picture in with pencil or chalk hatching. k: 0 to 1, from top to bottom.
export function sketchProp(ctx, icon, lines, scale, x, y, turn, seed, k, colours = COLORS) {
  if (k <= 0) return;
  const color = colourOf(icon, colours[(icon.length + icon.charCodeAt(0)) % colours.length]);
  const fills = once(`${icon}/${seed}/${color}`, () =>
    lines
      .filter((l) => l.len > 5 && l.pts.length > 3)
      .map((l) =>
        pen.polygon(
          l.pts.filter((_, i) => i % 3 === 0),
          {
            seed: seed + 1,
            stroke: 'none',
            fill: color,
            fillStyle: 'hachure',
            hachureGap: 1.1,
            fillWeight: 0.55,
            roughness: 0.5,
            hachureAngle: -41,
          },
        ),
      ),
  );
  const rc = rough.canvas(ctx.canvas);
  rc.ctx = ctx;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(scale, scale);
  ctx.translate(-12, -12);
  ctx.beginPath();
  ctx.rect(-2, -2, 28, 28 * k);
  ctx.clip();
  fills.forEach((d) => rc.draw(d));
  ctx.restore();
}
