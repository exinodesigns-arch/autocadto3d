import { chromium } from 'playwright';
import validator from 'gltf-validator';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { app } from '../backend/server.js';

const out = resolve('test-output');
await mkdir(out, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
});
const server = app.listen(0, '127.0.0.1');
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 780 } });
  const errors = [];
  page.on('pageerror', (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.setDefaultTimeout(20000);
  const button = (name) => page.getByRole('button', { name, exact: true });
  const click = (name) => button(name).click();
  const input = (label) => page.getByRole('spinbutton', { name: label, exact: true });
  async function download(action, file) {
    const event = page.waitForEvent('download');
    await click(action);
    const dl = await event;
    await dl.saveAs(out + '/' + file);
    return readFile(out + '/' + file);
  }
  async function glb(file, count) {
    const buf = await download('Export GLB', file);
    assert.equal(buf.toString('ascii', 0, 4), 'glTF');
    const report = await validator.validateBytes(new Uint8Array(buf));
    console.log(
      file,
      'validation',
      report.issues.numErrors,
      'errors,',
      report.issues.numWarnings,
      'warnings',
    );
    assert.equal(report.issues.numErrors, 0, JSON.stringify(report.issues.messages.slice(0, 4)));
    const gltf = JSON.parse(buf.toString('utf8', 20, 20 + buf.readUInt32LE(12)));
    assert.equal(gltf.nodes.filter((n) => n.name?.startsWith('Wall ')).length, count);
    assert.ok(!gltf.cameras);
  }
  async function upload(path) {
    await click('Import DXF');
    await page.locator('input[type=file]').setInputFiles(path);
  }
  await page.goto(pathToFileURL(resolve('frontend/build/index.html')).href);
  await page.locator('canvas').waitFor();
  await glb('Courtyard.glb', 10);
  const canvas = page.locator('canvas');
  const before = await canvas.screenshot();
  await click('Zoom in');
  assert.ok(!(await canvas.screenshot()).equals(before), 'Zoom should change the render');
  await click('Fit view');
  const box = await canvas.boundingBox();
  await page.mouse.move(box.x + 235, box.y + 270);
  await page.mouse.down();
  await page.mouse.move(box.x + 305, box.y + 280, { steps: 3 });
  await page.mouse.up();
  assert.ok(!(await canvas.screenshot()).equals(before), 'Orbit should change the render');
  await click('Fit view');
  console.log('Checking offline DXF worker');
  await upload('samples/Garden-Studio.dxf');
  await click('Create model');
  await page.getByText('7 walls', { exact: false }).first().waitFor();
  await glb('Garden-Studio.glb', 7);
  await click('2D Plan');
  await page.locator('.segment').first().locator('rect').first().click({ force: true });
  await input('Height').fill('3300');
  await click('Apply changes');
  await click('Add opening');
  await input('Offset').fill('900');
  await input('Width').fill('850');
  const confirm = page.getByRole('dialog').getByRole('button', { name: 'Add opening' });
  await confirm.click();
  await page.getByText(/openings overlap/i).waitFor();
  await input('Offset').fill('4650');
  await confirm.click();
  await click('Undo');
  await click('Redo');
  const project = JSON.parse(await download('Save project JSON', 'edited.json'));
  assert.equal(project.walls[0].height, 3.3);
  assert.equal(project.walls[0].cuts.length, 3);
  await upload(out + '/edited.json');
  await page.getByText('Opened Garden-Studio.dxf', { exact: true }).waitFor();
  await glb('Edited.glb', 7);
  console.log('Checking local server');
  let api = false;
  page.on('response', (r) => {
    if (r.url().endsWith('/api/dxf') && r.ok()) api = true;
  });
  await page.goto('http://127.0.0.1:' + server.address().port);
  await upload('samples/Courtyard.dxf');
  await page.getByText('Calibrate using the longest wall').click();
  await page.locator('[name=known]').fill('13200');
  await click('Calibrate');
  await page.getByText(/Longest wall 13.200 m/).waitFor();
  await input('Scale multiplier').fill('1');
  await page.getByLabel('A-WINDOW').selectOption('ignore');
  await page.getByText(/6 openings · Longest wall/).waitFor();
  await page.getByLabel('A-WINDOW').selectOption('window');
  await click('Create model');
  assert.ok(api);
  await input('Height').fill('3150');
  await input('Height').press('Enter');
  assert.equal(await input('Height').inputValue(), '3150');
  await click('Draw wall');
  const rect = await page.locator('.plan').boundingBox();
  for (const offset of [330, 440]) await page.mouse.click(rect.x + offset, rect.y + 340);
  await click('Delete wall');
  await click('Undo');
  const check = JSON.parse(await download('Save project JSON', 'draw.json'));
  assert.equal(check.walls.length, 11);
  assert.equal(check.height, 3.15);
  await page.setViewportSize({ width: 390, height: 844 });
  await click('Hide properties');
  await click('3D Model');
  await page.locator('canvas').waitFor();
  await click('Show properties');
  await page.getByText('Model elements').waitFor();
  assert.deepEqual(errors, []);
  console.log('Browser checks passed');
} finally {
  await browser.close();
  server.close();
}
