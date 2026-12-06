export type BuildingType = "condo" | "apartment" | "hotel" | "office" | "retail" | "mixed";
export type Regime = "low" | "high";

export const BUILDING_TYPES: { id: BuildingType; label: string; residential: boolean; floorH: number; efficiency: number }[] = [
  { id: "condo", label: "Condominium", residential: true, floorH: 3.2, efficiency: 0.7 },
  { id: "apartment", label: "Apartment (rental)", residential: true, floorH: 3.2, efficiency: 0.72 },
  { id: "hotel", label: "Hotel", residential: false, floorH: 3.3, efficiency: 0.65 },
  { id: "office", label: "Office", residential: false, floorH: 4.0, efficiency: 0.75 },
  { id: "retail", label: "Retail", residential: false, floorH: 4.5, efficiency: 0.7 },
  { id: "mixed", label: "Mixed use (retail + residential)", residential: true, floorH: 3.5, efficiency: 0.7 },
];
export const typeInfo = (t: BuildingType) => BUILDING_TYPES.find((b) => b.id === t)!;

export const GROUND_FLOOR_H = 4.5;
export const HIGH_RISE_H = 23;
export const LARGE_BUILDING_GFA = 10_000;

export type RuleId =
  | "far"
  | "osr"
  | "permeable"
  | "bca_open"
  | "height_plane"
  | "road_setback"
  | "side_setback"
  | "hr_access"
  | "hr_far"
  | "use_gate"
  | "fire_lane";

export interface RuleMeta {
  id: RuleId;
  n: number;
  title: string;
  formula: string;
  source: string;
  shapesSpace: boolean;
}

export const RULES: RuleMeta[] = [
  { id: "far", n: 1, title: "Floor area ratio", formula: "GFA ≤ 8·(1+B)·L, B ≤ 0.20", source: "MR56 cl. 17, 57", shapesSpace: true },
  { id: "osr", n: 2, title: "Open space ratio (of GFA)", formula: "O ≥ 4%·GFA → F ≤ L − 0.04·GFA", source: "MR56 cl. 4, 17", shapesSpace: true },
  { id: "permeable", n: 3, title: "Permeable area", formula: "Permeable ≥ 50%·O", source: "MR56 cl. 17", shapesSpace: false },
  { id: "bca_open", n: 4, title: "Open space (Building Control)", formula: "O ≥ 30%·L residential / 10%·L other; MR55: of largest floor", source: "BB44 cl. 52; MR33 cl. 6; MR55 cl. 33", shapesSpace: true },
  { id: "height_plane", n: 5, title: "Height plane from road", formula: "H ≤ 2·(s + W) at every point", source: "BB44 cl. 49; MR55 cl. 44", shapesSpace: true },
  { id: "road_setback", n: 6, title: "Road setback", formula: "W<10: s ≥ 6−W/2 · 10–20: s ≥ W/10 · >20: s ≥ 2 · high-rise: s ≥ 6", source: "BB44 cl. 50; MR33 cl. 4", shapesSpace: true },
  { id: "side_setback", n: 7, title: "Side & rear setbacks", formula: "H ≤ 9: b ≥ 2 · H > 9: b ≥ 3 · high-rise: b ≥ 6", source: "BB44 cl. 54–55; MR33 cl. 4", shapesSpace: true },
  { id: "hr_access", n: 8, title: "High-rise / large building access", formula: "fr ≥ 12, W ≥ 10 (W ≥ 18 if GFA > 30,000)", source: "MR33 cl. 2", shapesSpace: false },
  { id: "hr_far", n: 9, title: "High-rise FAR cap", formula: "GFA ≤ 10·L", source: "MR33 cl. 5", shapesSpace: true },
  { id: "use_gate", n: 10, title: "Use size gates", formula: "Hotel > 80 rooms, office > 10,000 m², retail > 5,000 m²: W ≥ 12 (16 retail > 10,000) or ≤ 500 m to station", source: "MR56 cl. 17, 36–37", shapesSpace: false },
  { id: "fire_lane", n: 11, title: "Fire lane ring", formula: "6 m clear around a high-rise, inside the plot", source: "MR33 cl. 3", shapesSpace: true },
];
export const ruleMeta = (id: RuleId) => RULES.find((r) => r.id === id)!;

export type Enabled = Record<RuleId, boolean>;
export const ALL_ON: Enabled = Object.fromEntries(RULES.map((r) => [r.id, true])) as Enabled;

/** Y.10 values (LUP_FAR = 8, LUP_OSR = 4 from the BMA zoning layer). */
export const ZONE = { code: "Y.10-6", thai: "ย.๑๐-๖", name: "High-density residential", far: 8, osr: 0.04, maxBonus: 0.2 };

export function roadSetback(W: number, regime: Regime): number {
  const low = W < 10 ? Math.max(0, 6 - W / 2) : W <= 20 ? W / 10 : 2;
  return regime === "high" ? Math.max(6, low) : low;
}

export function sideSetback(H: number, regime: Regime): number {
  if (regime === "high") return 6;
  return H <= 9 ? 2 : 3;
}

export interface RuleInputs {
  L: number;
  type: BuildingType;
  bonus: number;
  enabled: Enabled;
  /** Widest facing road; high-rise GFA > 30,000 m² needs W ≥ 18. */
  maxRoadW: number;
}

export function gfaCap(inp: RuleInputs, regime: Regime): { cap: number; by: string } {
  let cap = Infinity;
  let by = "none";
  if (inp.enabled.far) {
    cap = ZONE.far * (1 + Math.min(Math.max(inp.bonus, 0), ZONE.maxBonus)) * inp.L;
    by = "FAR";
  }
  if (regime === "high" && inp.enabled.hr_far && 10 * inp.L < cap) {
    cap = 10 * inp.L;
    by = "High-rise FAR cap";
  }
  if (regime === "high" && inp.enabled.hr_access && inp.maxRoadW < 18 && 30_000 < cap) {
    cap = 30_000;
    by = "30,000 m² limit on roads under 18 m";
  }
  // Staying under 10,000 m² keeps a low-rise scheme out of the large-building rules.
  if (regime === "low" && LARGE_BUILDING_GFA - 1 < cap) {
    cap = LARGE_BUILDING_GFA - 1;
    by = "10,000 m² large-building threshold";
  }
  return { cap, by };
}

/** Largest allowed footprint given the open-space rules and a GFA target. */
export function maxFootprint(inp: RuleInputs, gfa: number): number {
  let F = inp.L;
  if (inp.enabled.osr) F = Math.min(F, inp.L - ZONE.osr * gfa);
  if (inp.enabled.bca_open) {
    const r = typeInfo(inp.type).residential ? 0.3 : 0.1;
    F = Math.min(F, inp.L * (1 - r), inp.L / (1 + r));
  }
  return Math.max(0, F);
}
