import { X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import type { SiteData } from "../analysis";
import { ZONE } from "../domain/rules";
import { useStore } from "../store";
import { EASE } from "./kit";

function H({ children }: { children: React.ReactNode }) {
  return <h3 className="mt-6 mb-2 font-mono text-[10.5px] font-medium tracking-[0.08em] text-zinc-500 uppercase">{children}</h3>;
}

function L({ items }: { items: React.ReactNode[] }) {
  return (
    <ul className="space-y-2">
      {items.map((t, i) => (
        <li key={i} className="flex gap-2.5 text-[13px] leading-relaxed text-zinc-700">
          <span className="mt-[9px] size-1 shrink-0 rounded-full bg-teal-600" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

export function Drawer({ data }: { data: SiteData }) {
  const open = useStore((s) => s.drawerOpen);
  const setDrawer = useStore((s) => s.setDrawer);
  const p = data.provenance;
  return (
    <AnimatePresence>
      {open && (
        <motion.div key="drawer" className="absolute inset-0 z-40 flex justify-end" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <div className="absolute inset-0 bg-zinc-950/25 backdrop-blur-[2px]" onClick={() => setDrawer(false)} />
          <motion.aside
            data-cursor
            role="dialog"
            aria-label="Assumptions and data sources"
            initial={{ x: 40, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 40, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="pp-scroll relative m-3 w-[480px] overflow-y-auto rounded-2xl bg-white p-6 shadow-[0_24px_64px_-12px_rgba(0,0,0,.35)] ring-1 ring-zinc-900/10"
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="font-mono text-[10.5px] tracking-[0.08em] text-teal-700 uppercase">Method</div>
                <h2 className="mt-1 text-xl font-semibold tracking-tight text-zinc-900">Assumptions &amp; data sources</h2>
              </div>
              <button onClick={() => setDrawer(false)} aria-label="Close" className="grid size-8 place-items-center rounded-lg text-zinc-500 ring-1 ring-zinc-900/10 ring-inset hover:bg-zinc-50 hover:text-zinc-900">
                <X className="size-4" />
              </button>
            </div>
            <H>Data</H>
            <L
              items={[
                <>
                  Zoning, buildings and roads: Bangkok Metropolitan Administration City Planning Dept. (ข้อมูล: สำนักผังเมือง กรุงเทพมหานคร), cpudgiapp.bangkok.go.th, fetched {p.fetched}. Licence not stated.
                </>,
                <>
                  {p.counts.buildings} buildings: {p.height_source.storeys} with surveyed storeys (height = 4.5 m + 3.2 m per extra floor), {p.height_source.default} without (assumed 2 floors, shown lighter). Survey 2008–2017; recent towers may be missing.
                </>,
                <>
                  {p.counts.roads} road segments: {p.width_source.ROAD_WIDTH} with right-of-way width, {p.width_source.SURFACE_WIDTH} with surface width only. Small sois are not in the city layer; set them by clicking an edge.
                </>,
                "Base map: OpenFreeMap / OpenStreetMap contributors.",
              ]}
            />
            <H>Rules implemented (zone {ZONE.code})</H>
            <L
              items={[
                "Bangkok Comprehensive Plan B.E. 2556 (2013) — still in force; 4th revision not enacted.",
                "Building Control Act ordinances: BB44 (B.E. 2544), Ministerial Regulations 33 and 55.",
              ]}
            />
            <H>Assumptions</H>
            <L
              items={[
                "Setbacks and the height plane are measured as the shortest distance to each plot edge (edge treated as the road boundary).",
                "Each concept is tested under low-rise and high-rise rules; the larger compliant result is shown.",
                "“Your brief” is not fitted: the plot outline is scaled to your coverage and stacked to your floor count, then checked against every rule.",
                "Low-rise schemes are capped below 10,000 m² to stay outside the large-building rules.",
                "Open space 30% (residential, incl. mixed) / 10% (hotel, office, retail); MR55 largest-floor base also checked, stricter applies.",
                "Hotel rooms estimated as GFA × efficiency ÷ 36 m². Mixed-use retail = ground floor.",
                "Parking, balconies and roof decks are not separated in GFA (unconfirmed treatment).",
                "Station distances use approximate station centres.",
                "Not covered: airport height limits, conservation areas, EIA, parking ratios.",
              ]}
            />
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
