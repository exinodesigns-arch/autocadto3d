import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { app } from '../backend/server.js';
import { maxBytes } from '../backend/parse.js';
let url, server;
before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  url = 'http://127.0.0.1:' + server.address().port;
});
after(() => server.close());
function send(file, data, headers = {}) {
  const body = new FormData();
  body.append('file', new Blob([data]), file);
  return fetch(url + '/api/dxf', { method: 'POST', body, headers });
}
test('local health endpoint', async () => {
  assert.deepEqual(await (await fetch(url + '/api/health')).json(), { ok: true });
});
test('multipart upload returns source coordinates and units', async () => {
  const r = await send('sample.DXF', readFileSync('samples/Courtyard.dxf'));
  assert.equal(r.status, 200);
  const data = await r.json();
  assert.equal(data.segments.length, 25);
  assert.equal(data.unit, 'mm');
});
test('reject DWG, malformed, oversized and cross-origin uploads', async () => {
  assert.equal((await send('bad.dwg', 'binary')).status, 400);
  assert.equal((await send('bad.dxf', 'malformed')).status, 422);
  assert.equal((await send('bad.dxf', Buffer.alloc(maxBytes + 1))).status, 413);
  assert.equal((await send('bad.dxf', 'hello', { Origin: 'https://other.invalid' })).status, 403);
});
test('missing file field is rejected', async () => {
  assert.equal((await fetch(url + '/api/dxf', { method: 'POST' })).status, 400);
});
