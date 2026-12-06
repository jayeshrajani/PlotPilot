import "@fontsource-variable/geist";
import "@fontsource-variable/geist-mono";
import type { Map as MLMap } from "maplibre-gl";
import { BookOpen, Box, Check, CircleHelp, Download, Eye, Link2, Loader2, ScanEye, Square } from "lucide-react";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { useAnalysis, useSiteData } from "./analysis";
import { ZONE } from "./domain/rules";
import { flyCamera, MapView, type CameraPreset } from "./map/MapView";
import { useStore } from "./store";
import { Compare } from "./ui/Compare";
import { cursorFxAllowed, initCursorFx } from "./ui/cursor";
import { Drawer } from "./ui/Drawer";
import { EASE, GhostButton, Glass, Segmented } from "./ui/kit";
import { LeftPanel } from "./ui/LeftPanel";
import { RightPanel } from "./ui/RightPanel";
import { Tour } from "./ui/Tour";

const LEFT_W = 300;
const RIGHT_W = 384;
const GAP = 12;

function Logo() {
  return (
    <svg viewBox="0 0 32 32" className="size-8 shrink-0" aria-hidden>
      <rect width="32" height="32" rx="9" className="fill-zinc-900" />
      <path d="M8 21.5 16 25l8-3.5-8-3.5z" className="fill-teal-400/40" />
      <path d="M12 20V10l4-1.8 4 1.8v10l-4 1.8z" className="fill-teal-500" />
      <path d="M16 8.2V21.8L12 20V10z" className="fill-teal-700" />
      <path d="M12 10l4-1.8 4 1.8-4 1.8z" className="fill-teal-300" />
    </svg>
  );
}

function Legend() {
  const sw = "inline-block size-2.5 shrink-0 rounded-[3px]";
  const items: [string, string][] = [
    ["bg-teal-400/50 ring-1 ring-teal-500/40", "Allowed space"],
    ["bg-teal-700", "Concept massing"],
    ["bg-red-500/50", "Road setback"],
    ["bg-violet-500/50", "Side / rear"],
    ["bg-slate-400", "BMA building"],
    ["bg-slate-300", "Height estimated"],
  ];
  return (
    <div className="pp-glass grid grid-cols-[auto_auto] gap-x-4 gap-y-1 rounded-xl px-3 py-2 text-[10.5px] text-zinc-600">
      {items.map(([c, l]) => (
        <span key={l} className="flex items-center gap-1.5 whitespace-nowrap">
          <span className={`${sw} ${c}`} /> {l}
        </span>
      ))}
    </div>
  );
}

