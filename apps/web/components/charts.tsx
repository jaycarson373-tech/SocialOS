"use client";

import { useState } from "react";

export interface Point {
  label: string; // e.g. "3 Dec"
  value: number;
}

const fmt = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

/**
 * Single-series charts (no legend needed; the title names the series).
 * Thin marks, recessive grid, hover/focus tooltip, and a table view.
 */
export function BarChart({ title, data, height = 140, color = "#cfc2ec" }: { title: string; data: Point[]; height?: number; color?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const w = 100 / Math.max(1, data.length);
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex items-baseline justify-between text-sm">
        <span className="text-muted">{title}</span>
        <span className="tnum text-xs text-faint">
          {hover !== null ? `${data[hover].label}: ${data[hover].value.toLocaleString("en-GB")}` : `peak ${fmt(max)}`}
        </span>
      </figcaption>
      <div className="relative" style={{ height }} onMouseLeave={() => setHover(null)}>
        <div aria-hidden className="absolute inset-x-0 top-0 border-t border-dashed border-line-soft" />
        <div aria-hidden className="absolute inset-x-0 top-1/2 border-t border-dashed border-line-soft" />
        <div className="absolute inset-0 flex items-end" role="list" aria-label={title}>
          {data.map((d, i) => (
            <button
              key={i}
              type="button"
              role="listitem"
              aria-label={`${d.label}: ${d.value}`}
              onMouseEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              className="flex h-full items-end px-[1px] focus:outline-none"
              style={{ width: `${w}%` }}
            >
              <span
                className="block w-full rounded-t-[4px] transition-opacity"
                style={{
                  height: `${Math.max(d.value > 0 ? 2 : 0, (d.value / max) * 100)}%`,
                  background: color,
                  opacity: hover === null || hover === i ? 1 : 0.45,
                }}
              />
            </button>
          ))}
        </div>
      </div>
      <div className="mt-1 flex justify-between border-t border-line pt-1 text-[11px] text-faint">
        <span>{data[0]?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
      <TableView data={data} title={title} />
    </figure>
  );
}

export function LineChart({ title, data, height = 140, color = "#cfc2ec" }: { title: string; data: Point[]; height?: number; color?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  if (data.length === 0) return null;
  const vals = data.map((d) => d.value);
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const span = max - min || 1;
  const W = 300;
  const H = 100;
  const x = (i: number) => (data.length === 1 ? W / 2 : (i / (data.length - 1)) * W);
  const y = (v: number) => H - 6 - ((v - min) / span) * (H - 12);
  const path = data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const delta = vals[vals.length - 1] - vals[0];
  return (
    <figure className="min-w-0">
      <figcaption className="mb-2 flex items-baseline justify-between text-sm">
        <span className="text-muted">{title}</span>
        <span className="tnum text-xs text-faint">
          {hover !== null
            ? `${data[hover].label}: ${data[hover].value.toLocaleString("en-GB")}`
            : `${delta >= 0 ? "+" : ""}${delta.toLocaleString("en-GB")} over period`}
        </span>
      </figcaption>
      <div className="relative" style={{ height }}>
        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="h-full w-full overflow-visible"
          onMouseMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const i = Math.round(((e.clientX - r.left) / r.width) * (data.length - 1));
            setHover(Math.min(data.length - 1, Math.max(0, i)));
          }}
          onMouseLeave={() => setHover(null)}
          role="img"
          aria-label={`${title}, from ${vals[0]} to ${vals[vals.length - 1]}`}
        >
          <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="#2f2839" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" />
          <path d={path} fill="none" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          {hover !== null && (
            <>
              <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} stroke="#7d7290" vectorEffect="non-scaling-stroke" />
            </>
          )}
        </svg>
        {hover !== null && (
          <span
            aria-hidden
            className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-panel"
            style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(data[hover].value) / H) * 100}%`, background: color }}
          />
        )}
      </div>
      <div className="mt-1 flex justify-between border-t border-line pt-1 text-[11px] text-faint">
        <span>{data[0]?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
      <TableView data={data} title={title} />
    </figure>
  );
}

function TableView({ data, title }: { data: Point[]; title: string }) {
  return (
    <details className="no-print mt-1">
      <summary className="cursor-pointer text-[11px] text-faint hover:text-muted">Table</summary>
      <table className="mt-1 w-full text-xs">
        <caption className="sr-only">{title}</caption>
        <tbody>
          {data.map((d, i) => (
            <tr key={i} className="border-b border-line-soft">
              <td className="py-0.5 text-faint">{d.label}</td>
              <td className="tnum py-0.5 text-right">{d.value.toLocaleString("en-GB")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
