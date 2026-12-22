// Draws the game's own typeface, "Singularity Display", and writes it as TrueType.
//
// Every glyph is a skeleton of straight strokes, arcs, rings and dots; each weight thickens the same skeleton with a
// round-ended pen. The signature is the open joint: in B D E F P R the top bar does not touch the stem.
// Overlapping contours all wind the same way, so the non-zero fill rule unites them.
//
//   node scripts/make-font.mjs          writes src/assets/fonts/singularity-{300,500}.ttf

import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const UPM = 1000;
const CAP = 700;
const XH = 512;
const ASC = 742;
const DESC = -200;
const SIDE = 56;

// ── stroke primitives ─────────────────────────────────────────────────────────────────────────
const L = (x1, y1, x2, y2) => ({ t: 'line', x1, y1, x2, y2 });
/** Elliptical arc from a0 to a1 degrees (counter-clockwise when a1 > a0). */
const A = (cx, cy, rx, ry, a0, a1) => ({ t: 'arc', cx, cy, rx, ry, a0, a1 });
const O = (cx, cy, rx, ry) => ({ t: 'ring', cx, cy, rx, ry });
const D = (x, y, k = 1.3) => ({ t: 'dot', x, y, k });
/** Filled polygon (triangles, diamonds). */
const F = (...pts) => ({ t: 'fill', pts });

