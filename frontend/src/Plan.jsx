import React, { useState } from 'react';
import { angle, bounds, length, thickness } from './model.js';

export function Plan({ p, sel, select, draw, add, zoom, grid, dims }) {
  const [start, setStart] = useState(null),
    [hover, setHover] = useState(null);
  const { cx, cy, dx, dy } = bounds(p.walls);
  const unit = Math.max(dx, dy, 2),
    W = (dx + unit * 0.45) / zoom,
    H = (dy + unit * 0.45) / zoom;
  const points = p.walls.flatMap((w) => [w.a, w.b]);
  function position(e) {
    const svg = e.currentTarget;
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const near = points.find((pt) => Math.hypot(x - pt[0], -y - pt[1]) < (unit * 0.009) / zoom);
    return near || [Math.round(x * 100) / 100, Math.round(-y * 100) / 100];
  }
  const clicks = (e) => {
    if (!draw) {
      select(-1);
      return;
    }
    const pt = position(e);
    if (start) {
      add(start, pt);
      setStart(null);
    } else setStart(pt);
  };
  return (
    <svg
      className={'plan ' + (draw ? 'draw' : '')}
      viewBox={[cx - W / 2, -cy - H / 2, W, H].join(' ')}
      onClick={clicks}
      onPointerMove={(e) => draw && setHover(position(e))}
    >
      <defs>
        <pattern id="grid" width="1" height="1" patternUnits="userSpaceOnUse">
          <path d="M 0 1 V 0 H 1" fill="none" stroke="#bdcbd8" strokeWidth=".015" />
        </pattern>
      </defs>
      {grid && <rect x={cx - 5 * W} y={-cy - 5 * H} width={10 * W} height={10 * H} fill="url(#grid)" />}
      {p.walls.map((w, i) => {
        const t = thickness(p, w),
          len = length(w),
          color = sel === i ? '#1768ed' : '#35485c';
        return (
          <g
            key={i}
            className="segment"
            transform={
              'translate(' + w.a[0] + ' ' + -w.a[1] + ') rotate(' + (-angle(w) * 180) / Math.PI + ')'
            }
            onClick={(e) => {
              if (!draw) {
                e.stopPropagation();
                select(i);
              }
            }}
          >
            <title>{'Wall ' + (i + 1) + ' • ' + len.toFixed(3) + ' m'}</title>
            <rect x={-t / 2} y={-t / 2} width={len + t} height={t} fill={color} />
            <path d={'M0 0 H' + len} stroke="transparent" strokeWidth={Math.max(t, unit * 0.018)} />
            {w.cuts.map((c, j) => (
              <g key={j} transform={'translate(' + c.start + ' 0)'}>
                <rect
                  y={-t / 2 - 0.005}
                  width={c.width}
                  height={t + 0.01}
                  fill={c.kind === 'door' ? '#f4f7fb' : '#9accf8'}
                />
                {c.kind === 'door' ? (
                  <path
                    d={'M0 0 V' + -c.width + ' A' + c.width + ' ' + c.width + ' 0 0 1 ' + c.width + ' 0'}
                    stroke="#8193aa"
                    strokeDasharray=".07 .03"
                    fill="none"
                    strokeWidth={0.018}
                  />
                ) : (
                  <path d={'M0 0 H' + c.width} stroke={color} strokeWidth=".025" />
                )}
              </g>
            ))}
            {sel === i && (
              <circle r={unit * 0.013} fill="#fff" stroke={color} strokeWidth={unit * 0.004} />
            )}
          </g>
        );
      })}
      {dims && (
        <g fontSize={unit * 0.022} textAnchor="middle" fill="#445d77">
          <text x={cx} y={-cy + dy / 2 + unit * 0.065}>
            {dx.toFixed(2)} m
          </text>
          <text transform={'translate(' + (cx - dx / 2 - unit * 0.045) + ' ' + -cy + ') rotate(-90)'}>
            {dy.toFixed(2)} m
          </text>
        </g>
      )}
      {draw && start && hover && (
        <g stroke="#1268ee">
          <line x1={start[0]} y1={-start[1]} x2={hover[0]} y2={-hover[1]} strokeWidth={p.thickness} />
          <circle cx={start[0]} cy={-start[1]} r={unit * 0.01} fill="white" strokeWidth=".02" />
          <text
            x={hover[0]}
            y={-hover[1] - unit * 0.03}
            fontSize={unit * 0.022}
            stroke="none"
            fill="#1768ed"
          >
            {Math.round(length({ a: start, b: hover }) * 1000)} mm
          </text>
        </g>
      )}
    </svg>
  );
}
