import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseDrawing } from '../backend/parse.js';
import { angle, bounds, checked, convert, length, rolesFor, solids } from '../frontend/src/model.js';
import { model } from '../frontend/src/scene.js';
import { Box3, Vector3 } from 'three';

const read = (name) => readFileSync('samples/' + name + '.dxf', 'utf8');
function sample(name = 'Courtyard') {
  const raw = parseDrawing(read(name));
  return convert(raw, name, raw.unit, rolesFor(raw));
}
const line = (a, b, layer = 'Walls') => ({ a, b, layer });
function from(segments, unit = 'm', factor = 1) {
  const raw = { segments, notes: [] };
  return convert(raw, 'Test', unit, rolesFor(raw), factor);
}
test('closed LWPOLYLINE, partitions and markers in millimetres', () => {
  const p = sample();
  assert.equal(p.walls.length, 10);
  assert.equal(p.unit, 'mm');
  const cuts = p.walls.flatMap((w) => w.cuts);
  assert.equal(cuts.filter((c) => c.kind === 'window').length, 9);
  assert.equal(cuts.filter((c) => c.kind === 'door').length, 6);
  assert.equal(length(p.walls[3]), 9);
  assert.deepEqual(p.notes, []);
});
test('feet to metres and concave footprint', () => {
  const p = sample('Garden-Studio');
  assert.equal(p.unit, 'ft');
  assert.equal(p.walls.length, 7);
  assert.equal(bounds(p.walls).dx, 7.3152);
  assert.equal(p.walls[0].cuts[0].width, 0.9144);
  assert.equal(p.floor, false);
});
test('INSUNITS missing requires explicit choice', () => {
  const raw = parseDrawing(read('Courtyard').replace('$INSUNITS', '$OTHER'));
  assert.equal(raw.unit, null);
  assert.throws(() => convert(raw, 'unitless', null, rolesFor(raw)), /units/);
});
test('custom multiplier, local origin and duplicate reversal', () => {
  const p = from([line([10001, 20002], [10004, 20006]), line([10004, 20006], [10001, 20002])], 'in', 10);
  assert.equal(p.walls.length, 1);
  assert.equal(length(p.walls[0]), 1.27);
  assert.deepEqual(p.walls[0].a, [0, 0]);
  assert.match(p.notes[0], /duplicate/);
});
test('diagonal geometry and reversed opening endpoints', () => {
  const p = from([line([0, 0], [3, 4]), line([1.8, 2.4], [1.2, 1.6], 'Door')]);
  assert.equal(angle(p.walls[0]), Math.atan2(4, 3));
  assert.equal(p.walls[0].cuts[0].start, 2);
  assert.equal(p.walls[0].cuts[0].width, 1);
  const size = new Box3().setFromObject(model(p), true).getSize(new Vector3());
  assert.ok(Math.abs(size.x - 3.16) < 1e-5 && Math.abs(size.z - 4.12) < 1e-5);
});
test('actual void area excludes doors and glazing', () => {
  const p = sample(),
    w = p.walls[0];
  const area = solids(p, w).reduce((a, r) => a + (r.b - r.a) * (r.hi - r.lo), 0);
  assert.ok(Math.abs(area - (12 * 3 - 1.2 * 2.1 - 5.4 * 1.3)) < 1e-7);
  assert.ok(!solids(p, w).some((r) => r.a < 6 && r.b > 6 && r.lo < 2.1));
});
test('out of bounds, overlapping openings and non-finite dimensions rejected', () => {
  const p = sample(),
    w = p.walls[0];
  assert.throws(() => checked({ ...p, height: 2 }), /fit/);
  assert.throws(() => checked({ ...p, height: NaN }));
  w.cuts.push({ ...w.cuts[0] });
  assert.throws(() => checked(p), /overlap/);
  w.cuts.at(-1).start = 12;
  assert.throws(() => checked(p), /fit/);
});
test('independent wall height overrides default', () => {
  const p = sample();
  p.walls[0].height = 3.65;
  p.height = 3.15;
  assert.equal(Math.max(...solids(p, p.walls[0]).map((s) => s.hi)), 3.65);
  assert.equal(Math.max(...solids(p, p.walls[1]).map((s) => s.hi)), 3.15);
});
test('offset and overlapping markers generate warnings, ignored layers excluded', () => {
  const p = from([
    line([0, 0], [9, 0]),
    line([1, 0.1], [2, 0.1], 'Door'),
    line([3, 0], [5, 0], 'Door'),
    line([4, 0], [6, 0], 'Window'),
    line([0, 0], [0, 9], 'Furniture'),
  ]);
  assert.equal(p.walls.length, 1);
  assert.equal(p.walls[0].cuts.length, 1);
  assert.match(p.notes[0], /^2 unplaced/);
});
test('legacy POLYLINE shape, curved edges and paper space', () => {
  const d = [
    '0',
    'SECTION',
    2,
    'ENTITIES',
    0,
    'POLYLINE',
    8,
    'WALL',
    66,
    1,
    70,
    1,
    0,
    'VERTEX',
    10,
    0,
    20,
    0,
    42,
    1,
    0,
    'VERTEX',
    10,
    5,
    20,
    0,
    0,
    'VERTEX',
    10,
    5,
    20,
    5,
    0,
    'SEQEND',
    0,
    'LINE',
    67,
    1,
    10,
    0,
    20,
    0,
    11,
    9,
    21,
    9,
    0,
    'ENDSEC',
    0,
    'EOF',
  ];
  const raw = parseDrawing(d.join('\n'));
  assert.equal(raw.segments.length, 2);
  assert.equal(raw.notes.length, 2);
});
test('reject invalid DXF, binary, empty and excessive drawings', () => {
  for (const data of ['AC1032\0', '0\nEOF', '0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF'])
    assert.throws(() => parseDrawing(data));
  assert.throws(() => from(Array(1001).fill(line([1, 0], [2, 0]))), /1,000/);
  assert.throws(() => from([line([0, 0], [2, 0])], 'mm'), /length/);
});
test('corrupt declared vertex count rejected before parsing', () => {
  assert.throws(
    () => parseDrawing(read('Courtyard').replace('90\n4\n70', '90\n999999999\n70')),
    /vertices/,
  );
});
test('JSON cannot bypass checks for scale, units and wall dimensions', () => {
  const p = sample();
  for (const patch of [{ unit: ['mm'] }, { factor: 0 }, { factor: {} }, { walls: [{}] }, { walls: [] }])
    assert.throws(() => checked({ ...p, ...patch }));
});