// ── glyph skeletons ───────────────────────────────────────────────────────────────────────────
// g(k) returns [width, primitives, sideBearing?] in centre-line coordinates.
function skeletons(k) {
  const { h, b, t, m, x, a, d, g, s } = k;
  const mid = (lo, hi) => (lo + hi) / 2;
  const xm = mid(x, b);
  const ry = (x - b) / 2;
  const cap = (t - b) / 2;
  const stem = L(0, b, 0, t);
  const top = (end) => L(g, t, end, t);

  const G = {};
  const def = (ch, w, prims, side) => (G[ch] = { w, prims, side });

  // capitals
  def('A', 560, [L(0, b, 280, t), L(280, t, 560, b), L(280 * 0.3, b + (t - b) * 0.3, 560 - 280 * 0.3, b + (t - b) * 0.3)], 30);
  {
    const ru = (t - m) / 2;
    def('B', 490, [stem, top(462 - ru), A(462 - ru, t - ru, ru, ru, 90, -90), L(0, m, 490 - ru, m), A(490 - ru, m - ru, ru, ru, 90, -90), L(0, b, 490 - ru, b)]);
  }
  def('C', 560, [A(280, m, 280, cap, 42, 318)], 46);
  {
    const r = 230;
    def('D', 540, [stem, top(540 - r), A(540 - r, t - r, r, r, 90, 0), L(540, t - r, 540, b + r), A(540 - r, b + r, r, r, 0, -90), L(0, b, 540 - r, b)]);
  }
  def('E', 430, [stem, top(430), L(0, m, 372, m), L(0, b, 430, b)]);
  def('F', 410, [stem, top(410), L(0, m, 355, m)]);
  def('G', 580, [A(290, m, 290, cap, 42, 360), L(580, m, 326, m)], 46);
  def('H', 500, [stem, L(500, b, 500, t), L(0, m, 500, m)]);
  def('I', 0, [stem], 72);
  def('J', 340, [L(340, t, 340, b + 170), A(170, b + 170, 170, 170, 0, -180)], 40);
  def('K', 480, [stem, L(0, b + (t - b) * 0.36, 480, t), L(144, b + (t - b) * 0.55, 480, b)]);
  def('L', 400, [stem, L(0, b, 400, b)]);
  def('M', 640, [stem, L(0, t, 320, b + (t - b) * 0.36), L(320, b + (t - b) * 0.36, 640, t), L(640, b, 640, t)]);
  def('N', 520, [stem, L(0, t, 520, b), L(520, b, 520, t)]);
  def('O', 624, [O(312, m, 312, cap)], 46);
  {
    const pm = b + (t - b) * 0.43;
    const r = (t - pm) / 2;
    def('P', 470, [stem, top(470 - r), A(470 - r, t - r, r, r, 90, -90), L(0, pm, 470 - r, pm)]);
  }
  def('Q', 624, [O(312, m, 312, cap), L(390, b + (t - b) * 0.27, 612, b - 46)], 46);
  {
    const r = (t - m) / 2;
    def('R', 486, [stem, top(486 - r), A(486 - r, t - r, r, r, 90, -90), L(0, m, 486 - r, m), L(214, m, 486, b)]);
  }
  {
    const r = (t - m) / 2;
    def('S', 456, [A(228, t - r, 228, r, 28, 270), A(228, b + r, 228, r, 90, -152)], 46);
  }
  def('T', 500, [L(0, t, 500, t), L(250, t, 250, b)], 30);
  def('U', 500, [L(0, t, 0, b + 240), A(250, b + 240, 250, 240, 180, 360), L(500, b + 240, 500, t)]);
  def('V', 540, [L(0, t, 270, b), L(270, b, 540, t)], 28);
  def('W', 790, [L(0, t, 190, b), L(190, b, 395, b + (t - b) * 0.68), L(395, b + (t - b) * 0.68, 600, b), L(600, b, 790, t)], 28);
  def('X', 500, [L(0, b, 500, t), L(0, t, 500, b)], 30);
  {
    const y = b + (t - b) * 0.45;
    def('Y', 520, [L(0, t, 260, y), L(520, t, 260, y), L(260, y, 260, b)], 24);
  }
  def('Z', 470, [L(0, t, 470, t), L(470, t, 0, b), L(0, b, 470, b)], 40);

  // figures: one advance for all of them, so numbers line up
  const W = 430;
  def('0', W, [O(215, m, 215, cap)]);
  def('1', W, [L(92, t - 128, 250, t), L(250, t, 250, b)]);
  {
    const r = 215;
    const e = (-38 * Math.PI) / 180;
    def('2', W, [A(215, t - r, 215, r, 172, -38), L(215 + 215 * Math.cos(e), t - r + r * Math.sin(e), 0, b), L(0, b, W, b)]);
  }
  {
    const r = (t - m) / 2;
    def('3', W, [A(212, t - r, 200, r, 155, -90), A(215, b + r, 215, r, 90, -155)]);
  }
  {
    const y = b + (t - b) * 0.29;
    def('4', W, [L(318, t, 0, y), L(0, y, W, y), L(318, t, 318, b)]);
  }
  {
    const r = (m + 34 - b) / 2;
    def('5', W, [L(390, t, 40, t), L(40, t, 34, b + 2 * r), L(34, b + 2 * r, 215, b + 2 * r), A(215, b + r, 215, r, 90, -140)]);
  }
  def('6', W, [O(215, b + 215, 215, 215), A(372, b + 215, 372, t - b - 215, 90, 180)]);
  def('7', W, [L(0, t, W, t), L(W, t, 132, b)]);
  {
    const r1 = (t - b) * 0.232;
    const r2 = (t - b) / 2 - r1;
    def('8', W, [O(215, t - r1, 184, r1), O(215, b + r2, 215, r2)]);
  }
  def('9', W, [O(215, t - 215, 215, 215), A(58, t - 215, 372, t - 215 - b, 0, -90)]);

  // small letters
  def('a', 400, [O(200, xm, 200, ry), L(400, b, 400, x)]);
  def('b', 405, [L(0, b, 0, a), O(202, xm, 202, ry)]);
  def('c', 390, [A(200, xm, 200, ry, 44, 316)], 46);
  def('d', 405, [O(202, xm, 202, ry), L(405, b, 405, a)]);
  def('e', 404, [L(0, xm, 404, xm), A(202, xm, 202, ry, 0, 318)], 46);
  def('f', 240, [L(72, b, 72, a - 96), A(168, a - 96, 96, 96, 180, 82), L(0, x, 224, x)], 34);
  def('g', 405, [O(202, xm, 202, ry), L(405, x, 405, d + 170), A(214, d + 170, 191, 170, 0, -146)]);
  def('h', 390, [L(0, b, 0, a), A(195, x - 195, 195, 195, 180, 0), L(390, x - 195, 390, b)]);
  def('i', 0, [L(0, b, 0, x), D(0, x + 168)], 62);
  def('j', 150, [L(150, x, 150, d + 110), A(40, d + 110, 110, 110, 0, -100), D(150, x + 168)], 30);
  def('k', 380, [L(0, b, 0, a), L(0, b + (x - b) * 0.3, 380, x), L(122, b + (x - b) * 0.52, 380, b)]);
  def('l', 104, [L(0, a, 0, b + 96), A(96, b + 96, 96, 96, 180, 270)], 52);
  def('m', 620, [L(0, b, 0, x), A(155, x - 155, 155, 155, 180, 0), L(310, x - 155, 310, b), A(465, x - 155, 155, 155, 180, 0), L(620, x - 155, 620, b)]);
  def('n', 390, [L(0, b, 0, x), A(195, x - 195, 195, 195, 180, 0), L(390, x - 195, 390, b)]);
  def('o', 424, [O(212, xm, 212, ry)], 46);
  def('p', 405, [L(0, d, 0, x), O(202, xm, 202, ry)]);
  def('q', 405, [O(202, xm, 202, ry), L(405, d, 405, x)]);
  def('r', 236, [L(0, b, 0, x), A(236, x - 236, 236, 236, 180, 92)], 44);
  {
    const r = (x - b) / 4;
    def('s', 340, [A(170, x - r, 170, r, 30, 270), A(170, b + r, 170, r, 90, -152)], 44);
  }
  def('t', 270, [L(70, a - 110, 70, b + 110), A(180, b + 110, 110, 110, 180, 284), L(0, x, 250, x)], 34);
  def('u', 390, [L(0, x, 0, b + 195), A(195, b + 195, 195, 195, 180, 360), L(390, x, 390, b)]);
  def('v', 420, [L(0, x, 210, b), L(210, b, 420, x)], 26);
  def('w', 620, [L(0, x, 150, b), L(150, b, 310, b + (x - b) * 0.72), L(310, b + (x - b) * 0.72, 470, b), L(470, b, 620, x)], 26);
  def('x', 390, [L(0, b, 390, x), L(0, x, 390, b)], 30);
  def('y', 424, [L(0, x, 212, b), L(424, x, 100, d)], 26);
  def('z', 360, [L(0, x, 360, x), L(360, x, 0, b), L(0, b, 360, b)], 38);

  // punctuation and symbols
  const dotY = h * 1.3;
  const c = m * 0.86;
  const comma = (px) => [D(px, dotY), L(px + 4, dotY, px - 30, dotY - 122)];
  def(' ', 140, [], 56);
  def('.', 0, [D(0, dotY)], 62);
  def(',', 20, comma(20), 56);
  def(':', 0, [D(0, dotY), D(0, x - h)], 66);
  def(';', 20, [D(20, x - h), ...comma(20)], 62);
  def('!', 0, [L(0, t, 0, b + 190), D(0, dotY)], 70);
  def('?', 320, [A(160, t - 160, 160, 160, 165, -90), L(160, t - 320, 160, b + 180), D(160, dotY)], 44);
  def("'", 0, [L(0, t, 0, t - 140)], 56);
  def('"', 110, [L(0, t, 0, t - 140), L(110, t, 110, t - 140)], 56);
  def('’', 30, [L(30, t, 0, t - 134)], 50);
  def('‘', 30, [L(30, t, 0, t - 134)], 50);
  def('”', 140, [L(30, t, 0, t - 134), L(140, t, 110, t - 134)], 50);
  def('“', 140, [L(30, t, 0, t - 134), L(140, t, 110, t - 134)], 50);
  def('-', 210, [L(0, XH * 0.52, 210, XH * 0.52)], 52);
  def('–', 390, [L(0, XH * 0.52, 390, XH * 0.52)], 40);
  def('—', 700, [L(0, XH * 0.52, 700, XH * 0.52)], 20);
  def('−', 340, [L(0, c, 340, c)]);
  def('+', 340, [L(0, c, 340, c), L(170, c - 170, 170, c + 170)]);
  def('=', 340, [L(0, c + 82, 340, c + 82), L(0, c - 82, 340, c - 82)]);
  def('(', 110, [A(300, 320, 300, 520, 128, 232)], 44);
  def(')', 110, [A(-190, 320, 300, 520, 52, -52)], 44);
  def('[', 110, [L(0, a, 110, a), L(0, a, 0, d * 0.45), L(0, d * 0.45, 110, d * 0.45)], 50);
  def(']', 110, [L(0, a, 110, a), L(110, a, 110, d * 0.45), L(0, d * 0.45, 110, d * 0.45)], 50);
  def('/', 280, [L(0, d * 0.4, 280, a)], 20);
  def('\\', 280, [L(0, a, 280, d * 0.4)], 20);
  def('|', 0, [L(0, d * 0.6, 0, a)], 80);
  def('%', 540, [O(100, t - 108, 100, 108), O(440, b + 108, 100, 108), L(56, b, 484, t)]);
  def('&', 480, [L(480, b, 128, t - 228), A(232, t - 122, 122, 122, 225, -45), L(318, t - 208, 96, b + 250), A(200, b + 172, 200, 172, 137, 338), L(385, b + 108, 470, b + 290)], 40);
  def('#', 470, [L(110, b, 210, t), L(300, b, 400, t), L(40, m + 112, 470, m + 112), L(0, m - 112, 430, m - 112)], 36);
  def('*', 230, [L(115, t, 115, t - 230), L(16, t - 58, 214, t - 172), L(16, t - 172, 214, t - 58)]);
  def('<', 300, [L(300, c + 170, 0, c), L(0, c, 300, c - 170)]);
  def('>', 300, [L(0, c + 170, 300, c), L(300, c, 0, c - 170)]);
  def('_', 420, [L(0, d * 0.5, 420, d * 0.5)], 0);
  def('°', 140, [O(70, t - 70, 70, 70)], 44);
  def('·', 0, [D(0, XH * 0.52)], 80);
  def('•', 0, [D(0, XH * 0.52, 2.4)], 140);
  def('×', 260, [L(0, c - 130, 260, c + 130), L(0, c + 130, 260, c - 130)]);
  def('≈', 340, [A(85, c + 74, 85, 52, 180, 0), A(255, c + 74, 85, 52, 180, 360), A(85, c - 74, 85, 52, 180, 0), A(255, c - 74, 85, 52, 180, 360)]);
  def('~', 340, [A(85, c, 85, 62, 180, 0), A(255, c, 85, 62, 180, 360)]);
  def('^', 300, [L(0, t - 170, 150, t), L(150, t, 300, t - 170)]);
  def('→', 500, [L(0, c, 500, c), L(350, c + 140, 500, c), L(350, c - 140, 500, c)]);
  def('←', 500, [L(0, c, 500, c), L(150, c + 140, 0, c), L(150, c - 140, 0, c)]);
  def('↑', 280, [L(140, b, 140, t), L(0, t - 150, 140, t), L(280, t - 150, 140, t)]);
  def('↓', 280, [L(140, b, 140, t), L(0, b + 150, 140, b), L(280, b + 150, 140, b)]);
  def('…', 460, [D(0, dotY), D(230, dotY), D(460, dotY)], 62);
  def('✓', 390, [L(0, c, 130, c - 140), L(130, c - 140, 390, c + 180)]);
  def('✕', 330, [L(0, c - 165, 330, c + 165), L(0, c + 165, 330, c - 165)]);
  def('◇', 420, [L(210, c + 210, 420, c), L(420, c, 210, c - 210), L(210, c - 210, 0, c), L(0, c, 210, c + 210)]);
  def('◆', 420, [F([210, c + 240], [450, c], [210, c - 240], [-30, c])], 70);
  def('▸', 300, [F([0, c + 190], [300, c], [0, c - 190])], 60);
  def('◂', 300, [F([300, c + 190], [300, c - 190], [0, c])], 60);
  def('▾', 340, [F([0, c + 130], [340, c + 130], [170, c - 130])], 60);
  def('☉', 560, [O(280, m, 280, 280), D(280, m, 1.5)], 40);
  def('π', 420, [L(0, x, 420, x), L(116, x, 104, b), L(300, x, 300, b + 86), A(386, b + 86, 86, 86, 180, 270)], 40);
  def('µ', 370, [L(0, x, 0, d), L(370, x, 370, b), A(185, b + 185, 185, 185, 180, 360), L(0, x, 0, b + 185)]);

  // raised figures
  for (const [ch, from] of [['²', '2'], ['³', '3'], ['⁴', '4'], ['⁶', '6']]) {
    const scale = 0.56;
    const up = (p) => CAP * 0.5 + p * scale;
    const source = G[from];
    def(
      ch,
      source.w * scale,
      source.prims.map((p) => {
        if (p.t === 'line') return L(p.x1 * scale, up(p.y1), p.x2 * scale, up(p.y2));
        if (p.t === 'arc') return A(p.cx * scale, up(p.cy), p.rx * scale, p.ry * scale, p.a0, p.a1);
        return O(p.cx * scale, up(p.cy), p.rx * scale, p.ry * scale);
      }),
      36,
    );
  }
  void s;
  return G;
}

