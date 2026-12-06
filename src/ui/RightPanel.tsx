import { FlaskConical, Minus, Plus, Sparkles, TriangleAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import type { Analysis, ConceptResult } from "../analysis";
import type { CheckRow } from "../domain/checklist";
import { roadSetback, sideSetback, typeInfo, ZONE } from "../domain/rules";
import { useStore } from "../store";
import { Elevation } from "./Elevation";
import { Badge, EASE, Eyebrow, fmt, Kpi, KpiGrid, KpiText, Range, Switch } from "./kit";

const TABS = [
  { id: "site", label: "Site" },
  { id: "concepts", label: "Concepts" },
  { id: "checklist", label: "Checklist" },
  { id: "rules", label: "Zone rules" },
] as const;
type Tab = (typeof TABS)[number]["id"];

const fails = (c: ConceptResult) => c.rows.filter((r) => r.status === "fail").length;

export function verdictBadge(c: ConceptResult) {
  if (!c.concept.floors.length) return <Badge tone="na">N/A</Badge>;
  return c.verdict === "pass" ? <Badge tone="pass">Pass</Badge> : <Badge tone="fail">Fail{fails(c) ? ` · ${fails(c)}` : ""}</Badge>;
}

function Head({ id, title, right, sub }: { id: Tab; title: string; right?: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="mb-2.5 scroll-mt-14" id={`pp-${id}`}>
      <div className="flex items-center gap-2">
        <h3 className="text-[13px] font-semibold tracking-tight text-zinc-900">{title}</h3>
        <div className="ml-auto">{right}</div>
      </div>
      {sub && <p className="mt-0.5 text-[11px] leading-snug text-zinc-500">{sub}</p>}
    </div>
  );
}

function SiteSection({ a }: { a: Analysis }) {
  const bad = a.siteChecks.filter((c) => c.status === "fail").length;
  return (
    <section data-tour="site" className="scroll-mt-12 px-4 pt-3 pb-4">
      <Head
        id="site"
        title="Site"
        right={bad ? <Badge tone="fail">{bad} blocking</Badge> : <Badge tone="pass">{a.siteChecks.length}/{a.siteChecks.length} clear</Badge>}
        sub={bad ? "A failed site check fails every concept, whatever its massing." : "Plot-level conditions shared by every concept."}
      />
      <ul className="space-y-1">
        {a.siteChecks.map((c) => (
          <li
            key={c.id}
            title={c.detail}
            className={`rounded-lg px-2.5 py-1.5 ring-1 ring-inset transition-colors ${c.status === "fail" ? "bg-red-50 ring-red-600/25" : "bg-zinc-900/[0.02] ring-zinc-900/[0.05]"}`}
          >
            <div className="flex items-center gap-2 text-[11.5px]">
              <span className={`size-1.5 shrink-0 rounded-full ${c.status === "fail" ? "bg-red-500" : "bg-emerald-500"}`} />
              <span className={`min-w-0 flex-1 truncate font-medium ${c.status === "fail" ? "text-red-900" : "text-zinc-800"}`}>{c.title}</span>
              <Badge tone={c.status}>{c.status}</Badge>
            </div>
            <p className={`mt-0.5 pl-3.5 text-[10.5px] leading-snug ${c.status === "fail" ? "text-red-800/90" : "truncate text-zinc-500"}`}>{c.detail}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ConceptCard({ c, a, maxH, on }: { c: ConceptResult; a: Analysis; maxH: number; on: boolean }) {
  const setSelected = useStore((s) => s.setSelected);
  const k = c.concept;
  return (
    <button
      onClick={() => setSelected(k.kind)}
      className={`relative flex w-full items-center gap-3 rounded-xl p-2.5 text-left transition-[background-color,box-shadow] ${on ? "pp-glow bg-white shadow-[0_2px_10px_-2px_rgba(15,118,110,.25)]" : "bg-white/60 ring-1 ring-zinc-900/[0.07] ring-inset hover:bg-white"}`}
    >
      <div className="flex h-10 w-9 shrink-0 items-end rounded-md bg-zinc-900/[0.03] px-1 pt-1 ring-1 ring-zinc-900/[0.05] ring-inset">
        <Elevation c={c} L={a.L} maxH={maxH} className="h-full w-full" />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate text-[12.5px] font-semibold text-zinc-900">{k.name}</span>
          <span className="ml-auto">{verdictBadge(c)}</span>
        </div>
        <div className="num mt-0.5 flex gap-2.5 text-[11px] text-zinc-500">
          {k.floors.length ? (
            <>
              <span>
                <b className="font-semibold text-zinc-700">{fmt(k.gfa)}</b> m²
              </span>
              <span>FAR {fmt(k.gfa / a.L, 2)}</span>
              <span>{k.floors.length} fl</span>
              <span className="ml-auto text-zinc-400">{k.regime}-rise</span>
            </>
          ) : (
            <span className="truncate">{k.stoppedBy}</span>
          )}
        </div>
      </div>
    </button>
  );
}

function Stepper({ v, onChange }: { v: number; onChange: (v: number) => void }) {
  const btn = "grid size-6 place-items-center rounded-md text-zinc-600 ring-1 ring-zinc-900/10 ring-inset hover:bg-zinc-900/[0.04] disabled:opacity-30";
  return (
    <span className="flex items-center gap-1">
      <button className={btn} onClick={() => onChange(v - 1)} disabled={v <= 1} aria-label="Fewer floors">
        <Minus className="size-3" />
      </button>
      <input
        type="number"
        min={1}
        max={120}
        value={v}
        aria-label="Floors"
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n) && e.target.value !== "") onChange(n);
        }}
        className="num h-6 w-11 rounded-md bg-white text-center text-[12px] font-semibold ring-1 ring-zinc-900/15 ring-inset focus:ring-2 focus:ring-amber-500/50 focus:outline-none"
      />
      <button className={btn} onClick={() => onChange(v + 1)} disabled={v >= 120} aria-label="More floors">
        <Plus className="size-3" />
      </button>
    </span>
  );
}

function BriefCard({ c, a, maxH, on }: { c: ConceptResult; a: Analysis; maxH: number; on: boolean }) {
  const brief = useStore((s) => s.brief);
  const setBrief = useStore((s) => s.setBrief);
  const setSelected = useStore((s) => s.setSelected);
  return (
    <div
      data-tour="brief"
      onPointerDown={() => !on && setSelected("brief")}
      className={`relative scroll-mt-14 rounded-xl p-2.5 transition-[background-color,box-shadow] ${on ? "pp-glow pp-glow-amber bg-white shadow-[0_2px_10px_-2px_rgba(217,119,6,.25)]" : "bg-amber-50/40 outline-1 outline-amber-600/35 outline-dashed hover:bg-amber-50/70"}`}
    >
      <div className="flex items-center gap-3">
        <div className="flex h-10 w-9 shrink-0 items-end rounded-md bg-amber-500/[0.06] px-1 pt-1 ring-1 ring-amber-600/15 ring-inset">
          <Elevation c={c} L={a.L} maxH={maxH} className="h-full w-full" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[12.5px] font-semibold text-zinc-900">Your brief</span>
            <span className="rounded-full bg-amber-100 px-1.5 py-px text-[9.5px] font-semibold text-amber-800 ring-1 ring-amber-600/20 ring-inset">unfitted</span>
            <span className="ml-auto">{verdictBadge(c)}</span>
          </div>
          <div className="num mt-0.5 flex gap-2.5 text-[11px] text-zinc-500">
            <span>
              <b className="font-semibold text-zinc-700">{fmt(c.concept.gfa)}</b> m²
            </span>
            <span className={c.concept.gfa / a.L > ZONE.far * (1 + a.inp.bonus) ? "font-semibold text-red-600" : ""}>FAR {fmt(c.concept.gfa / a.L, 2)}</span>
            <span>{fmt(c.concept.height, 1)} m</span>
          </div>
        </div>
      </div>
      <div className="mt-3 space-y-2.5 border-t border-dashed border-amber-600/20 pt-2.5">
        <div className="flex items-center justify-between gap-3 text-[11.5px]">
          <span className="text-zinc-600">Floors</span>
          <Stepper v={brief.floors} onChange={(floors) => setBrief({ floors })} />
        </div>
        <div className="pp-range-amber">
          <Range label="Floors" min={1} max={120} step={1} value={brief.floors} onChange={(floors) => setBrief({ floors })} />
        </div>
        <div>
          <div className="mb-1.5 flex items-baseline justify-between text-[11.5px]">
            <span className="text-zinc-600">Site coverage</span>
            <span className="num font-semibold text-zinc-900">
              {Math.round(brief.coverage * 100)}% <span className="font-normal text-zinc-400">· {fmt(brief.coverage * a.L)} m² plate</span>
            </span>
          </div>
          <div className="pp-range-amber">
            <Range label="Site coverage" min={0.05} max={1} step={0.01} value={brief.coverage} onChange={(coverage) => setBrief({ coverage })} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Detail({ c, a }: { c: ConceptResult; a: Analysis }) {
  const k = c.concept;
  const O = a.L - k.footprint;
  const eff = typeInfo(a.inp.type).efficiency;
  const cap = ZONE.far * (1 + a.inp.bonus) * a.L;
  if (!k.floors.length) return <p className="rounded-xl bg-red-50 p-2.5 text-[11.5px] text-red-800 ring-1 ring-red-600/20 ring-inset">{k.stoppedBy}</p>;
  return (
    <div>
      <div className="mb-2 flex items-end gap-3">
        <div className="flex h-20 flex-1 items-end rounded-xl bg-[linear-gradient(to_bottom,rgba(20,184,166,.05),transparent)] px-3 pt-2 ring-1 ring-zinc-900/[0.06] ring-inset">
          <Elevation c={c} L={a.L} maxH={k.height} className="h-full w-full" grid />
        </div>
        <div className="w-24 shrink-0 text-[10.5px] leading-tight text-zinc-500">
          <div className="font-mono text-[9.5px] tracking-wide text-zinc-400 uppercase">Section</div>
          <div className="mt-1">
            <b className="num text-zinc-800">{fmt(k.height, 1)} m</b> tall
          </div>
          <div>
            <b className="num text-zinc-800">{k.floors.length}</b> floors
          </div>
          <div>{k.regime}-rise rules</div>
        </div>
      </div>
      <KpiGrid cols={3}>
        <Kpi label="GFA" v={k.gfa} unit="m²" hint="Sum of exact clipped floor plates" tone={k.gfa > cap + 1e-6 ? "bad" : undefined} />
        <Kpi label="FAR" v={k.gfa / a.L} d={2} hint="GFA ÷ land area" tone={k.gfa > cap + 1e-6 ? "bad" : undefined} />
        <Kpi label="Sellable" v={k.gfa * eff} unit="m²" hint={`Efficiency ${eff * 100}% (assumption)`} />
        <Kpi label="Floors" v={k.floors.length} />
        <Kpi label="Height" v={k.height} d={1} unit="m" hint="Ground 4.5 m + typical floors" />
        <Kpi label="Footprint" v={k.footprint} unit="m²" />
        <Kpi label="Open space" v={O} unit="m²" hint="Land area − footprint" />
        <Kpi label="Permeable ≥" v={O / 2} unit="m²" />
        <Kpi label="Coverage" v={(k.footprint / a.L) * 100} d={1} unit="%" />
      </KpiGrid>
      <p className="mt-2 text-[11px] leading-snug text-zinc-500">
        <span className="text-zinc-400">Stopped by</span> <b className="font-semibold text-zinc-800">{k.stoppedBy}</b>
        {k.note ? ` · ${k.note}` : ""}
      </p>
    </div>
  );
}

function ConceptsSection({ a, cr }: { a: Analysis; cr: ConceptResult }) {
  const fitted = a.concepts.filter((c) => c.concept.kind !== "brief");
  const brief = a.concepts.find((c) => c.concept.kind === "brief");
  const maxH = Math.max(1, ...a.concepts.map((c) => c.concept.height));
  return (
    <section className="px-4 py-4">
      <Head id="concepts" title="Concepts" sub="Three massings generated to the maximum the rules allow, plus your own idea tested as-is." />
      <div data-tour="concepts" className="scroll-mt-14 space-y-1.5">
        <Eyebrow icon={<Sparkles className="size-3 text-teal-600" />}>Fitted to the rules</Eyebrow>
        {fitted.map((c) => (
          <ConceptCard key={c.concept.kind} c={c} a={a} maxH={maxH} on={c.concept.kind === cr.concept.kind} />
        ))}
        {brief && (
          <>
            <div className="pt-2">
              <Eyebrow icon={<FlaskConical className="size-3 text-amber-600" />}>Test your own idea</Eyebrow>
            </div>
            <BriefCard c={brief} a={a} maxH={maxH} on={cr.concept.kind === "brief"} />
          </>
        )}
      </div>
      <div className="mt-4">
        <div className="mb-2 flex items-center gap-2">
          <Eyebrow>Selected</Eyebrow>
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={cr.concept.kind}
              initial={{ opacity: 0, x: -4 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 4 }}
              transition={{ duration: 0.18, ease: EASE }}
              className="text-[12px] font-semibold text-zinc-900"
            >
              {cr.concept.name}
            </motion.span>
          </AnimatePresence>
          <span className="ml-auto">{verdictBadge(cr)}</span>
        </div>
        <Detail c={cr} a={a} />
      </div>
    </section>
  );
}

const ROW: Record<CheckRow["status"], string> = {
  pass: "ring-zinc-900/[0.05] bg-white/50",
  fail: "ring-red-600/25 bg-red-50",
  na: "ring-zinc-900/[0.04] bg-zinc-900/[0.015]",
  declared: "ring-sky-600/15 bg-sky-50/50",
  off: "ring-zinc-900/[0.04] bg-zinc-900/[0.015] opacity-65",
};

function Row({ r }: { r: CheckRow }) {
  const setHoverRule = useStore((s) => s.setHoverRule);
  const bad = r.status === "fail";
  const showVals = r.status !== "na" && r.limit !== "—";
  return (
    <li
      title={`${r.formula}\nSource: ${r.source}`}
      onMouseEnter={() => setHoverRule(r.id)}
      onMouseLeave={() => setHoverRule(null)}
      className={`relative overflow-hidden rounded-lg px-2.5 py-2 ring-1 ring-inset transition-colors ${ROW[r.status]}`}
    >
      {bad && <span className="absolute inset-y-0 left-0 w-[3px] bg-red-500" />}
      <div className="flex items-start gap-2">
        <span className="mt-px w-6 shrink-0 font-mono text-[10px] text-zinc-400">R{String(r.n).padStart(2, "0")}</span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <span className={`min-w-0 flex-1 text-[11.5px] leading-snug font-medium ${bad ? "text-red-900" : r.status === "off" ? "text-zinc-500 line-through decoration-zinc-300" : "text-zinc-800"}`}>{r.title}</span>
            {r.status === "off" ? (
              <span className="flex shrink-0 items-center gap-1">
                {r.wouldFail && <span className="text-[10px] font-semibold text-red-600/80">would fail</span>}
                <Badge tone="off" icon={false}>
                  off
                </Badge>
              </span>
            ) : (
              <Badge tone={r.status}>{r.status === "na" ? "n/a" : r.status}</Badge>
            )}
          </div>
          {showVals ? (
            <div className="num mt-1 grid grid-cols-[1fr_1fr_auto] gap-x-2 text-[10.5px] leading-tight">
              <div className="min-w-0">
                <div className="text-zinc-400">Actual</div>
                <div className={`truncate font-semibold ${bad ? "text-red-700" : "text-zinc-700"}`} title={r.actual}>
                  {r.actual}
                </div>
              </div>
              <div className="min-w-0">
                <div className="text-zinc-400">Limit</div>
                <div className="truncate text-zinc-600" title={r.limit}>
                  {r.limit}
                </div>
              </div>
              <div className="text-right">
                <div className="text-zinc-400">Margin</div>
                <div className={`font-semibold ${bad ? "text-red-700" : r.margin === "—" ? "text-zinc-400" : "text-emerald-700"}`}>{r.margin}</div>
              </div>
            </div>
          ) : (
            <div className="mt-0.5 text-[10.5px] text-zinc-400">{r.actual}</div>
          )}
          <div className="mt-1 truncate font-mono text-[9.5px] text-zinc-400">{r.source}</div>
        </div>
      </div>
    </li>
  );
}

function ChecklistSection({ cr }: { cr: ConceptResult }) {
  const s = useStore();
  const n = fails(cr);
  const pass = cr.rows.filter((r) => r.status === "pass").length;
  return (
    <section className="px-4 py-4">
      <Head
        id="checklist"
        title="Checklist"
        right={verdictBadge(cr)}
        sub={
          <>
            Measured on the final geometry of <b className="font-semibold text-zinc-700">{cr.concept.name}</b> · <span className="num">{pass} pass</span>
            {n > 0 && <span className="num font-semibold text-red-600"> · {n} fail</span>}
          </>
        }
      />
      <ul data-tour="checklist" className="scroll-mt-14 space-y-1">
        {cr.rows.map((r) => (
          <Row key={r.id} r={r} />
        ))}
      </ul>
      <label className="mt-3 flex items-center gap-2.5 rounded-lg bg-zinc-900/[0.02] px-2.5 py-2 text-[11px] text-zinc-600 ring-1 ring-zinc-900/[0.05] ring-inset">
        <Switch size="sm" label="Permeable declaration" on={s.decl.permeable} onChange={(v) => s.setDecl({ permeable: v })} />
        Developer declares ≥ 50% of open space is permeable (rule 3)
      </label>
    </section>
  );
}

function RulesSection({ a, cr }: { a: Analysis; cr: ConceptResult }) {
  const bonus = a.inp.bonus;
  const regime = cr.concept.regime;
  const maxW = Math.max(0, ...a.site.edges.filter((e) => e.road).map((e) => e.w));
  return (
    <section className="px-4 py-4">
      <Head id="rules" title={`Zone rules · ${ZONE.code}`} right={<span className="text-[11px] text-zinc-400">{ZONE.thai}</span>} />
      <KpiGrid cols={3}>
        <Kpi label="Max FAR" v={ZONE.far * (1 + bonus)} d={2} hint="MR56 cl. 17" />
        <Kpi label="Max GFA" v={ZONE.far * (1 + bonus) * a.L} unit="m²" />
        <KpiText label="OSR" value="4% GFA" hint="MR56 cl. 17" />
        <Kpi label="Road setback" v={roadSetback(maxW, regime)} d={1} unit="m" hint={`W = ${maxW} m, ${regime}-rise`} />
        <Kpi label="Side / rear" v={sideSetback(regime === "low" ? 22 : 30, regime)} unit="m" />
        <KpiText label="Height" value={`≤ 2·(s+${maxW})`} hint="BB44 cl. 49 — no fixed zone height cap in Y.10" />
      </KpiGrid>
      <p className="mt-2 text-[11px] leading-snug text-zinc-500">
        Rule set: <b className="font-semibold text-zinc-700">{regime === "high" ? "high-rise (≥ 23 m or ≥ 10,000 m²)" : "low-rise (< 23 m, < 10,000 m²)"}</b>; the tool tries both and keeps the larger. Nearest station:{" "}
        {a.station.name} (<span className="num">{fmt(a.station.m)}</span> m).
        {!a.highRiseAllowed && <span className="text-amber-700"> High-rise blocked: needs frontage ≥ 12 m on a road ≥ 10 m.</span>}
      </p>
    </section>
  );
}

export function RightPanel({ a }: { a: Analysis }) {
  const selected = useStore((s) => s.selected);
  const cr = a.concepts.find((c) => c.concept.kind === selected) ?? a.concepts[0];
  const box = useRef<HTMLDivElement>(null);
  const [tab, setTab] = useState<Tab>("site");
  const lock = useRef(0);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onScroll = () => {
      if (performance.now() < lock.current) return;
      const top = el.getBoundingClientRect().top + 56;
      let cur: Tab = "site";
      for (const t of TABS) {
        const h = document.getElementById(`pp-${t.id}`);
        if (h && h.getBoundingClientRect().top <= top) cur = t.id;
      }
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) cur = "rules";
      setTab(cur);
    };
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  const go = (t: Tab) => {
    const el = box.current;
    const h = document.getElementById(`pp-${t}`);
    if (!el || !h) return;
    setTab(t);
    lock.current = performance.now() + 700;
    el.scrollTo({ top: t === "site" ? 0 : h.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 52, behavior: "smooth" });
  };

  return (
    <>
      <AnimatePresence initial={false}>
        {!a.inZone && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="shrink-0 overflow-hidden">
            <div className="flex items-start gap-2 border-b border-amber-500/30 bg-amber-50 px-4 py-2.5 text-[11.5px] text-amber-950">
              <TriangleAlert className="mt-px size-4 shrink-0 text-amber-600" />
              <div>
                <div className="font-semibold">Outside zone {ZONE.code} — results hypothetical</div>
                <div className="text-amber-900/75">Y.10 rules are applied anyway so you can explore; every verdict fails until the plot is inside the zone.</div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div ref={box} className="pp-scroll relative min-h-0 flex-1 overflow-y-auto">
        <nav className="sticky top-0 z-10 border-b border-zinc-900/[0.06] bg-white/95 px-3 pt-2 backdrop-blur-xl">
          <div className="flex">
            {TABS.map((t) => (
              <button key={t.id} onClick={() => go(t.id)} className={`relative flex-1 px-1 pt-1 pb-2 text-[12px] font-medium transition-colors ${tab === t.id ? "text-zinc-900" : "text-zinc-500 hover:text-zinc-800"}`}>
                {t.label}
                {t.id === "checklist" && fails(cr) > 0 && <span className="num ml-1 rounded-full bg-red-500 px-1 text-[9.5px] font-semibold text-white">{fails(cr)}</span>}
                {t.id === "site" && a.siteChecks.some((c) => c.status === "fail") && <span className="ml-1 inline-block size-1.5 rounded-full bg-red-500 align-middle" />}
                {tab === t.id && <motion.span layoutId="pp-tab" transition={{ type: "spring", stiffness: 500, damping: 40 }} className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-teal-600" />}
              </button>
            ))}
          </div>
        </nav>
        <div className="divide-y divide-zinc-900/[0.06]">
          <SiteSection a={a} />
          <ConceptsSection a={a} cr={cr} />
          <ChecklistSection cr={cr} />
          <RulesSection a={a} cr={cr} />
        </div>
      </div>
    </>
  );
}
