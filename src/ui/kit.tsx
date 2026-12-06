import { Check, Minus, X } from "lucide-react";
import { animate, AnimatePresence, motion, useReducedMotion, type HTMLMotionProps } from "motion/react";
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";

export const fmt = (v: number, d = 0) => v.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });

export function rai(m2: number) {
  const r = Math.floor(m2 / 1600);
  const ngan = Math.floor((m2 - r * 1600) / 400);
  const wah = (m2 - r * 1600 - ngan * 400) / 4;
  return `${r}-${ngan}-${wah.toFixed(0)}`;
}

export const EASE = [0.22, 1, 0.36, 1] as const;

/** Number that tweens to its new value; text is written directly to avoid re-rendering every frame. */
export function Num({ v, d = 0 }: { v: number; d?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const cur = useRef(v);
  const [init] = useState(() => fmt(v, d));
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (reduce || !Number.isFinite(v) || !Number.isFinite(cur.current)) {
      cur.current = v;
      el.textContent = fmt(v, d);
      return;
    }
    const c = animate(cur.current, v, {
      duration: 0.6,
      ease: EASE,
      onUpdate: (x) => {
        cur.current = x;
        el.textContent = fmt(x, d);
      },
    });
    return () => c.stop();
  }, [v, d, reduce]);
  return (
    <span ref={ref} className="num">
      {init}
    </span>
  );
}

export function Kpi({ label, v, d = 0, unit, hint, tone }: { label: string; v: number; d?: number; unit?: string; hint?: string; tone?: "bad" }) {
  return (
    <div title={hint} className="min-w-0 px-3 py-2.5">
      <div className="truncate text-[10.5px] font-medium text-zinc-500">{label}</div>
      <div className={`mt-0.5 truncate text-[15px] font-semibold tracking-tight ${tone === "bad" ? "text-red-600" : "text-zinc-900"}`}>
        <Num v={v} d={d} />
        {unit && <span className="ml-0.5 text-[11px] font-medium text-zinc-400">{unit}</span>}
      </div>
    </div>
  );
}

export function KpiText({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div title={hint} className="min-w-0 px-3 py-2.5">
      <div className="truncate text-[10.5px] font-medium text-zinc-500">{label}</div>
      <div className="num mt-0.5 truncate text-[15px] font-semibold tracking-tight text-zinc-900">{value}</div>
    </div>
  );
}

/** Hairline grid: cells separated by 1px rules rather than boxed tiles. */
export function KpiGrid({ cols, children }: { cols: 2 | 3; children: ReactNode }) {
  return <div className={`grid gap-px overflow-hidden rounded-xl bg-zinc-900/[0.07] ring-1 ring-zinc-900/[0.07] [&>*]:bg-white ${cols === 2 ? "grid-cols-2" : "grid-cols-3"}`}>{children}</div>;
}

export function Step({ n, title, right, children, tour }: { n: string; title: string; right?: ReactNode; children: ReactNode; tour?: string }) {
  return (
    <section data-tour={tour} className="px-4 py-4">
      <div className="mb-3 flex items-center gap-2">
        <span className="font-mono text-[10px] font-medium text-teal-700/80">{n}</span>
        <h3 className="text-[12.5px] font-semibold tracking-tight text-zinc-900">{title}</h3>
        <div className="ml-auto">{right}</div>
      </div>
      {children}
    </section>
  );
}

export function Eyebrow({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 font-mono text-[10px] font-medium tracking-[0.08em] text-zinc-500 uppercase">
      {icon}
      {children}
    </div>
  );
}

export type Tone = "pass" | "fail" | "na" | "declared" | "off" | "warn";

const TONE: Record<Tone, string> = {
  pass: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
  fail: "bg-red-50 text-red-700 ring-red-600/25",
  na: "bg-zinc-50 text-zinc-500 ring-zinc-900/10",
  declared: "bg-sky-50 text-sky-700 ring-sky-600/20",
  off: "bg-zinc-50 text-zinc-400 ring-zinc-900/10",
  warn: "bg-amber-50 text-amber-800 ring-amber-600/25",
};

