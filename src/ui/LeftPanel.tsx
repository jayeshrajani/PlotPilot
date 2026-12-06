import type { Map as MLMap } from "maplibre-gl";
import { Check, MousePointerClick, PenLine, Undo2, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { Analysis } from "../analysis";
import type { Pt } from "../domain/geo";
import { BUILDING_TYPES, RULES } from "../domain/rules";
import { userEdgeIndex } from "../domain/site";
import { flyCamera } from "../map/MapView";
import { PRESETS, useStore } from "../store";
import { EASE, fmt, GhostButton, Kpi, KpiGrid, KpiText, Num, PrimaryButton, rai, Range, Step, Switch } from "./kit";

function Shape({ plot, active }: { plot: Pt[]; active: boolean }) {
  const xs = plot.map((p) => p[0]);
  const ys = plot.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const k = 18 / Math.max(x1 - x0, y1 - y0);
  const pts = plot.map((p) => `${(3 + (p[0] - x0) * k + (18 - (x1 - x0) * k) / 2).toFixed(1)},${(21 - (p[1] - y0) * k - (18 - (y1 - y0) * k) / 2).toFixed(1)}`).join(" ");
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0">
      <polygon points={pts} className={`transition-colors ${active ? "fill-teal-600/20 stroke-teal-700" : "fill-zinc-900/[0.04] stroke-zinc-500"}`} strokeWidth={1.4} strokeLinejoin="round" />
    </svg>
  );
}

const Kbd = ({ children }: { children: React.ReactNode }) => (
  <kbd className="rounded border border-zinc-300 bg-white px-1 font-mono text-[9.5px] text-zinc-600 shadow-[0_1px_0_rgba(0,0,0,.08)]">{children}</kbd>
);

