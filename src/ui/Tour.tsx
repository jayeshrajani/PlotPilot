import type { Map as MLMap } from "maplibre-gl";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type JSX } from "react";
import { createPortal } from "react-dom";
import { flyCamera, type CameraPreset } from "../map/MapView";
import { useStore } from "../store";
import { STEPS, type TourCtx } from "./tour-steps";

const DONE_KEY = "pp-tour-done";
const TEAL = "#0f766e";
const PAD = 6;
const M = 12;
const GAP = 14;

interface Box {
  left: number;
  top: number;
  width: number;
  height: number;
}

type Snap = Pick<ReturnType<typeof useStore.getState>, "plot" | "overrides" | "type" | "brief" | "enabled" | "show">;

function safe(fn: () => void) {
  try {
    fn();
  } catch (e) {
    if (import.meta.env.DEV) console.warn("[tour]", e);
  }
}

function markDone() {
  try {
    localStorage.setItem(DONE_KEY, "1");
  } catch {
    /* storage blocked */
  }
}

function isDone() {
  try {
    return localStorage.getItem(DONE_KEY) === "1";
  } catch {
    return true;
  }
}

function findTarget(id?: string): HTMLElement | null {
  if (!id) return null;
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

// Visible part of the target, padded, clipped to the viewport.
function holeOf(el: HTMLElement | null): Box | null {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const l = Math.max(r.left - PAD, 4);
  const t = Math.max(r.top - PAD, 4);
  const rt = Math.min(r.right + PAD, vw - 4);
  const b = Math.min(r.bottom + PAD, vh - 4);
  if (rt - l < 8 || b - t < 8) return null;
  return { left: l, top: t, width: rt - l, height: b - t };
}

function place(t: Box | null, w: number, h: number): { left: number; top: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cx = (x: number) => Math.min(Math.max(x, M), Math.max(M, vw - w - M));
  const cy = (y: number) => Math.min(Math.max(y, M), Math.max(M, vh - h - M));
  if (!t) return { left: cx((vw - w) / 2), top: cy((vh - h) / 2) };
  const midX = t.left + t.width / 2 - w / 2;
  const midY = t.top + t.height / 2 - h / 2;
  const right = t.left + t.width;
  const bottom = t.top + t.height;
  const opts = [
    { ok: vw - right - GAP >= w + M, left: right + GAP, top: cy(midY) },
    { ok: t.left - GAP >= w + M, left: t.left - GAP - w, top: cy(midY) },
    { ok: vh - bottom - GAP >= h + M, left: cx(midX), top: bottom + GAP },
    { ok: t.top - GAP >= h + M, left: cx(midX), top: t.top - GAP - h },
  ];
  const o = opts.find((p) => p.ok);
  if (o) return { left: o.left, top: o.top };
  // Target fills the screen (e.g. the map): sit inside it near the bottom.
  return { left: cx(midX), top: cy(bottom - h - 24) };
}

const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
const sameBox = (a: Box | null, b: Box | null) =>
  a === b || (!!a && !!b && near(a.left, b.left) && near(a.top, b.top) && near(a.width, b.width) && near(a.height, b.height));

function useReducedMotion() {
  const q = "(prefers-reduced-motion: reduce)";
  const [r, setR] = useState(() => typeof matchMedia === "function" && matchMedia(q).matches);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const m = matchMedia(q);
    const on = () => setR(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return r;
}

export function Tour(props: { map: MLMap | null }): JSX.Element | null {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [hole, setHole] = useState<Box | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const reduced = useReducedMotion();
  const mapRef = useRef(props.map);
  const snap = useRef<Snap | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const primary = useRef<HTMLButtonElement>(null);
  const prevFocus = useRef<Element | null>(null);
  mapRef.current = props.map;

  const step = STEPS[Math.min(i, STEPS.length - 1)];
  const last = i === STEPS.length - 1;

  const start = useCallback(() => {
    if (!snap.current) {
      const s = useStore.getState();
      snap.current = { plot: s.plot, overrides: s.overrides, type: s.type, brief: s.brief, enabled: s.enabled, show: s.show };
      prevFocus.current = document.activeElement;
      safe(() => useStore.setState({ mode: "edit", draft: [], hoverRule: null, selectedEdge: null, show: { envelope: true, concept: true } }));
    }
    setI(0);
    setPos(null);
    setOpen(true);
  }, []);

  const close = useCallback(() => {
    markDone();
    setOpen(false);
  }, []);

  const go = useCallback((d: number) => {
    setI((n) => Math.min(Math.max(n + d, 0), STEPS.length - 1));
  }, []);

  // First visit: start once the app has rendered the map.
  useEffect(() => {
    if (isDone()) return;
    let t: number | undefined;
    const poll = window.setInterval(() => {
      if (!document.querySelector('[data-tour="map"]')) return;
      window.clearInterval(poll);
      t = window.setTimeout(() => {
        if (!isDone()) start();
      }, 1200);
    }, 200);
    return () => {
      window.clearInterval(poll);
      window.clearTimeout(t);
    };
  }, [start]);

  useEffect(() => {
    window.addEventListener("pp-start-tour", start);
    return () => window.removeEventListener("pp-start-tour", start);
  }, [start]);

  // Step actions: enter on arrival, clear timers and leave on departure.
  useEffect(() => {
    if (!open) return;
    const timers: number[] = [];
    const ctx: TourCtx = {
      later: (ms, fn) => void timers.push(window.setTimeout(() => safe(fn), ms)),
      fly: (p: CameraPreset) => {
        const m = mapRef.current;
        if (m) flyCamera(m, useStore.getState().plot, p);
      },
    };
    if (step.enter) safe(() => step.enter!(ctx));
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      if (step.leave) safe(() => step.leave!(ctx));
    };
  }, [open, step]);

  // Runs after the step cleanup above, so leave() never undoes the restore.
  useEffect(() => {
    if (open || !snap.current) return;
    const s = snap.current;
    snap.current = null;
    safe(() =>
      useStore.setState({
        plot: s.plot,
        overrides: s.overrides,
        type: s.type,
        brief: s.brief,
        enabled: s.enabled,
        show: s.show,
        selected: "podium",
        hoverRule: null,
        selectedEdge: null,
        mode: "edit",
        draft: [],
      }),
    );
    safe(() => {
      const m = mapRef.current;
      if (m) flyCamera(m, s.plot, "oblique");
    });
    const f = prevFocus.current;
    if (f instanceof HTMLElement) safe(() => f.focus({ preventScroll: true }));
  }, [open]);

  const measure = useCallback(() => {
    const h = holeOf(findTarget(step.target));
    setHole((o) => (sameBox(o, h) ? o : h));
    const c = card.current;
    if (!c) return;
    const p = place(h, c.offsetWidth, c.offsetHeight);
    setPos((o) => (o && near(o.left, p.left) && near(o.top, p.top) ? o : p));
  }, [step]);

  useLayoutEffect(() => {
    if (!open) return;
    const el = findTarget(step.target);
    if (el) safe(() => el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduced ? "auto" : "smooth" }));
    measure();
    primary.current?.focus({ preventScroll: true });
  }, [open, step, measure, reduced]);

  useEffect(() => {
    if (!open) return;
    const id = window.setInterval(measure, 300);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, measure]);

  // Capture phase so app shortcuts (d, Enter, Esc) don't fire under the overlay.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") return;
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "ArrowRight" || e.key === "Enter") {
        e.preventDefault();
        if (last) close();
        else go(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(-1);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, last, close, go]);

  if (!open) return null;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const box = hole ?? { left: vw / 2, top: vh / 2, width: 0, height: 0 };
  const ease = reduced ? "none" : "left 320ms ease, top 320ms ease, width 320ms ease, height 320ms ease, opacity 200ms ease";
  const n = STEPS.length;

  return createPortal(
    <div
      className="fixed inset-0"
      style={{ zIndex: 9999 }}
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onContextMenu={(e) => e.preventDefault()}
    >
      {!reduced && (
        <style>{`@keyframes pp-tour-pulse{0%{box-shadow:0 0 0 0 rgba(15,118,110,.45)}70%{box-shadow:0 0 0 14px rgba(15,118,110,0)}100%{box-shadow:0 0 0 0 rgba(15,118,110,0)}}`}</style>
      )}
      <div
        aria-hidden
        className="pointer-events-none fixed rounded-xl"
        style={{ ...box, boxShadow: "0 0 0 200vmax rgba(9, 9, 11, 0.55)", transition: ease }}
      />
      <div
        aria-hidden
        className="pointer-events-none fixed rounded-xl"
        style={{
          ...box,
          border: `2px solid ${TEAL}`,
          opacity: hole ? 1 : 0,
          transition: ease,
          animation: reduced || !hole ? undefined : "pp-tour-pulse 1.8s ease-out infinite",
        }}
      />
      <div
        ref={card}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pp-tour-title"
        aria-describedby="pp-tour-body"
        className="fixed w-[340px] max-w-[calc(100vw-24px)] rounded-2xl border border-zinc-200/70 bg-white/95 p-5 text-zinc-900 shadow-[0_20px_50px_-12px_rgba(0,0,0,0.35)] backdrop-blur-md"
        style={{
          left: pos?.left ?? (vw - 340) / 2,
          top: pos?.top ?? vh / 2 - 100,
          opacity: pos ? 1 : 0,
          transition: reduced ? "none" : "left 320ms ease, top 320ms ease, opacity 200ms ease",
        }}
      >
        <div className="mb-3 flex items-center justify-between text-xs font-medium text-zinc-500">
          <span className="tabular-nums" aria-live="polite">
            {i + 1} / {n}
          </span>
          <button type="button" onClick={close} className="rounded-md px-1.5 py-0.5 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-800">
            Skip tour
          </button>
        </div>
        <div className="mb-4 h-1 overflow-hidden rounded-full bg-zinc-200">
          <div
            className="h-full rounded-full"
            style={{ width: `${((i + 1) / n) * 100}%`, background: TEAL, transition: reduced ? "none" : "width 320ms ease" }}
          />
        </div>
        <h2 id="pp-tour-title" className="text-base font-semibold tracking-tight">
          {step.title}
        </h2>
        <p id="pp-tour-body" className="mt-1.5 text-sm leading-relaxed text-zinc-600">
          {step.body}
        </p>
        <div className="mt-5 flex items-center justify-end gap-2">
          {i > 0 && (
            <button
              type="button"
              onClick={() => go(-1)}
              className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-sm font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Back
            </button>
          )}
          <button
            ref={primary}
            type="button"
            onClick={() => (last ? close() : go(1))}
            className="rounded-lg px-3.5 py-1.5 text-sm font-medium text-white shadow-sm hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2"
            style={{ background: TEAL, outlineColor: TEAL }}
          >
            {last ? "Start exploring" : "Next"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
