import React, { useState } from 'react';
import { X, Check, DoorOpen, PanelsTopLeft, Trash2, ArrowRight, FileBox, Upload } from 'lucide-react';
import { rolesFor, scales, convert, length, height, thickness, validateWall } from './model.js';

export const mm = (n) => +(n * 1000).toFixed(3);
export const wallName = (i) => 'Wall ' + String(i + 1).padStart(2, '0');
export function Icon({ title, active, children, ...props }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      className={'icon ' + (active ? 'active' : '')}
      {...props}
    >
      {children}
    </button>
  );
}
export function Toggle({ label, value, change }) {
  return (
    <button className="switch" role="switch" aria-checked={value} onClick={() => change(!value)}>
      {label}
      <i />
    </button>
  );
}
export function Modal({ title, close, children }) {
  return (
    <div
      className="veil"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section role="dialog" aria-modal="true" aria-label={title} className="dialog">
        <div className="flex">
          <h2>{title}</h2>
          <Icon title="Close" onClick={close}>
            <X />
          </Icon>
        </div>
        {children}
      </section>
    </div>
  );
}
function Numeric({ label, name, value, unit = 'mm', min = 0 }) {
  return (
    <label>
      {label}
      <span className="input">
        <input
          aria-label={label}
          type="number"
          required
          step="any"
          name={name}
          min={min}
          defaultValue={mm(value)}
        />
        {unit}
      </span>
    </label>
  );
}
export function NumberEdit({ label, value, change }) {
  return (
    <label>
      {label}
      <span className="input">
        <input
          aria-label={label}
          type="number"
          step="any"
          key={value}
          defaultValue={mm(value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.target.blur();
            if (e.key === 'Escape') {
              e.target.value = mm(value);
              e.target.blur();
            }
          }}
          onBlur={(e) => {
            const next = e.target.valueAsNumber / 1000;
            e.target.value = mm(value);
            if (next !== value) change(next);
          }}
        />
        mm
      </span>
    </label>
  );
}
export function WallForm({ p, w, commit }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.target),
          n = (k) => Number(d.get(k)) / 1000;
        commit({
          ...w,
          a: [n('ax'), n('ay')],
          b: [n('bx'), n('by')],
          height: n('h') === p.height ? null : n('h'),
          thickness: n('t') === p.thickness ? null : n('t'),
        });
      }}
    >
      <div className="fields">
        <Numeric label="Start X" name="ax" min={-1e7} value={w.a[0]} />
        <Numeric label="Start Y" name="ay" min={-1e7} value={w.a[1]} />
        <Numeric label="End X" name="bx" min={-1e7} value={w.b[0]} />
        <Numeric label="End Y" name="by" min={-1e7} value={w.b[1]} />
        <Numeric label="Height" name="h" value={height(p, w)} />
        <Numeric label="Thickness" name="t" value={thickness(p, w)} />
      </div>
      <button className="wide outline">
        <Check />
        Apply changes
      </button>
    </form>
  );
}
export function CutForm({ p, w, index, commit, remove }) {
  const c = w.cuts[index],
    [kind, set] = useState(c?.kind || 'door');
  const [err, error] = useState('');
  const base =
    c?.kind === kind
      ? c
      : kind === 'door'
        ? { height: 2.1, sill: 0, width: 0.9 }
        : { height: 1.3, sill: 0.9, width: 1.5 };
  const gaps = [...w.cuts].sort((a, b) => a.start - b.start);
  let prev = 0,
    start = 0,
    free = 0;
  for (const g of [...gaps, { start: length(w), width: 0 }]) {
    if (g.start - prev > free) {
      start = prev;
      free = g.start - prev;
    }
    prev = g.start + g.width;
  }
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const d = new FormData(e.target),
          n = (k) => Number(d.get(k)) / 1000;
        const cuts = w.cuts.slice();
        cuts[index] = {
          kind,
          start: n('start'),
          width: n('width'),
          sill: n('sill'),
          height: n('height'),
        };
        try {
          validateWall(p, { ...w, cuts });
          commit({ ...w, cuts });
        } catch (e) {
          error(e.message);
        }
      }}
    >
      <div className="tabs">
        {['door', 'window'].map((k) => (
          <button key={k} type="button" className={k === kind ? 'on' : ''} onClick={() => set(k)}>
            {k === 'door' ? <DoorOpen /> : <PanelsTopLeft />}
            {k === 'door' ? 'Door' : 'Window'}
          </button>
        ))}
      </div>
      <p>
        Offset is measured along the wall from its start to the near edge of the opening. Wall length is{' '}
        {mm(length(w))} mm.
      </p>
      <div className="fields" key={kind}>
        <Numeric
          label="Offset"
          name="start"
          value={c?.start ?? Math.max(0, start + (free - base.width) / 2)}
        />
        <Numeric label="Width" name="width" value={base.width} />
        <Numeric label="Height" name="height" value={base.height} />
        {kind === 'window' && <Numeric label="Sill height" name="sill" value={base.sill} />}
      </div>
      {err && <p className="error">{err}</p>}
      <div className="row end">
        {c && (
          <button className="danger" type="button" onClick={remove}>
            <Trash2 />
            Remove
          </button>
        )}
        <button className="primary">
          <Check />
          {c ? 'Apply changes' : 'Add opening'}
        </button>
      </div>
    </form>
  );
}

