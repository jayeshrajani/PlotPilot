import { create } from "zustand";
import type { ConceptKind } from "./domain/concepts";
import type { Declarations } from "./domain/checklist";
import { isSelfIntersecting, toLocal, ringArea, type Pt } from "./domain/geo";
import { ALL_ON, BUILDING_TYPES, RULES, type BuildingType, type Enabled, type RuleId } from "./domain/rules";
import type { EdgeOverride } from "./domain/site";

export const PRESETS: { id: string; label: string; plot: Pt[] }[] = [
  {
    id: "rect",
    label: "Rectangle · Soi 4",
    plot: [
      [100.5531426, 13.7377984],
      [100.5531323, 13.7381576],
      [100.5535945, 13.7381702],
      [100.5536048, 13.737811],
    ],
  },
  {
    id: "L",
    label: "L-shape · Sukhumvit Rd",
    plot: [
      [100.5548364, 13.7407857],
      [100.5552847, 13.7404681],
      [100.555094, 13.7402141],
      [100.5548549, 13.7403834],
      [100.5546642, 13.7401294],
      [100.554455, 13.7402776],
    ],
  },
  {
    id: "pent",
    label: "Irregular · Soi 8",
    plot: [
      [100.5558274, 13.7364233],
      [100.555823, 13.7368275],
      [100.5555449, 13.7368875],
      [100.5553164, 13.7366426],
      [100.5555321, 13.7363664],
    ],
  },
];

export const MIN_AREA = 100;
export const MAX_AREA = 60_000;

export type Mode = "edit" | "draw";

interface State {
  plot: Pt[];
  overrides: Record<number, EdgeOverride>;
  type: BuildingType;
  bonus: number;
  enabled: Enabled;
  selected: ConceptKind;
  mode: Mode;
  draft: Pt[];
  hoverRule: RuleId | null;
  selectedEdge: number | null;
  show: { envelope: boolean; concept: boolean };
  decl: Declarations;
  message: string | null;
  drawerOpen: boolean;
  setPlot: (p: Pt[], opts?: { keepOverrides?: boolean }) => boolean;
  setType: (t: BuildingType) => void;
  setBonus: (b: number) => void;
  toggleRule: (id: RuleId) => void;
  setSelected: (c: ConceptKind) => void;
  setMode: (m: Mode) => void;
  setDraft: (d: Pt[]) => void;
  setHoverRule: (r: RuleId | null) => void;
  setSelectedEdge: (i: number | null) => void;
  setOverride: (i: number, o: EdgeOverride | null) => void;
  setShow: (k: "envelope" | "concept", v: boolean) => void;
  setDecl: (d: Partial<Declarations>) => void;
  flash: (m: string | null) => void;
  setDrawer: (v: boolean) => void;
}

export function validatePlot(p: Pt[]): string | null {
  if (p.length < 3) return "A plot needs at least 3 corners.";
  if (p.length > 300) return "Too many corners (max 300).";
  const ring = p.map(toLocal);
  if (isSelfIntersecting(ring)) return "Plot edges cross or corners overlap. Move the corner back.";
  const a = Math.abs(ringArea(ring));
  if (a < MIN_AREA) return `Plot is too small (${a.toFixed(0)} m², min ${MIN_AREA} m²).`;
  if (a > MAX_AREA) return `Plot is too large (${Math.round(a).toLocaleString()} m², max ${MAX_AREA.toLocaleString()} m²).`;
  return null;
}

let flashTimer: number | undefined;

