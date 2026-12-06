import type { Map as MLMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { useAnalysis, useSiteData, type Analysis, type ConceptResult, type SiteData } from "./analysis";
import type { CheckRow } from "./domain/checklist";
import { BUILDING_TYPES, RULES, ZONE, typeInfo, roadSetback, sideSetback } from "./domain/rules";
import { userEdgeIndex } from "./domain/site";
import { flyCamera, MapView, type CameraPreset } from "./map/MapView";
import { PRESETS, useStore } from "./store";

const fmt = (v: number, d = 0) => v.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });

function rai(m2: number) {
  const r = Math.floor(m2 / 1600);
  const ngan = Math.floor((m2 - r * 1600) / 400);
  const wah = (m2 - r * 1600 - ngan * 400) / 4;
  return `${r}-${ngan}-${wah.toFixed(0)} rai`;
}

function Section({ title, children, right }: { title: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="border-b border-slate-200 px-4 py-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">{title}</h3>
        {right}
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div title={hint} className="rounded-md bg-slate-50 px-2 py-1.5">
      <div className="text-[10px] text-slate-500 uppercase">{label}</div>
      <div className="num text-sm font-semibold">{value}</div>
    </div>
  );
}

function LeftPanel({ a, map }: { a: Analysis | null; map: MLMap | null }) {
  const s = useStore();
  const edgeCount = s.plot.length;
  const sel = s.selectedEdge;
  const siteEdge = a && sel !== null ? a.site.edges[userEdgeIndex(sel, s.plot)] : null;

  return (
    <aside className="flex w-[300px] shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white">
      <Section title="1 · Plot">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                s.setPlot(p.plot);
                s.setMode("edit");
                if (map) flyCamera(map, p.plot, "oblique");
              }}
              className="rounded-md border border-slate-200 px-2 py-1 text-xs hover:border-teal-600 hover:text-teal-700"
            >
              {p.label}
            </button>
          ))}
        </div>
        {s.mode === "draw" ? (
          <div className="rounded-md bg-amber-50 p-2 text-xs text-amber-900">
            Click to add corners ({s.draft.length}). Click the first corner, double-click or press Enter to finish; Esc cancels.
            <div className="mt-1.5 flex gap-1.5">
              <button disabled={s.draft.length < 3} onClick={() => s.setPlot(s.draft) && s.setMode("edit")} className="rounded bg-amber-600 px-2 py-1 text-white disabled:opacity-40">
                Finish
              </button>
              <button onClick={() => s.setDraft(s.draft.slice(0, -1))} className="rounded border border-amber-300 px-2 py-1">
                Undo
              </button>
              <button onClick={() => s.setMode("edit")} className="rounded border border-amber-300 px-2 py-1">
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button onClick={() => s.setMode("draw")} className="w-full rounded-md bg-teal-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-teal-800">
            Draw a new plot
          </button>
        )}
        <p className="mt-2 text-[11px] leading-snug text-slate-500">Drag corners to edit · click a midpoint to add a corner · right-click (or Shift-click) a corner to delete · click an edge to set the road.</p>
        {a && (
          <div className="mt-2 grid grid-cols-2 gap-1.5">
            <Stat label="Land area" value={`${fmt(a.L)} m²`} />
            <Stat label="Thai units" value={rai(a.L)} hint="1 rai = 1,600 m² · 1 ngan = 400 m² · 1 sq wah = 4 m²" />
            <Stat label="Perimeter" value={`${fmt(a.perimeter, 1)} m`} />
            <Stat label="Corners" value={String(edgeCount)} />
          </div>
        )}
      </Section>

      <Section title="2 · Facing road">
        {a && (
          <ul className="space-y-1 text-xs">
            {a.site.edges.map((e, i) =>
              e.road ? (
                <li key={i} className="flex justify-between rounded bg-red-50 px-2 py-1 text-red-900">
                  <span className="truncate">{e.name || "Road"}</span>
                  <span className="num shrink-0 font-semibold">
                    W {e.w} m {e.src !== "auto" && <span className="font-normal text-red-700">({e.src})</span>}
                  </span>
                </li>
              ) : null,
            )}
          </ul>
        )}
        {sel !== null && siteEdge ? (
          <div className="mt-2 rounded-md border border-amber-300 bg-amber-50 p-2 text-xs">
            <div className="mb-1 font-semibold">Edge {sel + 1}</div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={siteEdge.road} onChange={(ev) => s.setOverride(sel, { road: ev.target.checked, w: siteEdge.w || 8 })} />
              Faces a public road
            </label>
            {siteEdge.road && (
              <label className="mt-1.5 flex items-center gap-2">
                Road width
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
                  className="num w-20 rounded border border-slate-300 px-1.5 py-0.5"
                />
                m
              </label>
            )}
            <button onClick={() => s.setOverride(sel, null)} className="mt-1.5 text-teal-700 underline">
              Reset to detected
            </button>
          </div>
        ) : (
          <p className="mt-1 text-[11px] text-slate-500">Detected from BMA road centrelines (within 20 m, parallel). Click an edge on the map to override.</p>
        )}
      </Section>

      <Section title="3 · Building type">
        <select value={s.type} onChange={(e) => s.setType(e.target.value as never)} className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm">
          {BUILDING_TYPES.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
        </select>
        <label className="mt-2 block text-xs text-slate-600">
          FAR bonus B: <span className="num font-semibold">{(s.bonus * 100).toFixed(0)}%</span>
          <input type="range" min={0} max={0.2} step={0.01} value={s.bonus} onChange={(e) => s.setBonus(Number(e.target.value))} className="w-full accent-teal-700" />
        </label>
        <p className="text-[11px] text-slate-500">MR56 cl. 57 bonuses (e.g. public open space, rainwater retention) up to 20%; declared by user.</p>
      </Section>

      <Section title="4 · Rules (toggle to see effect)">
        <ul className="space-y-0.5">
          {RULES.map((r) => (
            <li key={r.id} onMouseEnter={() => s.setHoverRule(r.id)} onMouseLeave={() => s.setHoverRule(null)} className="flex items-center gap-2 rounded px-1 py-0.5 text-xs hover:bg-slate-50">
              <input type="checkbox" checked={s.enabled[r.id]} onChange={() => s.toggleRule(r.id)} className="accent-teal-700" />
              <span className="num w-4 text-slate-400">{r.n}</span>
              <span className={s.enabled[r.id] ? "" : "text-slate-400 line-through"}>{r.title}</span>
              {r.shapesSpace && <span className="ml-auto rounded bg-teal-50 px-1 text-[9px] text-teal-700">shapes</span>}
            </li>
          ))}
        </ul>
      </Section>
    </aside>
  );
}