export function LeftPanel({ a, map }: { a: Analysis | null; map: MLMap | null }) {
  const s = useStore();
  const sel = s.selectedEdge;
  const siteEdge = a && sel !== null ? a.site.edges[userEdgeIndex(sel, s.plot)] : null;
  const presetId = PRESETS.find((p) => p.plot === s.plot)?.id;
  const roads = a ? a.site.edges.filter((e) => e.road) : [];

  return (
    <div className="pp-scroll flex-1 divide-y divide-zinc-900/[0.06] overflow-y-auto">
      <Step n="01" title="Plot">
        <div data-tour="presets" className="grid grid-cols-3 gap-1.5">
          {PRESETS.map((p) => {
            const [kind, where] = p.label.split(" · ");
            const on = presetId === p.id;
            return (
              <button
                key={p.id}
                onClick={() => {
                  s.setPlot(p.plot);
                  s.setMode("edit");
                  if (map) flyCamera(map, p.plot, "oblique");
                }}
                title={p.label}
                className={`group flex flex-col items-start gap-1.5 rounded-xl p-2 text-left ring-1 transition-all ring-inset ${on ? "bg-teal-50/70 ring-teal-600/40" : "ring-zinc-900/[0.08] hover:bg-zinc-900/[0.03] hover:ring-zinc-900/15"}`}
              >
                <Shape plot={p.plot} active={on} />
                <span className="w-full leading-tight">
                  <span className={`block truncate text-[11.5px] font-semibold ${on ? "text-teal-900" : "text-zinc-800"}`}>{kind}</span>
                  <span className="block truncate text-[10px] text-zinc-500">{where}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-2.5" data-tour="draw">
          <AnimatePresence mode="wait" initial={false}>
            {s.mode === "draw" ? (
              <motion.div
                key="draw"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: EASE }}
                className="rounded-xl bg-amber-50 p-2.5 text-[11.5px] text-amber-950 ring-1 ring-amber-500/30 ring-inset"
              >
                <div className="flex items-center gap-2 font-semibold">
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-500 opacity-60" />
                    <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
                  </span>
                  Drawing · {s.draft.length} corner{s.draft.length === 1 ? "" : "s"}
                </div>
                <p className="mt-1 leading-snug text-amber-900/80">
                  Click the map to add corners. Click the first corner, double-click or <Kbd>Enter</Kbd> to finish; <Kbd>Esc</Kbd> cancels.
                </p>
                <div className="mt-2 flex gap-1.5">
                  <button
                    disabled={s.draft.length < 3}
                    onClick={() => s.setPlot(s.draft) && s.setMode("edit")}
                    className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 font-semibold text-white shadow-sm disabled:opacity-40"
                  >
                    <Check className="size-3.5" /> Finish
                  </button>
                  <button onClick={() => s.setDraft(s.draft.slice(0, -1))} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 ring-1 ring-amber-600/30 ring-inset hover:bg-amber-100">
                    <Undo2 className="size-3.5" /> Undo
                  </button>
                  <button onClick={() => s.setMode("edit")} className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 ring-1 ring-amber-600/30 ring-inset hover:bg-amber-100">
                    <X className="size-3.5" /> Cancel
                  </button>
                </div>
              </motion.div>
            ) : (
              <motion.div key="btn" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2, ease: EASE }}>
                <PrimaryButton onClick={() => s.setMode("draw")} className="w-full">
                  <PenLine className="size-4" />
                  Draw a new plot
                  <span className="ml-auto rounded-md bg-white/15 px-1.5 font-mono text-[10px] text-white/90 ring-1 ring-white/20 ring-inset">D</span>
                </PrimaryButton>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <p className="mt-2 flex gap-1.5 text-[10.5px] leading-snug text-zinc-500">
          <MousePointerClick className="mt-px size-3 shrink-0" />
          Drag corners to edit · click a midpoint to add one · right-click (or Shift-click) to delete · click an edge to set the road.
        </p>
        {a && (
          <div data-tour="metrics" className="mt-3">
            <KpiGrid cols={2}>
              <Kpi label="Land area" v={a.L} unit="m²" />
              <KpiText label="Thai units" value={<>{rai(a.L)} <span className="text-[11px] font-medium text-zinc-400">rai</span></>} hint="rai-ngan-sq wah · 1 rai = 1,600 m² · 1 ngan = 400 m² · 1 sq wah = 4 m²" />
              <Kpi label="Perimeter" v={a.perimeter} d={1} unit="m" />
              <Kpi label="Corners" v={s.plot.length} />
            </KpiGrid>
          </div>
        )}
      </Step>

      <Step n="02" title="Facing road" tour="road" right={a && <span className="font-mono text-[10px] text-zinc-400">{roads.length} edge{roads.length === 1 ? "" : "s"}</span>}>
        {a && (
          <ul className="space-y-1">
            {roads.length === 0 && <li className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[11.5px] text-red-800 ring-1 ring-red-600/20 ring-inset">No road detected — click a plot edge on the map to set one.</li>}
            {a.site.edges.map((e, i) =>
              e.road ? (
                <li key={i} className="flex items-center gap-2 rounded-lg bg-zinc-900/[0.03] px-2.5 py-1.5 text-[11.5px] ring-1 ring-zinc-900/[0.05] ring-inset">
                  <span className="h-3.5 w-1 shrink-0 rounded-full bg-red-500/70" />
                  <span className="truncate font-medium text-zinc-800">{e.name || "Road"}</span>
                  {e.src !== "auto" && <span className="shrink-0 rounded bg-amber-100 px-1 text-[9.5px] font-semibold text-amber-800">{e.src}</span>}
                  <span className="num ml-auto shrink-0 font-semibold text-zinc-900">
                    {fmt(e.w, e.w % 1 ? 1 : 0)}
                    <span className="ml-0.5 font-normal text-zinc-400">m wide</span>
                  </span>
                </li>
              ) : null,
            )}
          </ul>
        )}
        <AnimatePresence initial={false}>
          {sel !== null && siteEdge ? (
            <motion.div
              key="edge"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.25, ease: EASE }}
              className="overflow-hidden"
            >
              <div className="mt-2 rounded-xl bg-white p-2.5 text-[11.5px] ring-1 ring-amber-500/40 ring-inset">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold text-zinc-900">Edge {sel + 1}</span>
                  <button onClick={() => s.setOverride(sel, null)} className="text-[11px] font-medium text-teal-700 hover:text-teal-900">
                    Reset to detected
                  </button>
                </div>
                <label className="flex items-center justify-between gap-2">
                  Faces a public road
                  <Switch size="sm" label="Faces a public road" on={siteEdge.road} onChange={(v) => s.setOverride(sel, { road: v, w: siteEdge.w || 8 })} />
                </label>
                {siteEdge.road && (
                  <label className="mt-2 flex items-center justify-between gap-2">
                    Road width
                    <span className="flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        max={100}
                        step={0.5}
                        value={siteEdge.w}
                        onChange={(ev) => {
                          const w = Number(ev.target.value);
                          if (Number.isFinite(w)) s.setOverride(sel, { road: true, w: Math.min(100, Math.max(1, w)) });
                        }}
                        className="num w-16 rounded-lg bg-white px-2 py-1 text-right ring-1 ring-zinc-900/15 ring-inset focus:ring-2 focus:ring-teal-500/50 focus:outline-none"
                      />
                      <span className="text-zinc-500">m</span>
                    </span>
                  </label>
                )}
              </div>
            </motion.div>
          ) : (
            <p className="mt-2 text-[10.5px] leading-snug text-zinc-500">Detected from BMA road centrelines (within 20 m, parallel). Click an edge on the map to override.</p>
          )}
        </AnimatePresence>
      </Step>

      <Step n="03" title="Building type" tour="type">
        <div className="relative">
          <select
            value={s.type}
            onChange={(e) => s.setType(e.target.value as never)}
            className="w-full appearance-none rounded-xl bg-white px-3 py-2 pr-8 text-[13px] font-medium text-zinc-900 ring-1 ring-zinc-900/10 ring-inset focus:ring-2 focus:ring-teal-500/50 focus:outline-none"
          >
            {BUILDING_TYPES.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
          <svg viewBox="0 0 16 16" className="pointer-events-none absolute top-1/2 right-3 size-3.5 -translate-y-1/2 text-zinc-400">
            <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div className="mt-3">
          <div className="mb-1.5 flex items-baseline justify-between text-[11.5px]">
            <span className="text-zinc-600">FAR bonus</span>
            <span className="font-semibold text-zinc-900">
              +<Num v={s.bonus * 100} />%
            </span>
          </div>
          <Range label="FAR bonus" min={0} max={0.2} step={0.01} value={s.bonus} onChange={s.setBonus} />
          <p className="mt-1.5 text-[10.5px] leading-snug text-zinc-500">MR56 cl. 57 bonuses (e.g. public open space, rainwater retention) up to 20%; declared by user.</p>
        </div>
      </Step>

      <Step n="04" title="Rules" tour="rules" right={<span className="text-[10.5px] text-zinc-400">toggle to see effect</span>}>
        <ul className="-mx-1.5">
          {RULES.map((r) => {
            const on = s.enabled[r.id];
            return (
              <li
                key={r.id}
                onMouseEnter={() => s.setHoverRule(r.id)}
                onMouseLeave={() => s.setHoverRule(null)}
                title={`${r.formula}\nSource: ${r.source}`}
                className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-[11.5px] transition-colors hover:bg-teal-50/60"
              >
                <span className="w-5 shrink-0 font-mono text-[10px] text-zinc-400">R{String(r.n).padStart(2, "0")}</span>
                <span className={`min-w-0 flex-1 truncate transition-colors ${on ? "text-zinc-800" : "text-zinc-400 line-through decoration-zinc-300"}`}>{r.title}</span>
                {r.shapesSpace && <span className="shrink-0 rounded-full bg-teal-50 px-1.5 text-[9px] font-semibold text-teal-700 ring-1 ring-teal-600/15 ring-inset" title="Shapes the allowed space on the map">3D</span>}
                <Switch size="sm" label={r.title} on={on} onChange={() => s.toggleRule(r.id)} />
              </li>
            );
          })}
        </ul>
      </Step>
    </div>
  );
}