function LayerToggle({ on, onClick, icon, label }: { on: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-medium transition-colors ${on ? "bg-teal-50 text-teal-800 ring-1 ring-teal-600/25 ring-inset" : "text-zinc-500 hover:text-zinc-800"}`}
    >
      {icon}
      {label}
    </button>
  );
}

const enter = (d: number) => ({
  initial: { opacity: 0, y: 8, filter: "blur(4px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  transition: { duration: 0.5, delay: d, ease: EASE },
});

export default function App() {
  const { data, error } = useSiteData();
  const analysis = useAnalysis(data);
  const s = useStore();
  const [map, setMap] = useState<MLMap | null>(null);
  const [cam, setCam] = useState<CameraPreset>("oblique");
  const copied = useRef(0);
  const [toast, setToast] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const st = useStore.getState();
      if (e.key === "Escape") {
        if (st.drawerOpen) st.setDrawer(false);
        else if (st.mode === "draw") st.setMode("edit");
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

  useEffect(() => {
    if (!cursorFxAllowed()) return;
    let off: (() => void) | undefined;
    let dead = false;
    initCursorFx()
      .then((f) => (dead ? f() : (off = f)))
      .catch(() => {});
    return () => {
      dead = true;
      off?.();
    };
  }, []);

  // Keep the plot centred in the visible gap between the floating panels.
  useEffect(() => {
    map?.setPadding({ top: 64, left: LEFT_W + GAP * 2, right: RIGHT_W + GAP * 2, bottom: 96 });
  }, [map]);

  const camera = (p: CameraPreset) => {
    setCam(p);
    if (map) flyCamera(map, s.plot, p);
  };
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
    setToast(true);
    copied.current = window.setTimeout(() => setToast(false), 2000);
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative h-full overflow-hidden bg-zinc-100" style={{ "--pp-l": `${LEFT_W + GAP * 2}px`, "--pp-r": `${RIGHT_W + GAP * 2}px` } as React.CSSProperties}>
        <div data-tour="map" className="absolute inset-0">
          {data ? (
            <MapView data={data} analysis={analysis} onMap={setMap} />
          ) : (
            <div className="pp-blueprint grid h-full place-items-center">
              <div className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] text-zinc-600 shadow-sm ring-1 ring-zinc-900/10">
                {error ? (
                  `Could not load site data: ${error}`
                ) : (
                  <>
                    <Loader2 className="size-4 animate-spin text-teal-600" /> Loading Bangkok site data…
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col gap-3 p-3">
          <header className="flex h-[52px] shrink-0 items-stretch gap-3">
            <Glass {...enter(0)} className="flex items-center gap-2.5 rounded-2xl px-2.5" style={{ width: LEFT_W }}>
              <Logo />
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="text-[14px] font-semibold tracking-tight text-zinc-900">PlotPilot</span>
                  <span className="rounded-md bg-zinc-900 px-1.5 py-px font-mono text-[9.5px] font-medium text-teal-300">{ZONE.code}</span>
                </div>
                <div className="truncate text-[10.5px] text-zinc-500">Bangkok feasibility · Sukhumvit Soi 2–12</div>
              </div>
            </Glass>

            <div className="flex min-w-0 flex-1 justify-center">
              <Glass {...enter(0.05)} className="flex items-center gap-1.5 rounded-2xl px-1.5">
                <div data-tour="camera">
                  <Segmented
                    id="cam"
                    value={cam}
                    onChange={camera}
                    options={[
                      { id: "top", label: "Top", icon: <Square className="size-3.5" /> },
                      { id: "oblique", label: "Oblique", icon: <Box className="size-3.5" /> },
                      { id: "street", label: "Street", icon: <ScanEye className="size-3.5" /> },
                    ]}
                  />
                </div>
                <span className="h-5 w-px bg-zinc-900/10" />
                <LayerToggle on={s.show.envelope} onClick={() => s.setShow("envelope", !s.show.envelope)} icon={<Eye className="size-3.5" />} label="Allowed" />
                <LayerToggle on={s.show.concept} onClick={() => s.setShow("concept", !s.show.concept)} icon={<Box className="size-3.5" />} label="Concept" />
              </Glass>
            </div>

            <Glass {...enter(0.1)} className="flex items-center justify-end gap-1.5 rounded-2xl px-2" style={{ width: RIGHT_W }}>
              <GhostButton data-tour="help" onClick={() => window.dispatchEvent(new Event("pp-start-tour"))} title="Guided tour">
                <CircleHelp className="size-3.5" /> Tour
              </GhostButton>
              <div data-tour="export" className="flex items-center gap-1.5">
                <GhostButton magnet onClick={snapshot} title="Download the map view as PNG">
                  <Download className="size-3.5" /> PNG
                </GhostButton>
                <GhostButton magnet onClick={share} title="Copy a link to this exact scenario">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span key={String(toast)} initial={{ opacity: 0, y: 3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -3 }} transition={{ duration: 0.15 }} className="inline-flex items-center gap-1.5">
                      {toast ? <Check className="size-3.5 text-teal-600" /> : <Link2 className="size-3.5" />}
                      {toast ? "Copied" : "Share"}
                    </motion.span>
                  </AnimatePresence>
                </GhostButton>
              </div>
              <button
                data-magnet
                onClick={() => s.setDrawer(true)}
                className="inline-flex items-center gap-1.5 rounded-[10px] bg-zinc-900 px-2.5 py-1.5 text-[12px] font-medium text-white shadow-[inset_0_1px_0_rgba(255,255,255,.15),0_2px_6px_-2px_rgba(0,0,0,.4)] hover:bg-zinc-800"
              >
                <BookOpen className="size-3.5" /> Assumptions
              </button>
            </Glass>
          </header>

          <div className="flex min-h-0 flex-1 gap-3">
            <Glass {...enter(0.08)} className="flex flex-col overflow-hidden rounded-2xl" style={{ width: LEFT_W }}>
              <LeftPanel a={analysis} map={map} />
              <footer className="flex shrink-0 items-center gap-2 border-t border-zinc-900/[0.06] bg-zinc-50/70 px-4 py-2 text-[10px] text-zinc-500">
                <span className="truncate" title="Zoning, buildings and roads: BMA City Planning Dept.">
                  ข้อมูล: สำนักผังเมือง กรุงเทพมหานคร
                </span>
                {analysis && (
                  <span className="num ml-auto shrink-0 font-mono text-zinc-400" title="Time to recompute site, envelopes, concepts and checks">
                    {analysis.ms.toFixed(0)} ms
                  </span>
                )}
              </footer>
            </Glass>

            <div className="relative flex min-w-0 flex-1 flex-col justify-between">
              <div className="pointer-events-none flex items-start justify-between gap-3">
                <motion.div {...enter(0.2)}>
                  <Legend />
                </motion.div>
                <AnimatePresence>
                  {s.message && (
                    <motion.div
                      key={s.message}
                      initial={{ opacity: 0, y: -8, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -8, scale: 0.97 }}
                      transition={{ duration: 0.25, ease: EASE }}
                      role="alert"
                      className="max-w-sm rounded-xl bg-red-600 px-3 py-2 text-[12.5px] font-medium text-white shadow-[0_8px_24px_-6px_rgba(220,38,38,.6)]"
                    >
                      {s.message}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
              {analysis && (
                <Glass {...enter(0.25)} data-tour="compare" className="rounded-2xl">
                  <Compare a={analysis} />
                </Glass>
              )}
            </div>

            <Glass {...enter(0.12)} className="flex flex-col overflow-hidden rounded-2xl" style={{ width: RIGHT_W }}>
              {analysis ? (
                <RightPanel a={analysis} />
              ) : (
                <div className="space-y-3 p-4">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="pp-skeleton h-14 rounded-xl" />
                  ))}
                </div>
              )}
            </Glass>
          </div>
        </div>
        {data && <Drawer data={data} />}
        <Tour map={map} />
      </div>
    </MotionConfig>
  );
}