// ── skeleton → contours ───────────────────────────────────────────────────────────────────────
const rad = (deg) => (deg * Math.PI) / 180;

/** Outline of a smooth centre line: list of {x, y, tx, ty}. Wound clockwise (y up), round caps. */
function strokeContour(path, h) {
  const out = [];
  const cap = (p, fromX, fromY) => {
    const start = Math.atan2(fromY, fromX);
    for (let i = 1; i < 8; i++) {
      const ang = start - (Math.PI * i) / 8;
      out.push([p.x + h * Math.cos(ang), p.y + h * Math.sin(ang)]);
    }
  };
  for (const p of path) out.push([p.x - p.ty * h, p.y + p.tx * h]);
  const end = path[path.length - 1];
  cap(end, -end.ty, end.tx);
  for (let i = path.length - 1; i >= 0; i--) {
    const p = path[i];
    out.push([p.x + p.ty * h, p.y - p.tx * h]);
  }
  const first = path[0];
  cap(first, first.ty, -first.tx);
  return out;
}

function circleContour(cx, cy, r, steps = 20) {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const ang = -(2 * Math.PI * i) / steps;
    out.push([cx + r * Math.cos(ang), cy + r * Math.sin(ang)]);
  }
  return out;
}

/** Ellipse offset along its normal; `dir` −1 = clockwise (outer edge), +1 = counter-clockwise (hole). */
function ellipseContour(cx, cy, rx, ry, offset, dir, steps = 56) {
  const out = [];
  for (let i = 0; i < steps; i++) {
    const t = (dir * 2 * Math.PI * i) / steps;
    const nx = Math.cos(t) / rx;
    const ny = Math.sin(t) / ry;
    const n = Math.hypot(nx, ny);
    out.push([cx + rx * Math.cos(t) + (offset * nx) / n, cy + ry * Math.sin(t) + (offset * ny) / n]);
  }
  return out;
}