export function ImportForm({ raw, name, load }) {
  const [roles, set] = useState(() => rolesFor(raw)),
    [unit, units] = useState(raw.unit || ''),
    [factor, setFactor] = useState('1');
  const longest = Math.max(0, ...raw.segments.filter((s) => roles[s.layer] === 'wall').map(length));
  let preview, err;
  try {
    preview = convert(raw, name, unit, roles, Number(factor));
  } catch (e) {
    err = e.message;
  }
  return (
    <>
      <p className="filename">{name}</p>
      <div className="fields">
        <label>
          Drawing units
          <select value={unit} onChange={(e) => units(e.target.value)}>
            <option value="">Choose units</option>
            {Object.keys(scales).map((k) => (
              <option key={k}>{k}</option>
            ))}
          </select>
        </label>
        <label>
          Scale multiplier
          <span className="input">
            <input
              aria-label="Scale multiplier"
              type="number"
              step="any"
              value={factor}
              onChange={(e) => setFactor(e.target.value)}
            />
            ×
          </span>
        </label>
      </div>
      <details className="calibrate">
        <summary>Calibrate using the longest wall</summary>
        <p>
          Choose units and wall layers first. Enter the known full-size length of the longest wall
          segment, then press Enter.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFactor(
              String(Number(new FormData(e.target).get('known')) / 1000 / (longest * scales[unit])),
            );
          }}
        >
          <label>
            Actual length
            <span className="input">
              <input
                required
                disabled={!unit || !longest}
                min="50"
                max="1000000"
                name="known"
                type="number"
                step="any"
              />
              mm
            </span>
          </label>
          <button disabled={!unit || !longest} className="outline">
            Calibrate
          </button>
        </form>
      </details>
      <p>
        Use one centreline per wall. Door and window lines must lie along continuous walls. Exclude
        furniture and dimensions.
      </p>
      <div className="layers">
        {Object.entries(roles).map(([layer, role]) => (
          <div className="flex" key={layer}>
            <span>{layer}</span>
            <select
              aria-label={layer}
              value={role}
              onChange={(e) => set({ ...roles, [layer]: e.target.value })}
            >
              <option value="wall">Walls</option>
              <option value="door">Doors</option>
              <option value="window">Windows</option>
              <option value="ignore">Ignore</option>
            </select>
          </div>
        ))}
      </div>
      {preview ? (
        <>
          <p>
            {preview.walls.length} walls · {preview.walls.flatMap((w) => w.cuts).length} openings ·
            Longest wall {Math.max(...preview.walls.map(length)).toFixed(3)} m
          </p>
          {preview.notes.length > 0 && <p className="warn">{preview.notes.join(' · ')}</p>}
        </>
      ) : (
        <p className="error">{err}</p>
      )}
      <button className="primary wide" disabled={!preview} onClick={() => load(preview)}>
        Create model
        <ArrowRight />
      </button>
    </>
  );
}
export function Open({ load, pick }) {
  return (
    <>
      <button className="drop" onClick={() => pick('.dxf,.json')}>
        <Upload />
        <b>Choose a DXF or saved project</b>
        <span>Drop a file here or browse your computer</span>
      </button>
      <p>
        ASCII DXF or Exino JSON up to 5 MB. Save DWG as ASCII DXF first. Opening a drawing replaces the
        current project.
      </p>
      <h3>Sample drawings</h3>
      {DEMOS.map((p) => (
        <button key={p.name} className="sample" onClick={() => load(p)}>
          <FileBox />
          {p.name}
          <small>{p.unit}</small>
          <ArrowRight />
        </button>
      ))}
    </>
  );
}