export const useStore = create<State>((set, get) => ({
  plot: PRESETS[0].plot,
  overrides: {},
  type: "condo",
  bonus: 0,
  enabled: { ...ALL_ON },
  selected: "podium",
  mode: "edit",
  draft: [],
  hoverRule: null,
  selectedEdge: null,
  show: { envelope: true, concept: true },
  decl: { permeable: true },
  message: null,
  drawerOpen: false,
  setPlot: (p, opts) => {
    const err = validatePlot(p);
    if (err) {
      get().flash(err);
      return false;
    }
    set((s) => ({ plot: p, overrides: opts?.keepOverrides ? s.overrides : {}, selectedEdge: opts?.keepOverrides ? s.selectedEdge : null }));
    return true;
  },
  setType: (type) => set({ type }),
  setBonus: (bonus) => set({ bonus: Math.min(0.2, Math.max(0, bonus)) }),
  toggleRule: (id) => set((s) => ({ enabled: { ...s.enabled, [id]: !s.enabled[id] } })),
  setSelected: (selected) => set({ selected }),
  setMode: (mode) => set({ mode, draft: [] }),
  setDraft: (draft) => set({ draft }),
  setHoverRule: (hoverRule) => set({ hoverRule }),
  setSelectedEdge: (selectedEdge) => set({ selectedEdge }),
  setOverride: (i, o) =>
    set((s) => {
      const next = { ...s.overrides };
      if (o) next[i] = { ...next[i], ...o };
      else delete next[i];
      return { overrides: next };
    }),
  setShow: (k, v) => set((s) => ({ show: { ...s.show, [k]: v } })),
  setDecl: (d) => set((s) => ({ decl: { ...s.decl, ...d } })),
  flash: (message) => {
    window.clearTimeout(flashTimer);
    set({ message });
    if (message) flashTimer = window.setTimeout(() => set({ message: null }), 4000);
  },
  setDrawer: (drawerOpen) => set({ drawerOpen }),
}));

function sanitizeOverrides(json: string, edgeCount: number): Record<number, EdgeOverride> {
  const out: Record<number, EdgeOverride> = {};
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return out;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw)) {
    if (!/^\d+$/.test(k) || Number(k) >= edgeCount || !v || typeof v !== "object" || Array.isArray(v)) continue;
    const o: EdgeOverride = {};
    if (typeof v.road === "boolean") o.road = v.road;
    if (typeof v.w === "number" && Number.isFinite(v.w)) o.w = Math.min(100, Math.max(1, v.w));
    if (o.road !== undefined || o.w !== undefined) out[Number(k)] = o;
  }
  return out;
}

// URL state: plot, type, bonus, overrides, disabled rules, selected concept.
export function readHash() {
  try {
    const h = new URLSearchParams(location.hash.slice(1));
    const patch: Partial<State> = {};
    const p = h.get("p");
    if (p) {
      const plot = p.split(";").map((s) => s.split(",").map(Number) as Pt);
      if (plot.every((q) => q.length === 2 && q.every(Number.isFinite)) && !validatePlot(plot)) patch.plot = plot;
    }
    const t = h.get("t") as BuildingType | null;
    if (t && BUILDING_TYPES.some((b) => b.id === t)) patch.type = t;
    const b = Number(h.get("b"));
    if (Number.isFinite(b) && b >= 0 && b <= 0.2) patch.bonus = b;
    const off = h.get("off");
    if (off) {
      const en = { ...ALL_ON };
      off.split(",").forEach((id) => {
        if (RULES.some((r) => r.id === id)) en[id as RuleId] = false;
      });
      patch.enabled = en;
    }
    const o = h.get("o");
    if (patch.plot) patch.overrides = o ? sanitizeOverrides(o, patch.plot.length) : {};
    const c = h.get("c");
    if (c === "podium" || c === "slab" || c === "courtyard") patch.selected = c;
    useStore.setState(patch);
  } catch {
    useStore.getState().flash("Link could not be read; showing a sample plot.");
  }
}

export function writeHash() {
  const s = useStore.getState();
  const h = new URLSearchParams();
  h.set("p", s.plot.map((q) => `${q[0].toFixed(7)},${q[1].toFixed(7)}`).join(";"));
  h.set("t", s.type);
  if (s.bonus) h.set("b", String(s.bonus));
  const off = RULES.filter((r) => !s.enabled[r.id]).map((r) => r.id);
  if (off.length) h.set("off", off.join(","));
  if (Object.keys(s.overrides).length) h.set("o", JSON.stringify(s.overrides));
  h.set("c", s.selected);
  const next = "#" + h.toString();
  if (next !== location.hash) history.replaceState(null, "", next);
}
