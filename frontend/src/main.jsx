import React, { useRef, useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Upload,
  Download,
  Undo2,
  Redo2,
  Save,
  CircleHelp,
  Box,
  Scan,
  Grid3X3,
  Ruler,
  Maximize,
  MousePointer2,
  Plus,
  Minus,
  PenLine,
  SlidersHorizontal,
  Layers,
  ChevronDown,
  ChevronRight,
  ArrowLeft,
  DoorOpen,
  PanelsTopLeft,
  Trash2,
  PanelRight,
  FileBox,
  Check,
  TriangleAlert,
  X,
  BrickWall,
} from 'lucide-react';
import { length, checked, bounds } from './model.js';
import { viewer, exportGLB } from './scene.js';
import { Plan } from './Plan.jsx';
import {
  Icon,
  Modal,
  Open,
  ImportForm,
  WallForm,
  CutForm,
  NumberEdit,
  Toggle,
  mm,
  wallName,
} from './controls.jsx';

function download(filename, blob) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
async function readDrawing(file) {
  if (file.size > 5 * 1024 * 1024) throw Error('Maximum file size is 5 MB.');
  if (/\.json$/i.test(file.name)) return { project: checked(JSON.parse(await file.text())) };
  if (!/\.dxf$/i.test(file.name))
    throw Error('Use ASCII DXF. Save DWG as DXF in your CAD application first.');
  if (location.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(location.hostname)) {
    const form = new FormData();
    form.append('file', file);
    const response = await fetch('/api/dxf', { method: 'POST', body: form });
    if (response.headers.get('content-type')?.includes('application/json')) {
      const data = await response.json();
      if (data.error) throw Error(data.error);
      return { raw: data, name: file.name };
    }
  }
  const text = await file.text();
  const url = URL.createObjectURL(new Blob([DXF_WORKER], { type: 'text/javascript' }));
  const worker = new Worker(url);
  let timer;
  try {
    const raw = await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Error('Drawing timed out. Simplify the DXF.')), 6000);
      worker.onmessage = (e) => resolve(e.data);
      worker.onerror = () => reject(Error('Cannot read the file locally. Try the included server.'));
      worker.postMessage(text);
    });
    if (raw.error) throw Error(raw.error);
    return { raw, name: file.name };
  } finally {
    clearTimeout(timer);
    worker.terminate();
    URL.revokeObjectURL(url);
  }
}

