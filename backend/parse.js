import DxfParser from 'dxf-parser';

export const maxBytes = 5 * 1024 * 1024;

export function parseDrawing(text) {
  if (
    typeof text !== 'string' ||
    text.length > maxBytes ||
    text.includes('\0') ||
    !/\bENTITIES\s/i.test(text) ||
    !/\bEOF\s*$/.test(text)
  )
    throw Error('Use a complete ASCII DXF up to 5 MB. Convert DWG and binary DXF first.');
  // A corrupt LWPOLYLINE count can otherwise cause excessive allocations.
  const rows = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  let poly = false;
  for (let i = 0; i < rows.length - 1; i += 2) {
    if (Number(rows[i]) === 0) poly = rows[i + 1].trim() === 'LWPOLYLINE';
    if (poly && Number(rows[i]) === 90 && !(Number(rows[i + 1]) <= 10000))
      throw Error('Reduce the polyline to 10,000 vertices.');
  }
  let drawing;
  try {
    drawing = new DxfParser().parseSync(text.replace(/^\uFEFF/, ''));
  } catch {
    throw Error('Cannot read DXF. Export the plan again as an ASCII DXF.');
  }
  const segments = [],
    skipped = new Map();
  function skip(what) {
    skipped.set(what, (skipped.get(what) || 0) + 1);
  }
  for (const e of drawing?.entities || []) {
    if (e.inPaperSpace) {
      skip('paper space');
      continue;
    }
    if (!['LINE', 'LWPOLYLINE', 'POLYLINE'].includes(e.type)) {
      skip(e.type);
      continue;
    }
    const v = e.vertices || [];
    if (
      e.is3dPolygonMesh ||
      e.isPolyfaceMesh ||
      e.includesCurveFitVertices ||
      e.includesSplineFitVertices ||
      (e.extrusionDirectionZ ?? e.extrusionDirection?.z ?? 1) !== 1 ||
      v.length < 2
    ) {
      skip('unsupported polyline or direction');
      continue;
    }
    if (e.elevation || v.some((p) => p.z)) skip('elevations flattened');
    for (let i = 0; i < v.length - 1 + Number(!!e.shape); i++) {
      const a = v[i],
        b = v[(i + 1) % v.length];
      if (a.bulge) {
        skip('curved edges');
        continue;
      }
      if (![a.x, a.y, b.x, b.y].every(Number.isFinite) || (a.x === b.x && a.y === b.y)) {
        skip('invalid edges');
        continue;
      }
      const layer = String(e.layer || '0');
      if (layer.length > 255 || segments.length >= 10000)
        throw Error('Simplify to 10,000 segments and short layer names.');
      segments.push({ layer, a: [a.x, a.y], b: [b.x, b.y] });
    }
  }
  if (!segments.length)
    throw Error('No usable lines. Explode blocks and export straight model-space centrelines.');
  if (new Set(segments.map((s) => s.layer)).size > 250) throw Error('Reduce to 250 layers or fewer.');
  const unit = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm' }[drawing.header?.$INSUNITS] || null;
  return { segments, unit, notes: [...skipped].map(([k, n]) => n + ' × ' + k) };
}
