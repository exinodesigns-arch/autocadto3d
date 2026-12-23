import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { angle, bounds, height, length, solids, thickness } from './model.js';

function dispose(root) {
  const materials = new Set(),
    geometry = new Set();
  root.traverse((m) => {
    if (m.geometry) geometry.add(m.geometry);
    if (m.material) materials.add(m.material);
  });
  for (const g of geometry) g.dispose();
  for (const m of materials) {
    m.map?.dispose();
    m.dispose();
  }
}

function oak() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d');
  let seed = 51;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  c.fillStyle = '#ab8c6b';
  c.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < 1024; y += 64) {
    const shift = Math.floor(rand() * 512);
    for (let x = -shift; x < 1024; x += 512) {
      c.fillStyle = 'hsl(33 42% ' + (72 + rand() * 10) + '%)';
      c.fillRect(x, y, 511, 63);
      for (let i = 0; i < 260; i++) {
        c.fillStyle = rand() > 0.5 ? '#79573412' : '#ffffff1c';
        c.fillRect(x + rand() * 440, y + rand() * 64, rand() * 72, 1);
      }
    }
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

// Offset the two long faces to meet the adjacent wall at a shared corner.
function mitres(p) {
  const joints = new Map();
  const offsets = p.walls.map(() => [0, 0]);
  p.walls.forEach((w, i) =>
    [w.a, w.b].forEach((pt, end) => {
      const key = pt.join(',');
      if (!joints.has(key)) joints.set(key, []);
      joints.get(key).push({ i, end, dir: angle(w) + Math.PI * end, t: thickness(p, w) });
    }),
  );
  for (const pair of joints.values()) {
    if (pair.length !== 2) continue;
    pair.forEach((a, k) => {
      const b = pair[1 - k],
        delta = b.dir - a.dir;
      if (Math.abs(Math.sin(delta)) < 0.35) return;
      const shift = (b.t + a.t * Math.cos(delta)) / Math.sin(delta) / 2;
      if (Math.abs(shift) < length(p.walls[a.i]) * 0.4) offsets[a.i][a.end] = shift;
    });
  }
  return offsets;
}
export function model(p, selected = -1) {
  const root = new T.Group(),
    b = bounds(p.walls);
  root.name = 'Exino | ' + p.name;
  const mat = (name, color, options = {}) =>
    new T.MeshStandardMaterial({ name, color, roughness: 0.8, ...options });
  const plaster = mat('Plaster', 0xffffff, { vertexColors: true });
  const graphite = mat('Graphite', 0x344350, { metalness: 0.18, roughness: 0.4 });
  const glass = mat('Glass', 0x7fb8c9, {
    transparent: true,
    opacity: 0.46,
    roughness: 0.16,
    depthWrite: false,
  });
  const offsets = mitres(p);
  const cube = new T.BoxGeometry();
  function box(parent, name, material, x, y, z, dx, dy, dz, geometry = cube) {
    const m = new T.Mesh(geometry, material);
    m.name = name;
    m.position.set(x, y, z);
    m.scale.set(dx, dy, dz);
    m.castShadow = material !== glass;
    m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  p.walls.forEach((w, i) => {
    const group = new T.Group(),
      t = thickness(p, w),
      h = height(p, w),
      len = length(w);
    group.name = 'Wall ' + String(i + 1).padStart(2, '0') + ' | ' + w.layer;
    group.userData = { wall: i, length_m: len, height_m: h, thickness_m: t, openings: w.cuts };
    group.rotation.y = angle(w);
    group.position.set(w.a[0] - b.cx, 0, b.cy - w.a[1]);
    root.add(group);
    for (const { a, b: right, lo, hi } of solids(p, w)) {
      const g = new T.BoxGeometry(right - a, hi - lo, t);
      const pos = g.attributes.position,
        normal = g.attributes.normal,
        colors = [];
      const shift = offsets[i];
      for (let n = 0; n < pos.count; n++) {
        const start = pos.getX(n) < 0;
        const adjust = start ? (a === 0 ? shift[0] : 0) : right === len ? shift[1] : 0;
        if (Math.abs(adjust) < right - a) pos.setX(n, pos.getX(n) - Math.sign(pos.getZ(n)) * adjust);
        const cap = normal.getY(n) > 0.9 && Math.abs(hi - h) < 1e-6;
        const col = i === selected ? (cap ? 0x075ac7 : 0x75bcff) : cap ? 0x465363 : 0xfaf8f1;
        const tint = new T.Color(col);
        if (lo === 0 && pos.getY(n) < 0) tint.multiplyScalar(0.83);
        colors.push(...tint.toArray());
      }
      g.computeVertexNormals();
      g.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
      box(
        group,
        lo > 0 ? 'Lintel' : hi < h ? 'Sill' : 'Pier',
        plaster,
        (a + right) / 2,
        (hi + lo) / 2,
        0,
        1,
        1,
        1,
        g,
      );
    }
    if (!p.frames) return;
    for (const c of w.cuts) {
      const { width: d, height: v, start: x, sill: s } = c,
        mid = x + d / 2,
        bar = Math.min(0.045, d / 5, v / 5);
      const depth = Math.min(t, 0.09);
      const frame = (X, Y, W, H) => box(group, 'Frame', graphite, X, Y, 0, W, H, depth);
      for (const edge of [x + bar / 2, x + d - bar / 2]) frame(edge, s + v / 2, bar, v);
      frame(mid, s + v - bar / 2, d - 2 * bar, bar);
      if (c.kind === 'window') {
        frame(mid, s + bar / 2, d - 2 * bar, bar);
        const count = Math.min(8, Math.ceil(d / 1.25));
        for (let j = 1; j < count; j++) frame(x + (j * d) / count, s + v / 2, bar, v - 2 * bar);
        box(group, 'Glazing', glass, mid, s + v / 2, 0, d - 2 * bar, v - 2 * bar, 0.012);
      }
    }
  });
  if (p.floor) {
    const extra = Math.max(...p.walls.map((w) => thickness(p, w))) + 0.06;
    const x = b.dx + extra,
      z = b.dy + extra,
      map = oak();
    map.repeat.set(x / 3.6, z / 3.6);
    box(root, 'Rectangular slab', mat('Slab', 0xb4b4b2), 0, -0.085, 0, x, 0.15, z);
    box(root, 'Oak floor', mat('Oak', 0xffffff, { map }), 0, -0.005, 0, x, 0.01, z);
  }
  return root;
}

export async function exportGLB(p) {
  const geometry = model(p);
  try {
    return await new GLTFExporter().parseAsync(geometry, { binary: true, trs: true });
  } finally {
    dispose(geometry);
  }
}

export function viewer(container, onPick) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
  const canvas = renderer.domElement;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-10, 10, 10, -10, 0.01, 10000);
  const controls = new OrbitControls(camera, canvas);
  controls.maxPolarAngle = Math.PI / 2 - 0.02;
  controls.minZoom = 0.05;
  controls.maxZoom = 80;
  const sun = new T.DirectionalLight(0xfff7e9, 2.05);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.normalBias = 0.012;
  sun.shadow.bias = -0.00025;
  sun.shadow.radius = 4;
  const fill = new T.DirectionalLight(0xf3f8ff, 0.59);
  fill.position.set(-2, 4, 6);
  scene.add(new T.HemisphereLight(0xffffff, 0xcbd6e1, 1.85), sun, fill);
  const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShadowMaterial({ opacity: 0.14 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.receiveShadow = true;
  scene.add(shadow);
  const grid = new T.GridHelper(160, 160, 0x9daaba, 0xb4c2cf);
  grid.material.transparent = true;
  grid.material.opacity = 0.32;
  scene.add(grid);
  const compass = document.createElement('div');
  compass.className = 'compass';
  compass.innerHTML =
    '<b>N</b><svg viewBox="0 0 24 26"><path fill="#234567" d="M12 1 22 25 12 19Z"/><path fill="#7193af" d="M12 1 2 25 12 19Z"/></svg>';
  const labels = [0, 1].map(() => {
    const el = document.createElement('div');
    el.className = 'measure';
    return el;
  });
  container.append(canvas, compass, ...labels);
  let root,
    span = 1,
    h = 1,
    b,
    showDims = true,
    width = 1,
    H = 1;
  function render() {
    if (!root || !container.clientWidth) return;
    renderer.render(scene, camera);
    const a = controls.getAzimuthalAngle();
    compass.style.transform = 'rotate(' + -a + 'rad)';
    const sx = Math.sin(a) >= 0 ? 1 : -1,
      sz = Math.cos(a) >= 0 ? 1 : -1;
    const pad = span * 0.053;
    const project = (x, z) => {
      const v = new T.Vector3(x, -0.15, z).project(camera);
      return [((1 + v.x) * width) / 2, ((1 - v.y) * H) / 2];
    };
    labels.forEach((el, i) => {
      const d = (i ? b.dy : b.dx) / 2,
        side = (i ? sx : sz) * ((i ? b.dx : b.dy) / 2 + pad);
      const [x, y] = i ? project(side, -d) : project(-d, side),
        [xx, yy] = i ? project(side, d) : project(d, side);
      const size = Math.hypot(xx - x, yy - y);
      el.hidden = !showDims || size < 72;
      const theta = Math.atan2(yy - y, xx - x) + (xx < x ? Math.PI : 0);
      Object.assign(el.style, {
        width: size + 'px',
        left: (x + xx - size) / 2 + 'px',
        top: (y + yy) / 2 + 'px',
        transform: 'rotate(' + theta + 'rad)',
      });
      el.dataset.value = (d * 2).toFixed(2) + ' m';
    });
  }
  controls.addEventListener('change', render);
  function resize() {
    if (!container.clientWidth || !root) return;
    width = container.clientWidth;
    H = container.clientHeight;
    renderer.setSize(width, H);
    const scale = Math.max(
      (b.dx * 0.83 + b.dy * 0.56 + 0.55) / (0.82 * width),
      (b.dx * 0.43 + b.dy * 0.66 + h * 0.62 + 0.55) / (0.74 * H),
    );
    camera.left = (-width * scale) / 2;
    camera.right = -camera.left;
    camera.top = (H * scale) / 2;
    camera.bottom = -camera.top;
    camera.updateProjectionMatrix();
    render();
  }
  function home() {
    controls.target.set(0, h * 0.46, 0);
    camera.zoom = 1;
    camera.position.set(span * 1.65, h * 0.46 + span * 3.6, span * 2.48);
    controls.update();
    resize();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(container);
  let down;
  canvas.onpointerdown = (e) => {
    down = [e.clientX, e.clientY];
  };
  canvas.onpointerup = (e) => {
    if (!down || e.button !== 0 || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4) return;
    const r = canvas.getBoundingClientRect(),
      ray = new T.Raycaster();
    ray.setFromCamera(
      { x: (2 * (e.clientX - r.left)) / width - 1, y: 1 - (2 * (e.clientY - r.top)) / H },
      camera,
    );
    const hit = ray.intersectObject(root, true)[0];
    onPick(hit?.object.parent.userData.wall ?? -1);
  };
  return {
    set(p, sel, fit) {
      const oldSpan = span;
      if (root) {
        scene.remove(root);
        dispose(root);
      }
      root = model(p, sel);
      scene.add(root);
      b = bounds(p.walls);
      h = Math.max(...p.walls.map((w) => height(p, w)));
      span = Math.max(b.dx, b.dy, h, 1);
      const y = p.floor ? -0.16 : 0;
      grid.position.y = y - 0.012;
      shadow.position.y = y - 0.009;
      shadow.scale.setScalar(span * 6);
      sun.position.set(-span * 1.5, span * 4, -span * 2);
      Object.assign(sun.shadow.camera, {
        left: -span,
        right: span,
        top: span,
        bottom: -span,
        near: 0.01,
        far: span * 8,
      });
      sun.shadow.camera.updateProjectionMatrix();
      if (fit || span / oldSpan > 1.5 || span / oldSpan < 0.65) home();
      else render();
    },
    display(lines, dims) {
      grid.visible = lines;
      showDims = dims;
      render();
    },
    zoom(v) {
      camera.zoom = T.MathUtils.clamp(camera.zoom * v, 0.05, 80);
      camera.updateProjectionMatrix();
      render();
    },
    home,
    destroy() {
      observer.disconnect();
      controls.dispose();
      sun.shadow.dispose();
      dispose(scene);
      renderer.dispose();
      container.replaceChildren();
    },
  };
}
