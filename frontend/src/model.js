export const scales = { mm: 0.001, cm: 0.01, m: 1, in: 0.0254, ft: 0.3048 };
export const length = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
export const round = (n) => Math.round(n * 1e6) / 1e6;
export const angle = (w) => Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]);
export const height = (p, w) => w.height ?? p.height;
export const thickness = (p, w) => w.thickness ?? p.thickness;
export function bounds(walls) {
  const pts = walls.flatMap((w) => [w.a, w.b]);
  const x = pts.map((a) => a[0]),
    y = pts.map((a) => a[1]);
  const x0 = Math.min(...x),
    y0 = Math.min(...y),
    dx = Math.max(...x) - x0,
    dy = Math.max(...y) - y0;
  return { x0, y0, dx, dy, cx: x0 + dx / 2, cy: y0 + dy / 2 };
}
export function rolesFor(raw) {
  const names = [...new Set(raw.segments.map((s) => s.layer))];
  return Object.fromEntries(
    names.map((l) => [
      l,
      /door|drs/i.test(l)
        ? 'door'
        : /wind|glaz|\bwin\b/i.test(l)
          ? 'window'
          : /wall|partition|masonry/i.test(l) || names.length === 1
            ? 'wall'
            : 'ignore',
    ]),
  );
}
const range = (n, min, max) => Number.isFinite(n) && n >= min && n <= max;
const point = (a) => Array.isArray(a) && a.length === 2 && a.every((n) => range(n, -10000, 10000));
const dimensions = (h, t) => range(h, 0.1, 30) && range(t, 0.025, 2);
export function validateWall(p, w) {
  if (!point(w.a) || !point(w.b) || length(w) < 0.05 || length(w) > 1000)
    throw Error('Wall length must be 50 mm to 1 km. Check drawing units.');
  if (!dimensions(height(p, w), thickness(p, w)))
    throw Error('Height must be 100–30,000 mm and thickness 25–2,000 mm.');
  if (!Array.isArray(w.cuts) || w.cuts.length > 50) throw Error('Limit of 50 openings per wall.');
  let end = 0;
  for (const c of [...w.cuts].sort((a, b) => a.start - b.start)) {
    if (
      !['door', 'window'].includes(c.kind) ||
      !range(c.width, 0.1, 100) ||
      !range(c.sill, 0, 30) ||
      !range(c.height, 0.1, 30) ||
      !range(c.start, 0, length(w)) ||
      c.start + c.width > length(w) + 1e-6 ||
      c.sill + c.height > height(p, w) + 1e-6 ||
      (c.kind === 'door' && c.sill !== 0)
    )
      throw Error('Opening must fit the wall. Check offset, width, sill and height.');
    if (c.start < end - 1e-6) throw Error('Openings overlap. Adjust the offset or width.');
    end = c.start + c.width;
  }
  if (w.cuts.length && !solids(p, w).length)
    throw Error('Opening removes the entire wall. Leave a jamb or lintel.');
}
export function checked(p) {
  if (
    p?.version !== 1 ||
    typeof p.name !== 'string' ||
    p.name.length > 255 ||
    typeof p.unit !== 'string' ||
    !Object.hasOwn(scales, p.unit) ||
    !range(p.factor, 0.00001, 100000) ||
    !dimensions(p.height, p.thickness) ||
    !['floor', 'frames'].every((k) => typeof p[k] === 'boolean') ||
    !Array.isArray(p.notes) ||
    p.notes.some((n) => typeof n !== 'string') ||
    !Array.isArray(p.walls) ||
    !p.walls.length ||
    p.walls.length > 1000 ||
    p.walls.reduce((n, w) => n + (w?.cuts?.length ?? 501), 0) > 500
  )
    throw Error('Invalid project or limit reached (1–1,000 walls and up to 500 openings).');
  for (const w of p.walls) {
    if (typeof w.layer !== 'string' || w.layer.length > 255) throw Error('Invalid layer.');
    validateWall(p, w);
  }
  const extent = bounds(p.walls);
  if (Math.max(extent.dx, extent.dy) > 1000)
    throw Error('Drawing exceeds 1 km. Check the scale or isolate one plan.');
  return p;
}
function project(w, q) {
  const a = angle(w),
    x = q[0] - w.a[0],
    y = q[1] - w.a[1];
  return [x * Math.cos(a) + y * Math.sin(a), Math.abs(y * Math.cos(a) - x * Math.sin(a))];
}
export function convert(raw, name, unit, roles, factor = 1) {
  if (!Object.hasOwn(scales, unit) || !range(factor, 0.00001, 100000))
    throw Error('Select units and a positive scale factor.');
  const walls = raw.segments.filter((s) => roles[s.layer] === 'wall');
  if (!walls.length) throw Error('Assign at least one layer to Walls.');
  if (walls.length > 1000) throw Error('Use at most 1,000 wall segments. Isolate one storey.');
  const { x0, y0 } = bounds(walls),
    k = scales[unit] * factor;
  const local = ([x, y]) => [round((x - x0) * k), round((y - y0) * k)];
  const p = {
    version: 1,
    name,
    unit,
    factor,
    height: 3,
    thickness: 0.2,
    floor: false,
    frames: true,
    notes: [...raw.notes],
    walls: [],
  };
  const seen = new Set();
  let duplicates = 0,
    missed = 0;
  const examples = [];
  function miss(marker, a) {
    missed++;
    if (missed <= 4)
      examples.push(marker.layer + ' at (' + a.map((n) => Math.round(n * 1000)).join(', ') + ') mm');
  }
  for (const w of walls) {
    const a = local(w.a),
      b = local(w.b),
      key = [a.join(','), b.join(',')].sort().join('/');
    if (seen.has(key)) {
      duplicates++;
      continue;
    }
    seen.add(key);
    p.walls.push({ a, b, layer: w.layer, cuts: [] });
  }
  checked(p);
  const markers = raw.segments.filter((s) => ['door', 'window'].includes(roles[s.layer]));
  if (markers.length > 500) throw Error('Use at most 500 door and window markers.');
  for (const marker of markers) {
    const kind = roles[marker.layer],
      a = local(marker.a),
      b = local(marker.b);
    let best = null;
    for (const w of p.walls) {
      const [x, d] = project(w, a),
        [y, e] = project(w, b);
      if (
        Math.max(d, e) > 0.05 ||
        Math.min(x, y) < -0.000001 ||
        Math.max(x, y) > length(w) + 0.000001 ||
        Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1]) - Math.abs(x - y)) > 0.001
      )
        continue;
      if (!best || d + e < best.score)
        best = {
          w,
          score: d + e,
          start: round(Math.max(0, Math.min(x, y))),
          width: round(Math.abs(x - y)),
        };
    }
    if (!best) {
      miss(marker, a);
      continue;
    }
    const { w, start, width } = best;
    w.cuts.push({
      kind,
      start,
      width,
      sill: kind === 'door' ? 0 : 0.9,
      height: kind === 'door' ? 2.1 : 1.3,
    });
    try {
      validateWall(p, w);
    } catch {
      w.cuts.pop();
      miss(marker, a);
    }
  }
  if (duplicates) p.notes.push(duplicates + ' duplicate walls removed');
  if (missed)
    p.notes.push(
      missed + ' unplaced openings. Check alignment and overlap near ' + examples.join(' / '),
    );
  return checked(p);
}
// Decompose into full-depth piers, sills and lintels. Each span is in local metres.
export function solids(p, w) {
  const result = [],
    h = height(p, w);
  let x = 0;
  function span(a, b, lo, hi) {
    if (b - a > 1e-6 && hi - lo > 1e-6) result.push({ a, b, lo, hi });
  }
  for (const c of [...w.cuts].sort((a, b) => a.start - b.start)) {
    span(x, c.start, 0, h);
    x = c.start + c.width;
    span(c.start, x, 0, c.sill);
    span(c.start, x, c.sill + c.height, h);
  }
  span(x, length(w), 0, h);
  return result;
}