function contoursOf(prims, h) {
  const contours = [];
  for (const p of prims) {
    if (p.t === 'line') {
      const len = Math.hypot(p.x2 - p.x1, p.y2 - p.y1);
      if (len < 0.5) contours.push(circleContour(p.x1, p.y1, h));
      else {
        const tx = (p.x2 - p.x1) / len;
        const ty = (p.y2 - p.y1) / len;
        contours.push(strokeContour([{ x: p.x1, y: p.y1, tx, ty }, { x: p.x2, y: p.y2, tx, ty }], h));
      }
    } else if (p.t === 'arc') {
      const sweep = p.a1 - p.a0;
      const n = Math.max(3, Math.ceil(Math.abs(sweep) / 7.5));
      const sign = Math.sign(sweep);
      const path = [];
      for (let i = 0; i <= n; i++) {
        const t = rad(p.a0 + (sweep * i) / n);
        let tx = -p.rx * Math.sin(t) * sign;
        let ty = p.ry * Math.cos(t) * sign;
        const len = Math.hypot(tx, ty);
        tx /= len;
        ty /= len;
        path.push({ x: p.cx + p.rx * Math.cos(t), y: p.cy + p.ry * Math.sin(t), tx, ty });
      }
      contours.push(strokeContour(path, h));
    } else if (p.t === 'ring') {
      contours.push(ellipseContour(p.cx, p.cy, p.rx, p.ry, h, -1));
      if (Math.min(p.rx, p.ry) > h * 1.1) contours.push(ellipseContour(p.cx, p.cy, p.rx, p.ry, -h, 1));
    } else if (p.t === 'dot') {
      contours.push(circleContour(p.x, p.y, h * p.k));
    } else {
      // make sure the polygon winds clockwise
      let area = 0;
      for (let i = 0; i < p.pts.length; i++) {
        const [x1, y1] = p.pts[i];
        const [x2, y2] = p.pts[(i + 1) % p.pts.length];
        area += x1 * y2 - x2 * y1;
      }
      contours.push(area < 0 ? p.pts : [...p.pts].reverse());
    }
  }
  return contours;
}