export function Badge({ tone, children, icon = true }: { tone: Tone; children: ReactNode; icon?: boolean }) {
  const I = tone === "pass" ? Check : tone === "fail" ? X : Minus;
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.span
        key={tone + String(children)}
        initial={{ scale: 0.6, opacity: 0, filter: "blur(2px)" }}
        animate={{ scale: 1, opacity: 1, filter: "blur(0px)" }}
        exit={{ scale: 0.6, opacity: 0 }}
        transition={{ type: "spring", stiffness: 520, damping: 30 }}
        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] leading-none font-semibold whitespace-nowrap ring-1 ring-inset ${TONE[tone]}`}
      >
        {icon && <I className="size-3" strokeWidth={2.75} />}
        {children}
      </motion.span>
    </AnimatePresence>
  );
}

export function Switch({ on, onChange, label, size = "md" }: { on: boolean; onChange: (v: boolean) => void; label: string; size?: "sm" | "md" }) {
  const w = size === "sm" ? "h-4 w-7" : "h-5 w-9";
  const k = size === "sm" ? "size-3" : "size-4";
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative inline-flex shrink-0 items-center rounded-full p-0.5 transition-colors focus-visible:ring-2 focus-visible:ring-teal-500/50 focus-visible:outline-none ${w} ${on ? "justify-end bg-teal-700" : "justify-start bg-zinc-300"}`}
    >
      <motion.span layout transition={{ type: "spring", stiffness: 700, damping: 35 }} className={`block rounded-full bg-white shadow-sm ${k}`} />
    </button>
  );
}

export function Segmented<T extends string>({
  id,
  value,
  options,
  onChange,
}: {
  id: string;
  value: T | null;
  options: { id: T; label: string; icon?: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="relative flex rounded-[10px] bg-zinc-900/[0.05] p-0.5 ring-1 ring-zinc-900/[0.04] ring-inset">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={`relative z-0 flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[12px] font-medium transition-colors ${value === o.id ? "text-zinc-900" : "text-zinc-500 hover:text-zinc-800"}`}
        >
          {value === o.id && (
            <motion.span
              layoutId={`seg-${id}`}
              transition={{ type: "spring", stiffness: 500, damping: 38 }}
              className="absolute inset-0 -z-10 rounded-lg bg-white shadow-[0_1px_2px_rgba(0,0,0,.08),0_0_0_1px_rgba(0,0,0,.04)]"
            />
          )}
          {o.icon}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Range({ value, min, max, step, onChange, label }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string }) {
  const p = ((value - min) / (max - min)) * 100;
  return (
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="pp-range"
      style={{ "--p": `${p}%` } as React.CSSProperties}
    />
  );
}

export function PrimaryButton({ children, className = "", ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      data-magnet
      {...rest}
      className={`pp-shimmer inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-teal-600 to-teal-700 px-3.5 py-2 text-[13px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25),0_1px_2px_rgba(15,118,110,.4),0_6px_16px_-6px_rgba(15,118,110,.6)] ring-1 ring-teal-800/60 transition-[filter] hover:brightness-110 focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:outline-none disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

export function GhostButton({ children, className = "", magnet, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { magnet?: boolean }) {
  return (
    <button
      data-magnet={magnet ? "" : undefined}
      {...rest}
      className={`inline-flex items-center gap-1.5 rounded-[10px] px-2.5 py-1.5 text-[12px] font-medium text-zinc-700 ring-1 ring-zinc-900/[0.08] transition-colors ring-inset hover:bg-zinc-900/[0.04] hover:text-zinc-900 focus-visible:ring-2 focus-visible:ring-teal-500/50 focus-visible:outline-none disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

export function Glass({ className = "", children, ...rest }: HTMLMotionProps<"div"> & { "data-tour"?: string }) {
  return (
    <motion.div data-cursor {...rest} className={`pp-glass pointer-events-auto ${className}`}>
      {children}
    </motion.div>
  );
}
