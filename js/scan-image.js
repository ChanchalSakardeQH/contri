// Prepares a bill photo for reading: finds the paper, straightens it, evens out the light and softens dotted print.
// Works on plain arrays, so it runs in a browser, in the Android app and in tests.

// size: width to read at. soft: how much to blur. ink: true fades coloured stamps such as PAID.
export function prepareBill({ data, width: W, height: H }, { size = 1000, soft = 1, ink = false } = {}) {
  const gray = new Uint8ClampedArray(W * H);
  for (let i = 0, p = 0; i < gray.length; i++, p += 4) gray[i] = ink ? Math.max(data[p], data[p + 1], data[p + 2]) : (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8;
  const quad = findPaper(data, W, H) ?? [[0, 0], [W - 1, 0], [W - 1, H - 1], [0, H - 1]];
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let w = (d(quad[0], quad[1]) + d(quad[3], quad[2])) / 2, h = (d(quad[0], quad[3]) + d(quad[1], quad[2])) / 2;
  const k = Math.min(size / w, 2.2, 3200 / h); w = Math.round(w * k); h = Math.round(h * k);
  const flat = warp(gray, W, H, quad, w, h);
  const light = box(flat, w, h, Math.round(w / 34));
  for (let i = 0; i < flat.length; i++) flat[i] = Math.min(255, flat[i] / Math.max(light[i], 1) * 225);
  const r = Math.max(1, Math.round(w / 1000 * soft));
  return { data: box(box(flat, w, h, r), w, h, r), width: w, height: h };
}

// The largest bright, colourless patch. Returns its corners (clockwise from top left), or null if it doesn't look like paper.
export function findPaper(data, W, H) {
  const s = Math.max(1, Math.ceil(Math.max(W, H) / 420)), w = Math.floor(W / s), h = Math.floor(H / s), v = new Uint8Array(w * h), hist = new Array(256).fill(0);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let R = 0, G = 0, B = 0, n = 0;
    for (let j = 0; j < s; j += 2) for (let i = 0; i < s; i += 2) { const p = ((y * s + j) * W + x * s + i) * 4; R += data[p]; G += data[p + 1]; B += data[p + 2]; n++; }
    R /= n; G /= n; B /= n; const hi = Math.max(R, G, B), lo = Math.min(R, G, B), q = Math.round(lo * (1 - 0.5 * (hi - lo) / Math.max(hi, 1)));
    v[y * w + x] = q; hist[q]++;
  }
  // Otsu: the brightness that best separates paper from background
  let all = 0, sum = 0, best = 0, T = 128, nb = 0, sb = 0; for (let i = 0; i < 256; i++) { all += hist[i]; sum += i * hist[i]; }
  for (let i = 0; i < 256; i++) { nb += hist[i]; sb += i * hist[i]; const nf = all - nb; if (!nb || !nf) continue; const m = sb / nb - (sum - sb) / nf, q = nb * nf * m * m; if (q > best) { best = q; T = i; } }
  const seen = new Uint8Array(w * h); let top = null;
  for (let i = 0; i < seen.length; i++) {
    if (seen[i] || v[i] <= T) continue;
    const st = [i]; seen[i] = 1; const c = { n: 0, a: [1e9], b: [-1e9], c: [-1e9], d: [1e9] };
    while (st.length) {
      const q = st.pop(), x = q % w, y = (q - x) / w; c.n++;
      if (x + y < c.a[0]) c.a = [x + y, x, y]; if (x - y > c.b[0]) c.b = [x - y, x, y]; if (x + y > c.c[0]) c.c = [x + y, x, y]; if (x - y < c.d[0]) c.d = [x - y, x, y];
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) if (nx >= 0 && ny >= 0 && nx < w && ny < h) { const z = ny * w + nx; if (!seen[z] && v[z] > T) { seen[z] = 1; st.push(z); } }
    }
    if (!top || c.n > top.n) top = c;
  }
  if (!top || top.n < w * h * 0.1) return null;
  const q = [top.a, top.b, top.c, top.d].map(p => [p[1], p[2]]);
  let area = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; area += a[0] * b[1] - b[0] * a[1]; } area = Math.abs(area) / 2;
  if (area < w * h * 0.12 || top.n / area < 0.7 || top.n / area > 1.25) return null;
  const cx = q.reduce((a, p) => a + p[0], 0) / 4, cy = q.reduce((a, p) => a + p[1], 0) / 4;
  return q.map(([x, y]) => [(cx + (x - cx) * 0.985 + 0.5) * s, (cy + (y - cy) * 0.99 + 0.5) * s]);
}

function warp(g, W, H, q, w, h) {
  // Square to quadrilateral mapping
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q, dx1 = x1 - x2, dx2 = x3 - x2, sx = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, sy = y0 - y1 + y2 - y3, den = dx1 * dy2 - dx2 * dy1;
  const G = (sx * dy2 - dx2 * sy) / den, J = (dx1 * sy - sx * dy1) / den, a = x1 - x0 + G * x1, b = x3 - x0 + J * x3, d = y1 - y0 + G * y1, e = y3 - y0 + J * y3, out = new Uint8ClampedArray(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w, v = (y + 0.5) / h, z = G * u + J * v + 1, X = Math.min(Math.max((a * u + b * v + x0) / z, 0), W - 1.001), Y = Math.min(Math.max((d * u + e * v + y0) / z, 0), H - 1.001);
    const i = X | 0, j = Y | 0, p = X - i, r = Y - j, o = j * W + i;
    out[y * w + x] = (g[o] * (1 - p) + g[o + 1] * p) * (1 - r) + (g[o + W] * (1 - p) + g[o + W + 1] * p) * r;
  }
  return out;
}

function box(g, w, h, r) {
  const t = new Float32Array(w * h), out = new Uint8ClampedArray(w * h), n = 2 * r + 1;
  for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x <= r; x++) s += g[o + Math.min(Math.max(x, 0), w - 1)]; for (let x = 0; x < w; x++) { t[o + x] = s / n; s += g[o + Math.min(x + r + 1, w - 1)] - g[o + Math.max(x - r, 0)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(Math.max(y, 0), h - 1) * w + x]; for (let y = 0; y < h; y++) { out[y * w + x] = s / n; s += t[Math.min(y + r + 1, h - 1) * w + x] - t[Math.max(y - r, 0) * w + x]; } }
  return out;
}