function buildGlyph(def, h) {
  const side = def.side ?? SIDE;
  const shift = side + h;
  const contours = contoursOf(def.prims, h).map((c) => {
    const pts = [];
    for (const [px, py] of c) {
      const q = [Math.round(px + shift), Math.round(py)];
      const last = pts[pts.length - 1];
      if (!last || last[0] !== q[0] || last[1] !== q[1]) pts.push(q);
    }
    return pts;
  });
  return { advance: Math.round(def.w + 2 * h + 2 * side), contours };
}

// ── TrueType writer ───────────────────────────────────────────────────────────────────────────
class Writer {
  bytes = [];
  u8(v) { this.bytes.push(v & 0xff); return this; }
  u16(v) { return this.u8(v >> 8).u8(v); }
  i16(v) { return this.u16(v < 0 ? v + 0x10000 : v); }
  u32(v) { return this.u16(Math.floor(v / 0x10000)).u16(v % 0x10000); }
  tag(s) { for (const ch of s) this.u8(ch.charCodeAt(0)); return this; }
  pad(n = 4) { while (this.bytes.length % n) this.u8(0); return this; }
  get length() { return this.bytes.length; }
  buffer() { return Buffer.from(this.bytes); }
}

const log2floor = (n) => Math.floor(Math.log2(n));
const checksum = (buf) => {
  let sum = 0;
  for (let i = 0; i < buf.length; i += 4) sum = (sum + buf.readUInt32BE(i)) >>> 0;
  return sum;
};