const STATUS: Record<CheckRow["status"], string> = {
  pass: "bg-emerald-100 text-emerald-800",
  fail: "bg-red-100 text-red-800",
  na: "bg-slate-100 text-slate-500",
  declared: "bg-sky-100 text-sky-800",
  off: "bg-slate-100 text-slate-400",
};

function RightPanel({ a }: { a: Analysis }) {
  const s = useStore();
  const cr = a.concepts.find((c) => c.concept.kind === s.selected) ?? a.concepts[0];
  const regime = cr.concept.regime;
  const maxW = Math.max(0, ...a.site.edges.filter((e) => e.road).map((e) => e.w));
  return (
    <aside className="flex w-[380px] shrink-0 flex-col overflow-y-auto border-l border-slate-200 bg-white">
      <Section title={`Applicable rules · ${ZONE.code} (${ZONE.thai})`}>
        <div className="grid grid-cols-3 gap-1.5">
          <Stat label="Max FAR" value={`${fmt(ZONE.far * (1 + s.bonus), 2)}`} hint="MR56 cl. 17" />
          <Stat label="Max GFA" value={`${fmt(ZONE.far * (1 + s.bonus) * a.L)} m²`} />
          <Stat label="OSR" value="4% of GFA" hint="MR56 cl. 17" />
          <Stat label="Road setback" value={`${fmt(roadSetback(maxW, regime), 1)} m`} hint={`W = ${maxW} m, ${regime}-rise`} />
          <Stat label="Side / rear" value={`${sideSetback(regime === "low" ? 22 : 30, regime)} m`} />
          <Stat label="Height" value={`≤ 2·(s+${maxW})`} hint="BB44 cl. 49 — no fixed zone height cap in Y.10" />
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Rule set: <b>{regime === "high" ? "high-rise (≥ 23 m or ≥ 10,000 m²)" : "low-rise (< 23 m, < 10,000 m²)"}</b>; the tool tries both and keeps the larger. Nearest station: {a.station.name} ({fmt(a.station.m)} m).
          {!a.highRiseAllowed && " High-rise blocked: needs frontage ≥ 12 m on a road ≥ 10 m."}
        </p>
      </Section>
      <Section title="Concepts">
        <div className="flex gap-1">
          {a.concepts.map((c) => (
            <button
              key={c.concept.kind}
              onClick={() => s.setSelected(c.concept.kind)}
              className={`flex-1 rounded-md border px-2 py-1.5 text-left text-xs ${c.concept.kind === s.selected ? "border-teal-600 bg-teal-50" : "border-slate-200"}`}
            >
              <div className="font-semibold">{c.concept.name}</div>
              <div className={c.verdict === "pass" ? "text-emerald-700" : "text-red-700"}>{c.concept.floors.length ? (c.verdict === "pass" ? "✓ Passes" : "✗ Fails") : "Not feasible"}</div>
            </button>
          ))}
        </div>
        <Totals c={cr} a={a} />
      </Section>
      <Section title="Checklist">
        <table className="w-full text-[11px]">
          <tbody>
            {cr.rows.map((r) => (
              <tr key={r.id} className="border-b border-slate-100 align-top" title={`${r.formula}\nSource: ${r.source}`} onMouseEnter={() => s.setHoverRule(r.id)} onMouseLeave={() => s.setHoverRule(null)}>
                <td className="py-1 pr-1 text-slate-400">{r.n}</td>
                <td className="py-1 pr-1">
                  <div className="font-medium">{r.title}</div>
                  <div className="text-slate-500">
                    {r.actual} · limit {r.limit}
                  </div>
                  <div className="text-[10px] text-slate-400">{r.source}</div>
                </td>
                <td className="py-1 text-right whitespace-nowrap">
                  <span className={`rounded px-1.5 py-0.5 font-semibold ${STATUS[r.status]}`}>{r.status === "off" ? (r.wouldFail ? "off · would fail" : "off") : r.status === "na" ? "n/a" : r.status}</span>
                  {r.status !== "na" && r.margin !== "—" && <div className="num mt-0.5 text-[10px] text-slate-500">margin {r.margin}</div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <label className="mt-2 flex items-center gap-2 text-xs">
          <input type="checkbox" checked={s.decl.permeable} onChange={(e) => s.setDecl({ permeable: e.target.checked })} />
          Developer declares ≥ 50% of open space is permeable (rule 3)
        </label>
      </Section>
    </aside>
  );
}

function Totals({ c, a }: { c: ConceptResult; a: Analysis }) {
  const k = c.concept;
  const O = a.L - k.footprint;
  if (!k.floors.length) return <p className="mt-2 rounded bg-red-50 p-2 text-xs text-red-800">{k.stoppedBy}</p>;
  return (
    <div className="mt-2">
      <div className="grid grid-cols-3 gap-1.5">
        <Stat label="GFA" value={`${fmt(k.gfa)} m²`} hint="Sum of exact clipped floor plates" />
        <Stat label="FAR" value={fmt(k.gfa / a.L, 2)} hint="GFA ÷ land area" />
        <Stat label="Sellable" value={`${fmt(k.gfa * typeInfo(a.inp.type).efficiency)} m²`} hint={`Efficiency ${typeInfo(a.inp.type).efficiency * 100}% (assumption)`} />
        <Stat label="Floors" value={String(k.floors.length)} />
        <Stat label="Height" value={`${fmt(k.height, 1)} m`} hint="Ground 4.5 m + typical floors" />
        <Stat label="Footprint" value={`${fmt(k.footprint)} m²`} />
        <Stat label="Open space" value={`${fmt(O)} m²`} hint="Land area − footprint" />
        <Stat label="Permeable ≥" value={`${fmt(O / 2)} m²`} />
        <Stat label="Coverage" value={`${fmt((k.footprint / a.L) * 100, 1)}%`} />
      </div>
      <p className="mt-1.5 text-[11px] text-slate-500">
        Stopped by: <b>{k.stoppedBy}</b>
        {k.note ? ` · ${k.note}` : ""}
      </p>
    </div>
  );
}

function Compare({ a }: { a: Analysis }) {
  const s = useStore();
  const maxG = Math.max(1, ...a.concepts.map((c) => c.concept.gfa));
  return (
    <div className="flex gap-2 border-t border-slate-200 bg-white p-2">
      {a.concepts.map((c) => (
        <button key={c.concept.kind} onClick={() => s.setSelected(c.concept.kind)} className={`flex-1 rounded-lg border p-2 text-left ${s.selected === c.concept.kind ? "border-teal-600 ring-1 ring-teal-600" : "border-slate-200"}`}>
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">{c.concept.name}</span>
            <span className={`rounded px-1.5 text-[10px] font-semibold ${c.verdict === "pass" ? STATUS.pass : STATUS.fail}`}>{c.concept.floors.length ? c.verdict.toUpperCase() : "N/A"}</span>
          </div>
          <div className="mt-1 h-1.5 rounded bg-slate-100">
            <div className="h-1.5 rounded bg-teal-600" style={{ width: `${(c.concept.gfa / maxG) * 100}%` }} />
          </div>
          <div className="num mt-1 grid grid-cols-4 text-[11px] text-slate-600">
            <span>{fmt(c.concept.gfa)} m²</span>
            <span>FAR {fmt(c.concept.gfa / a.L, 2)}</span>
            <span>{c.concept.floors.length} fl</span>
            <span>{fmt(c.concept.height, 1)} m</span>
          </div>
        </button>
      ))}
    </div>
  );
}

function Drawer({ data }: { data: SiteData }) {
  const s = useStore();
  if (!s.drawerOpen) return null;
  const p = data.provenance;
  return (
    <div className="absolute inset-0 z-30 flex justify-end bg-slate-900/30" onClick={() => s.setDrawer(false)}>
      <div className="h-full w-[460px] overflow-y-auto bg-white p-5 text-sm" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">Assumptions & data sources</h2>
          <button onClick={() => s.setDrawer(false)} className="text-slate-500">
            ✕
          </button>
        </div>
        <h3 className="mt-2 font-semibold">Data</h3>
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          <li>
            Zoning, buildings and roads: Bangkok Metropolitan Administration City Planning Dept. (ข้อมูล: สำนักผังเมือง กรุงเทพมหานคร), cpudgiapp.bangkok.go.th, fetched {p.fetched}. Licence not stated.
          </li>
          <li>
            {p.counts.buildings} buildings: {p.height_source.storeys} with surveyed storeys (height = 4.5 m + 3.2 m per extra floor), {p.height_source.default} without (assumed 2 floors, shown lighter). Survey 2008–2017; recent towers may be missing.
          </li>
          <li>
            {p.counts.roads} road segments: {p.width_source.ROAD_WIDTH} with right-of-way width, {p.width_source.SURFACE_WIDTH} with surface width only. Small sois are not in the city layer; set them by clicking an edge.
          </li>
          <li>Base map: OpenFreeMap / OpenStreetMap contributors.</li>
        </ul>
        <h3 className="mt-3 font-semibold">Rules implemented (zone {ZONE.code})</h3>
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          <li>Bangkok Comprehensive Plan B.E. 2556 (2013) — still in force; 4th revision not enacted.</li>
          <li>Building Control Act ordinances: BB44 (B.E. 2544), Ministerial Regulations 33 and 55.</li>
        </ul>
        <h3 className="mt-3 font-semibold">Assumptions</h3>
        <ul className="list-disc space-y-1 pl-5 text-slate-700">
          <li>Setbacks and the height plane are measured as the shortest distance to each plot edge (edge treated as the road boundary).</li>
          <li>Each concept is tested under low-rise and high-rise rules; the larger compliant result is shown.</li>
          <li>Low-rise schemes are capped below 10,000 m² to stay outside the large-building rules.</li>
          <li>Open space 30% (residential, incl. mixed) / 10% (hotel, office, retail); MR55 largest-floor base also checked, stricter applies.</li>
          <li>Hotel rooms estimated as GFA × efficiency ÷ 36 m². Mixed-use retail = ground floor.</li>
          <li>Parking, balconies and roof decks are not separated in GFA (unconfirmed treatment).</li>
          <li>Station distances use approximate station centres.</li>
          <li>Not covered: airport height limits, conservation areas, EIA, parking ratios.</li>
        </ul>
      </div>
    </div>
  );
}

export default function App() {
  const { data, error } = useSiteData();
  const analysis = useAnalysis(data);
  const s = useStore();
  const [map, setMap] = useState<MLMap | null>(null);
  const copied = useRef(0);
  const [toast, setToast] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useStore.getState();
      if (e.key === "Escape") {
        if (st.mode === "draw") st.setMode("edit");
        return;
      }
      const t = e.target as HTMLElement | null;
      if (e.metaKey || e.ctrlKey || e.altKey || t?.closest("input, select, textarea, button, [contenteditable='true']")) return;
      if (e.key === "Enter" && st.mode === "draw" && st.draft.length >= 3) {
        e.preventDefault();
        if (st.setPlot(st.draft)) st.setMode("edit");
      } else if (e.key.toLowerCase() === "d" && st.mode !== "draw") {
        st.setMode("draw");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const camera = (p: CameraPreset) => map && flyCamera(map, s.plot, p);
  const snapshot = () => {
    if (!map) return;
    const a = document.createElement("a");
    a.href = map.getCanvas().toDataURL("image/png");
    a.download = "plotpilot-concept.png";
    a.click();
  };
  const share = async () => {
    await navigator.clipboard?.writeText(location.href).catch(() => {});
    window.clearTimeout(copied.current);
    setToast("Link copied");
    copied.current = window.setTimeout(() => setToast(""), 2000);
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-12 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4">
        <div className="flex items-center gap-2">
          <div className="grid h-7 w-7 place-items-center rounded-md bg-teal-700 text-sm font-bold text-white">P</div>
          <div className="leading-tight">
            <div className="text-sm font-semibold">PlotPilot</div>
            <div className="text-[10px] text-slate-500">Bangkok feasibility · {ZONE.code} {ZONE.name}</div>
          </div>
        </div>
        {analysis && !analysis.inZone && <span className="rounded bg-amber-100 px-2 py-1 text-xs font-medium text-amber-900">Plot centre is outside {ZONE.code} — results are hypothetical (Y.10 rules applied)</span>}
        <div className="ml-auto flex items-center gap-1.5 text-xs">
          {analysis && <span className="num text-slate-400">recalc {analysis.ms.toFixed(0)} ms</span>}
          {(["top", "oblique", "street"] as CameraPreset[]).map((p) => (
            <button key={p} onClick={() => camera(p)} className="rounded border border-slate-200 px-2 py-1 capitalize hover:bg-slate-50">
              {p}
            </button>
          ))}
          <label className="ml-2 flex items-center gap-1">
            <input type="checkbox" checked={s.show.envelope} onChange={(e) => s.setShow("envelope", e.target.checked)} /> Allowed space
          </label>
          <label className="flex items-center gap-1">
            <input type="checkbox" checked={s.show.concept} onChange={(e) => s.setShow("concept", e.target.checked)} /> Concept
          </label>
          <button onClick={snapshot} className="ml-2 rounded border border-slate-200 px-2 py-1 hover:bg-slate-50">
            Export PNG
          </button>
          <button onClick={share} className="rounded border border-slate-200 px-2 py-1 hover:bg-slate-50">
            {toast || "Share link"}
          </button>
          <button onClick={() => s.setDrawer(true)} className="rounded bg-slate-900 px-2 py-1 text-white">
            Assumptions & sources
          </button>
        </div>
      </header>
      <div className="relative flex min-h-0 flex-1">
        <LeftPanel a={analysis} map={map} />
        <main className="relative flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            {data ? <MapView data={data} analysis={analysis} onMap={setMap} /> : <div className="grid h-full place-items-center text-sm text-slate-500">{error ? `Could not load site data: ${error}` : "Loading Bangkok site data…"}</div>}
            {s.message && <div className="absolute top-3 left-1/2 z-20 -translate-x-1/2 rounded-md bg-red-600 px-3 py-1.5 text-sm text-white shadow">{s.message}</div>}
            <div className="pointer-events-none absolute bottom-8 left-3 rounded-md bg-white/90 px-2 py-1.5 text-[11px] shadow">
              <div className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-teal-400/50" /> Allowed space</div>
              <div className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-teal-700" /> Concept massing</div>
              <div className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-red-500/50" /> Road setback · <span className="inline-block h-2.5 w-2.5 rounded-sm bg-violet-500/50" /> Side/rear</div>
              <div className="flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-400" /> BMA building · <span className="inline-block h-2.5 w-2.5 rounded-sm bg-slate-300" /> height estimated</div>
            </div>
          </div>
          {analysis && <Compare a={analysis} />}
        </main>
        {analysis && <RightPanel a={analysis} />}
        {data && <Drawer data={data} />}
      </div>
    </div>
  );
}