function App() {
  const [p, setProject] = useState(() => DEMOS[0]),
    [past, history] = useState([]),
    [future, ahead] = useState([]);
  const [sel, selectWall] = useState(-1),
    [modal, show] = useState(null),
    [notice, setNote] = useState(null);
  const [mode, setMode] = useState('3D'),
    [draw, setDraw] = useState(false),
    [grid, lines] = useState(true),
    [dims, measure] = useState(true);
  const [inspector, panel] = useState(innerWidth > 820),
    [zoom, setZoom] = useState(1),
    [busy, loading] = useState(false);
  const [group, expand] = useState(null),
    [noGL, setNoGL] = useState(false),
    [drop, drag] = useState(false);
  const file = useRef(),
    host = useRef(),
    view = useRef(),
    timer = useRef(),
    refit = useRef(true),
    sidebar = useRef();
  const w = p.walls[sel],
    cuts = p.walls.flatMap((v, i) => v.cuts.map((c, j) => ({ ...c, i, j })));
  const doors = cuts.filter((c) => c.kind === 'door'),
    windows = cuts.filter((c) => c.kind === 'window');
  const name = p.name.replace(/\.(dxf|json)$/i, '');
  function note(text, error = false) {
    clearTimeout(timer.current);
    setNote({ text, error });
    timer.current = setTimeout(() => setNote(null), error ? 6500 : 3000);
  }
  function choose(i) {
    selectWall(i);
    if (i >= 0) {
      panel(true);
      setDraw(false);
    }
    sidebar.current?.scrollTo(0, 0);
  }
  function switchMode(next, pen = false) {
    setMode(next);
    setDraw(pen);
    if (pen) {
      choose(-1);
      if (innerWidth <= 820) panel(false);
    }
  }
  function apply(q, selected = sel) {
    try {
      checked(q);
    } catch (e) {
      note(e.message, true);
      return false;
    }
    history([...past.slice(-39), p]);
    ahead([]);
    setProject(q);
    selectWall(selected);
    show(null);
    return true;
  }
  function editWall(next) {
    if (apply({ ...p, walls: p.walls.map((v, i) => (i === sel ? next : v)) })) note('Wall updated');
  }
  function step(back) {
    const target = back ? past : future;
    if (!target.length) return;
    (back ? history : ahead)(target.slice(0, -1));
    (back ? ahead : history)([...(back ? future : past), p]);
    setProject(target.at(-1));
    choose(-1);
    show(null);
  }
  function load(q) {
    setProject(checked(q));
    history([]);
    ahead([]);
    choose(-1);
    show(null);
    expand(null);
    setZoom(1);
    switchMode(noGL ? '2D' : '3D');
    refit.current = true;
    view.current?.home();
    note('Opened ' + q.name);
    if (innerWidth <= 820) panel(false);
  }
  async function open(f) {
    if (!f || busy) return;
    show(null);
    loading(true);
    try {
      const data = await readDrawing(f);
      if (data.project) load(data.project);
      else show({ type: 'Import DXF', ...data });
    } catch (e) {
      note(e.message, true);
    } finally {
      loading(false);
    }
  }
  async function saveGLB() {
    loading(true);
    try {
      const data = await exportGLB(p);
      download(name + '.glb', new Blob([data], { type: 'model/gltf-binary' }));
      note('GLB ready for Blender');
    } catch (e) {
      note(e.message, true);
    } finally {
      loading(false);
    }
  }
  function saveProject() {
    download(name + '.json', new Blob([JSON.stringify(p, null, 2)], { type: 'application/json' }));
    note('Project saved as JSON');
  }
  useEffect(() => {
    try {
      view.current = viewer(host.current, choose);
    } catch {
      setNoGL(true);
      setMode('2D');
      note('WebGL 2 unavailable. Plan editing and GLB export are available.', true);
    }
    return () => view.current?.destroy();
  }, []);
  useEffect(() => {
    view.current?.set(p, sel, refit.current);
    refit.current = false;
  }, [p, sel]);
  useEffect(() => {
    view.current?.display(grid, dims);
  }, [grid, dims]);
  useEffect(() => {
    function keys(e) {
      if (e.key === 'Escape') {
        if (modal) show(null);
        else {
          setDraw(false);
          choose(-1);
        }
        return;
      }
      if (modal || ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
      if (e.ctrlKey || e.metaKey) {
        if (['z', 'y', 's'].includes(e.key.toLowerCase())) {
          e.preventDefault();
          if (e.key.toLowerCase() === 's') saveProject();
          else step(e.key.toLowerCase() === 'z' && !e.shiftKey);
        }
      }
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  function zoomBy(f) {
    if (mode === '3D') view.current?.zoom(f);
    else setZoom((v) => Math.min(5, Math.max(0.2, v * f)));
  }
  function fit() {
    setZoom(1);
    view.current?.home();
  }
  function showCut(j) {
    show({ type: j === w.cuts.length ? 'Add opening' : 'Edit opening', index: j });
  }
  function wallsRow(id, icon, label, items) {
    return (
      <React.Fragment key={id}>
        <button
          aria-expanded={group === id}
          className="element"
          onClick={() => expand(group === id ? null : id)}
        >
          {icon}
          {label}
          <span>{items.length}</span>
          {group === id ? <ChevronDown /> : <ChevronRight />}
        </button>
        {group === id && (
          <div className="elements">
            {items.length === 0 && <small>Select a wall to add an opening.</small>}
            {items.map((item, k) => (
              <button
                key={k}
                onClick={() => {
                  if (id === 'wall') choose(k);
                  else {
                    choose(item.i);
                    show({ type: 'Edit opening', index: item.j });
                  }
                }}
              >
                {wallName(id === 'wall' ? k : item.i)}
                <small>{mm(id === 'wall' ? length(item) : item.width)} mm</small>
              </button>
            ))}
          </div>
        )}
      </React.Fragment>
    );
  }
  return (
    <div
      className="app"
      onDragOver={(e) => {
        e.preventDefault();
        drag(true);
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) drag(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        drag(false);
        open(e.dataTransfer.files[0]);
      }}
    >
      <header>
        <div className="brand">
          <svg viewBox="0 0 38 40" aria-hidden="true">
            <path fill="#1764ed" d="M1 10 19 0l18 10-18 10zM1 14l16 9v17L1 31z" />
            <path fill="#103579" d="m21 23 16-9v8l-16 9zm0 12 16-9v5l-16 9z" />
          </svg>
          Exino
        </div>
        <div className="divider" />
        <button
          className="project"
          onClick={() => show({ type: 'Open drawing' })}
          title="Open drawing or switch sample"
        >
          <FileBox />
          {p.name}
          <ChevronDown />
        </button>
        <div className="spacer" />
        <div className="row actions">
          <Icon title="Undo" disabled={!past.length} onClick={() => step(true)}>
            <Undo2 />
          </Icon>
          <Icon title="Redo" disabled={!future.length} onClick={() => step(false)}>
            <Redo2 />
          </Icon>
          <Icon title="Save project JSON" onClick={saveProject}>
            <Save />
          </Icon>
          <Icon title="Help" onClick={() => show({ type: 'Using CAD Studio' })}>
            <CircleHelp />
          </Icon>
        </div>
        <div className="divider" />
        <button
          className="outline import"
          aria-label="Import DXF"
          disabled={busy}
          onClick={() => show({ type: 'Open drawing' })}
        >
          <Upload />
          <span>Import DXF</span>
        </button>
        <button className="primary" aria-label="Export GLB" disabled={busy} onClick={saveGLB}>
          <Download />
          <span>Export GLB</span>
        </button>
        <input
          hidden
          type="file"
          ref={file}
          accept=".dxf,.json"
          onChange={(e) => {
            open(e.target.files[0]);
            e.target.value = '';
          }}
        />
      </header>
      <main>
        <section className="stage">
          <div ref={host} className="viewport" hidden={mode !== '3D'} />
          {mode === '2D' && (
            <Plan
              key={String(draw)}
              {...{ p, sel, draw, zoom, grid, dims }}
              select={choose}
              add={(a, b) => {
                if (
                  apply(
                    { ...p, walls: [...p.walls, { a, b, layer: 'Manual', cuts: [] }] },
                    p.walls.length,
                  )
                )
                  choose(p.walls.length);
              }}
            />
          )}
          <div className="tabs floating">
            <button className={mode === '2D' ? 'on' : ''} onClick={() => switchMode('2D')}>
              <Scan />
              2D Plan
            </button>
            <button
              className={mode === '3D' ? 'on' : ''}
              disabled={noGL}
              onClick={() => switchMode('3D')}
            >
              <Box />
              3D Model
            </button>
          </div>
          <div className="tools floating">
            <Icon title="Select wall" active={!draw} onClick={() => setDraw(false)}>
              <MousePointer2 />
            </Icon>
            <Icon title="Draw wall in plan" active={draw} onClick={() => switchMode('2D', true)}>
              <PenLine />
            </Icon>
            <hr />
            <Icon title="Toggle grid" active={grid} onClick={() => lines(!grid)}>
              <Grid3X3 />
            </Icon>
            <Icon title="Toggle dimensions" active={dims} onClick={() => measure(!dims)}>
              <Ruler />
            </Icon>
          </div>
          <div className="zoom floating">
            <Icon title="Zoom out" onClick={() => zoomBy(0.8)}>
              <Minus />
            </Icon>
            <Icon title="Zoom in" onClick={() => zoomBy(1.25)}>
              <Plus />
            </Icon>
            <span />
            <Icon title="Fit view" onClick={fit}>
              <Maximize />
            </Icon>
          </div>
          {!inspector && (
            <button className="floating reopen" aria-label="Show properties" onClick={() => panel(true)}>
              <PanelRight />
            </button>
          )}
          <div className="hint">
            {draw
              ? 'Pick two endpoints · Esc to cancel'
              : mode === '3D'
                ? 'Drag to orbit   ·   Right-drag to pan   ·   Scroll to zoom'
                : 'Select a wall to edit its dimensions'}
          </div>
          {draw && (
            <button className="floating stop" onClick={() => setDraw(false)}>
              Cancel
            </button>
          )}
        </section>
        {inspector && (
          <aside ref={sidebar}>
            <div className="flex heading">
              <h2>
                <SlidersHorizontal /> Properties
              </h2>
              <Icon title="Hide properties" onClick={() => panel(false)}>
                <PanelRight />
              </Icon>
            </div>
            {!w ? (
              <>
                <section>
                  <h3>Wall defaults</h3>
                  <div className="fields">
                    <NumberEdit
                      label="Height"
                      value={p.height}
                      change={(height) => apply({ ...p, height })}
                    />
                    <NumberEdit
                      label="Thickness"
                      value={p.thickness}
                      change={(thickness) => apply({ ...p, thickness })}
                    />
                  </div>
                  <div className="meta">
                    Drawing units{' '}
                    <b>
                      {p.unit} {p.factor !== 1 && '× ' + p.factor}
                    </b>
                  </div>
                </section>
                <section>
                  <h3>Model elements</h3>
                  {wallsRow('wall', <BrickWall />, 'Walls', p.walls)}
                  {wallsRow('door', <DoorOpen />, 'Doors', doors)}
                  {wallsRow('window', <PanelsTopLeft />, 'Windows', windows)}
                  <button className="outline wide" onClick={() => switchMode('2D', true)}>
                    <Plus />
                    Draw wall
                  </button>
                </section>
                <section>
                  <h3>Model details</h3>
                  <Toggle
                    label="Rectangular floor"
                    value={p.floor}
                    change={(floor) => apply({ ...p, floor })}
                  />
                  <Toggle
                    label="Frames & glass"
                    value={p.frames}
                    change={(frames) => apply({ ...p, frames })}
                  />
                </section>
                {p.notes.length > 0 && (
                  <div className="warn">
                    <TriangleAlert />
                    Import notes<p>{p.notes.join(' · ')}</p>
                  </div>
                )}
                <div className="tip">
                  <MousePointer2 />
                  <span>Select a wall in the model to edit its dimensions or add an opening.</span>
                </div>
              </>
            ) : (
              <>
                <section>
                  <button className="back" onClick={() => choose(-1)}>
                    <ArrowLeft />
                    Model properties
                  </button>
                  <div className="flex">
                    <h2>{wallName(sel)}</h2>
                    <small>{length(w).toFixed(3)} m</small>
                  </div>
                  <p>{w.layer} · Local coordinates</p>
                  <WallForm
                    key={sel + JSON.stringify(w) + p.height + ':' + p.thickness}
                    p={p}
                    w={w}
                    commit={editWall}
                  />
                  {(w.height || w.thickness) && (
                    <button
                      className="back"
                      onClick={() => editWall({ ...w, height: null, thickness: null })}
                    >
                      Use wall defaults
                    </button>
                  )}
                </section>
                <section>
                  <h3>Openings</h3>
                  {w.cuts.map((c, j) => (
                    <button key={j} className="element" onClick={() => showCut(j)}>
                      {c.kind === 'door' ? <DoorOpen /> : <PanelsTopLeft />}
                      {c.kind === 'door' ? 'Door' : 'Window'}
                      <small>{mm(c.width)} mm</small>
                      <ChevronRight />
                    </button>
                  ))}
                  <button className="outline wide" onClick={() => showCut(w.cuts.length)}>
                    <Plus />
                    Add opening
                  </button>
                </section>
                <section>
                  <button
                    className="danger"
                    disabled={p.walls.length === 1}
                    onClick={() => apply({ ...p, walls: p.walls.filter((_, i) => i !== sel) }, -1)}
                  >
                    <Trash2 />
                    Delete wall
                  </button>
                </section>
              </>
            )}
          </aside>
        )}
      </main>
      <footer>
        <span className="dot" />
        {busy ? 'Processing…' : 'Model ready'}
        <div className="divider" />
        <Layers />
        {p.walls.length} walls <span>·</span> {cuts.length} openings
        <div className="spacer" />
        <span className="wideOnly">Centreline extents</span> {bounds(p.walls).dx.toFixed(2)} ×{' '}
        {bounds(p.walls).dy.toFixed(2)} m
      </footer>
      {modal && (
        <Modal title={modal.type} close={() => show(null)}>
          {modal.type === 'Open drawing' && <Open load={load} pick={() => file.current.click()} />}
          {modal.raw && <ImportForm key={modal.name} {...modal} load={load} />}
          {modal.index !== undefined && (
            <CutForm
              p={p}
              w={w}
              index={modal.index}
              commit={editWall}
              remove={() => editWall({ ...w, cuts: w.cuts.filter((_, i) => i !== modal.index) })}
            />
          )}
          {modal.type === 'Using CAD Studio' && (
            <>
              <h3>Import a floor plan</h3>
              <p>
                Use an ASCII DXF with one straight centreline per wall. Pick source units and confirm a
                known length. Use separate door and window layers for lines marking opening widths.
              </p>
              <h3>Correct the model</h3>
              <p>
                Select a wall, change dimensions in mm, then apply. The white dot on a selected plan wall
                marks the start. Opening offsets follow that direction. The pen draws between two plan
                points. Door swing arcs are schematic.
              </p>
              <h3>Save your work</h3>
              <p>
                Use Save or Ctrl+S for editable JSON before switching files. Ctrl+Z undoes changes. GLB
                includes enabled model details. The optional floor is a bounding rectangle. Dimensions
                measure centreline extents.
              </p>
              <button className="outline wide" onClick={saveProject}>
                <Save />
                Save project JSON
              </button>
            </>
          )}
        </Modal>
      )}
      {notice && (
        <button
          role="status"
          className={'toast ' + (notice.error ? 'bad' : '')}
          onClick={() => setNote(null)}
        >
          {notice.error ? <TriangleAlert /> : <Check />}
          {notice.text}
          <X />
        </button>
      )}
      {drop && <div className="drag">Drop DXF or JSON to open</div>}
    </div>
  );
}
createRoot(document.getElementById('root')).render(<App />);
