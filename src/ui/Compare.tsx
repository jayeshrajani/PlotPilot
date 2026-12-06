import { motion } from "motion/react";
import type { Analysis } from "../analysis";
import type { ConceptKind } from "../domain/concepts";
import { ZONE } from "../domain/rules";
import { useStore } from "../store";
import { Badge, fmt } from "./kit";

const SHORT: Record<ConceptKind, string> = { podium: "Podium", slab: "Slab", courtyard: "Courtyard", brief: "Your brief" };

export function Compare({ a }: { a: Analysis }) {
  const selected = useStore((s) => s.selected);
  const setSelected = useStore((s) => s.setSelected);
  const cap = ZONE.far * (1 + a.inp.bonus) * a.L;
  const scale = Math.max(cap, ...a.concepts.map((c) => c.concept.gfa)) * 1.04;
  return (
    <div className="grid grid-cols-4 gap-1.5 p-1.5">
      {a.concepts.map((c) => {
        const k = c.concept;
        const on = selected === k.kind;
        const brief = k.kind === "brief";
        const over = k.gfa > cap + 1e-6;
        const n = c.rows.filter((r) => r.status === "fail").length;
        return (
          <button
            key={k.kind}
            onClick={() => setSelected(k.kind)}
            className={`relative min-w-0 rounded-[11px] px-2.5 py-2 text-left transition-colors ${on ? "bg-white shadow-[0_1px_2px_rgba(0,0,0,.06),0_4px_12px_-4px_rgba(0,0,0,.12)] ring-1 ring-zinc-900/[0.08]" : "hover:bg-white/60"}`}
          >
            {on && <motion.span layoutId="pp-cmp" transition={{ type: "spring", stiffness: 500, damping: 40 }} className={`absolute inset-x-3 top-0 h-0.5 rounded-b-full ${brief ? "bg-amber-500" : "bg-teal-600"}`} />}
            <div className="flex items-center gap-1.5">
              <span className={`size-1.5 shrink-0 rounded-full ${brief ? "bg-amber-500" : "bg-teal-600"}`} />
              <span className="truncate text-[11.5px] font-semibold text-zinc-900" title={k.name}>
                {SHORT[k.kind]}
              </span>
              <span className="ml-auto" title={!k.floors.length ? "Not feasible" : c.verdict === "pass" ? "Passes every check" : `Fails${n ? ` ${n} rule${n > 1 ? "s" : ""}` : " a site check"}`}>
                {!k.floors.length ? <Badge tone="na">N/A</Badge> : c.verdict === "pass" ? <Badge tone="pass">{null}</Badge> : <Badge tone="fail">{n || null}</Badge>}
              </span>
            </div>
            <div className="relative mt-2 h-1.5 rounded-full bg-zinc-900/[0.06]" title={`GFA vs FAR cap (${fmt(cap)} m²)`}>
              <motion.div
                className={`absolute inset-y-0 left-0 rounded-full ${over ? "bg-red-500" : brief ? "bg-amber-500" : "bg-teal-600"}`}
                initial={false}
                animate={{ width: `${(k.gfa / scale) * 100}%` }}
                transition={{ type: "spring", stiffness: 180, damping: 26 }}
              />
              <span className="absolute -top-0.5 -bottom-0.5 w-px bg-zinc-900/50" style={{ left: `${(cap / scale) * 100}%` }} />
            </div>
            <div className="num mt-1.5 flex justify-between gap-1 text-[10.5px] text-zinc-500">
              <span className="truncate">
                <b className={`font-semibold ${over ? "text-red-600" : "text-zinc-800"}`}>{fmt(k.gfa)}</b> m²
              </span>
              <span className="shrink-0">
                {k.floors.length} fl · {fmt(k.height, 0)} m
              </span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