const KERNING = [
  ['A', 'V', -96], ['A', 'W', -64], ['A', 'T', -92], ['A', 'Y', -96], ['V', 'A', -96], ['W', 'A', -64], ['T', 'A', -92], ['Y', 'A', -96],
  ['L', 'T', -96], ['L', 'V', -86], ['L', 'Y', -96], ['L', 'W', -60], ['F', 'A', -54], ['P', 'A', -62], ['R', 'T', -26], ['R', 'Y', -30],
  ['T', 'a', -82], ['T', 'e', -86], ['T', 'o', -86], ['T', 'r', -58], ['T', 'u', -60], ['T', 'y', -56], ['T', 'i', -10],
  ['V', 'a', -54], ['V', 'e', -54], ['V', 'o', -54], ['Y', 'a', -72], ['Y', 'e', -82], ['Y', 'o', -82],
  ['T', '.', -80], ['T', ',', -80], ['V', '.', -68], ['Y', '.', -76], ['F', '.', -80], ['P', '.', -80], ['r', '.', -58], ['r', ',', -58], ['y', '.', -46],
  ['K', 'O', -34], ['O', 'A', -20], ['A', 'O', -20], ['L', 'O', -36], ['O', 'T', -22], ['T', 'O', -30],
];

export function buildFont(weight, stroke) {
  const h = stroke / 2;
  const k = { s: stroke, h, b: h, t: CAP - h, m: CAP / 2, x: XH - h, a: ASC - h, d: DESC + h, g: stroke * 1.9 };
  const defs = skeletons(k);
  const chars = Object.keys(defs).sort((p, q) => p.codePointAt(0) - q.codePointAt(0));
  const notdef = { advance: 500, contours: contoursOf([L(60, h, 440, h), L(440, h, 440, CAP - h), L(440, CAP - h, 60, CAP - h), L(60, CAP - h, 60, h)], h).map((c) => c.map(([x, y]) => [Math.round(x), Math.round(y)])) };
  const glyphs = [notdef, ...chars.map((ch) => buildGlyph(defs[ch], h))];
  const idOf = new Map(chars.map((ch, i) => [ch, i + 1]));

  // glyf, loca and per-glyph bounds
  const glyf = new Writer();
  const loca = new Writer();
  const bounds = [];
  let maxPoints = 0;
  let maxContours = 0;
  for (const glyph of glyphs) {
    loca.u32(glyf.length);
    const points = glyph.contours.flat();
    if (points.length === 0) {
      bounds.push(null);
      continue;
    }
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    bounds.push(box);
    maxPoints = Math.max(maxPoints, points.length);
    maxContours = Math.max(maxContours, glyph.contours.length);
    glyf.i16(glyph.contours.length);
    for (const v of box) glyf.i16(v);
    let end = -1;
    for (const c of glyph.contours) glyf.u16((end += c.length));
    glyf.u16(0); // no hinting instructions
    points.forEach((_, i) => glyf.u8(i === 0 ? 0x41 : 0x01)); // on-curve; the first flag also says "contours overlap"
    let prev = 0;
    for (const [x] of points) { glyf.i16(x - prev); prev = x; }
    prev = 0;
    for (const [, y] of points) { glyf.i16(y - prev); prev = y; }
    glyf.pad(4);
  }
  loca.u32(glyf.length);

  const drawn = bounds.filter(Boolean);
  const xMin = Math.min(...drawn.map((v) => v[0]));
  const yMin = Math.min(...drawn.map((v) => v[1]));
  const xMax = Math.max(...drawn.map((v) => v[2]));
  const yMax = Math.max(...drawn.map((v) => v[3]));
  const advanceMax = Math.max(...glyphs.map((v) => v.advance));

  const hmtx = new Writer();
  glyphs.forEach((glyph, i) => hmtx.u16(glyph.advance).i16(bounds[i]?.[0] ?? 0));

  const WHEN = 3_850_000_000; // fixed timestamp (seconds since 1904), so the output is reproducible
  const head = new Writer().u16(1).u16(0).u32(0x00010000).u32(0).u32(0x5f0f3cf5).u16(0x0003).u16(UPM);
  head.u32(0).u32(WHEN).u32(0).u32(WHEN);
  head.i16(xMin).i16(yMin).i16(xMax).i16(yMax).u16(0).u16(8).i16(2).i16(1).i16(0);

  const hhea = new Writer().u16(1).u16(0).i16(820).i16(-240).i16(0).u16(advanceMax);
  hhea.i16(Math.min(...drawn.map((v) => v[0]))).i16(0).i16(xMax).i16(1).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).i16(0).u16(glyphs.length);

  const maxp = new Writer().u32(0x00010000).u16(glyphs.length).u16(maxPoints).u16(maxContours).u16(0).u16(0).u16(2).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0).u16(0);

  const codes = chars.map((ch) => ch.codePointAt(0));
  const os2 = new Writer().u16(4).i16(Math.round(glyphs.reduce((s, v) => s + v.advance, 0) / glyphs.length)).u16(weight).u16(5).u16(0);
  for (const v of [650, 600, 0, 75, 650, 600, 0, 350, 50, 260]) os2.i16(v);
  os2.i16(0);
  for (let i = 0; i < 10; i++) os2.u8(0);
  os2.u32(3).u32(0).u32(0).u32(0).tag('NONE').u16(0x00c0).u16(codes[0]).u16(Math.min(0xffff, codes[codes.length - 1]));
  os2.i16(820).i16(-240).i16(0).u16(900).u16(300).u32(1).u32(0).i16(XH).i16(CAP).u16(0).u16(32).u16(2);

  // cmap (format 4): one segment per run of consecutive code points
  const segments = [];
  chars.forEach((ch, i) => {
    const code = ch.codePointAt(0);
    const last = segments[segments.length - 1];
    if (last && code === last.end + 1) last.end = code;
    else segments.push({ start: code, end: code, glyph: i + 1 });
  });
  segments.push({ start: 0xffff, end: 0xffff, glyph: 0 });
  const n = segments.length;
  const search = 2 * 2 ** log2floor(n);
  const sub = new Writer().u16(4).u16(16 + n * 8).u16(0).u16(n * 2).u16(search).u16(log2floor(search / 2)).u16(n * 2 - search);
  for (const s of segments) sub.u16(s.end);
  sub.u16(0);
  for (const s of segments) sub.u16(s.start);
  for (const s of segments) sub.u16((s.start === 0xffff ? 1 : s.glyph - s.start + 0x10000) % 0x10000);
  for (let i = 0; i < n; i++) sub.u16(0);
  const cmap = new Writer().u16(0).u16(1).u16(3).u16(1).u32(12);
  cmap.bytes.push(...sub.bytes);

  const pairs = KERNING.filter(([l, r]) => idOf.has(l) && idOf.has(r))
    .map(([l, r, v]) => [idOf.get(l), idOf.get(r), v])
    .sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const kSearch = 6 * 2 ** log2floor(pairs.length);
  const kern = new Writer().u16(0).u16(1).u16(0).u16(14 + pairs.length * 6).u16(1).u16(pairs.length).u16(kSearch).u16(log2floor(kSearch / 6)).u16(pairs.length * 6 - kSearch);
  for (const [l, r, v] of pairs) kern.u16(l).u16(r).i16(v);

  const style = weight < 400 ? 'Light' : 'Regular';
  const names = [
    [0, 'Drawn for THE SINGULARITY'],
    [1, weight < 400 ? 'Singularity Display Light' : 'Singularity Display'],
    [2, 'Regular'],
    [3, `SingularityDisplay-${style}-1.0`],
    [4, `Singularity Display ${style}`],
    [5, 'Version 1.0'],
    [6, `SingularityDisplay-${style}`],
  ];
  const strings = names.map(([, s]) => Buffer.from(s, 'utf16le').swap16());
  const name = new Writer().u16(0).u16(names.length).u16(6 + names.length * 12);
  let offset = 0;
  names.forEach(([id], i) => {
    name.u16(3).u16(1).u16(0x0409).u16(id).u16(strings[i].length).u16(offset);
    offset += strings[i].length;
  });
  for (const s of strings) name.bytes.push(...s);

  const post = new Writer().u32(0x00030000).u32(0).i16(-100).i16(50).u32(0).u32(0).u32(0).u32(0).u32(0);

  const tables = [['OS/2', os2], ['cmap', cmap], ['glyf', glyf], ['head', head], ['hhea', hhea], ['hmtx', hmtx], ['kern', kern], ['loca', loca], ['maxp', maxp], ['name', name], ['post', post]];
  const dirSearch = 16 * 2 ** log2floor(tables.length);
  const directory = new Writer().u32(0x00010000).u16(tables.length).u16(dirSearch).u16(log2floor(tables.length)).u16(tables.length * 16 - dirSearch);
  let at = 12 + tables.length * 16;
  const bodies = [];
  let headAt = 0;
  for (const [tag, w] of tables) {
    const length = w.length;
    const body = w.pad(4).buffer();
    if (tag === 'head') headAt = at;
    directory.tag(tag).u32(checksum(body)).u32(at).u32(length);
    bodies.push(body);
    at += body.length;
  }
  const font = Buffer.concat([directory.buffer(), ...bodies]);
  font.writeUInt32BE((0xb1b0afba - checksum(font)) >>> 0, headAt + 8);
  return font;
}

const out = fileURLToPath(new URL('../src/assets/fonts/', import.meta.url));
mkdirSync(out, { recursive: true });
for (const [weight, stroke] of [[300, 52], [500, 78]]) {
  const font = buildFont(weight, stroke);
  writeFileSync(`${out}singularity-${weight}.ttf`, font);
  console.log(`singularity-${weight}.ttf  ${(font.length / 1024).toFixed(1)} kB`);
}
