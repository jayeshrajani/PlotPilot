import { envelopeAt, LOW_CAP, type Site } from "./envelope";
import {
  edgesOf,
  insetUniform,
  intersect,
  mpArea,
  shrinkTo,
  union,
  difference,
  dist,
  type MultiPoly,
  type Pt,
} from "./geo";
import { GROUND_FLOOR_H, HIGH_RISE_H, LARGE_BUILDING_GFA, gfaCap, maxFootprint, roadSetback, typeInfo, type Regime, type RuleInputs } from "./rules";

export type ConceptKind = "podium" | "slab" | "courtyard" | "brief";
export const CONCEPT_NAMES: Record<ConceptKind, string> = {
  podium: "Podium + tower",
  slab: "Slab along frontage",
  courtyard: "Courtyard block",
  brief: "Your brief (unfitted)",
};

export interface Floor {
  k: number;
  z0: number;
  z1: number;
  mp: MultiPoly;
  area: number;
  part: "podium" | "tower" | "slab" | "ring";
}

export interface Concept {
  kind: ConceptKind;
  name: string;
  regime: Regime;
  floors: Floor[];
  gfa: number;
  height: number;
  footprintMp: MultiPoly;
  footprint: number;
  largestFloor: number;
  stoppedBy: string;
  note?: string;
}

const MAX_FLOORS = 70;

function stack(
  site: Site,
  inp: RuleInputs,
  regime: Regime,
  plateFor: (k: number) => { mp: MultiPoly; part: Floor["part"] },
): { floors: Floor[]; stoppedBy: string } {
  const { cap, by } = gfaCap(inp, regime);
  const fh = typeInfo(inp.type).floorH;
  const floors: Floor[] = [];
  let z = 0;
  let gfa = 0;
  let stoppedBy = `${MAX_FLOORS}-floor model limit`;
  const minPlate = Math.min(150, 0.3 * mpArea(plateFor(0).mp));
  for (let k = 0; k < MAX_FLOORS; k++) {
    const h = k === 0 ? GROUND_FLOOR_H : fh;
    const top = z + h;
    if (regime === "low" && top > LOW_CAP) {
      stoppedBy = "23 m low-rise limit (taller = high-rise rules)";
      break;
    }
    const base = plateFor(k);
    const mp = intersect(base.mp, envelopeAt(site, top, regime, inp.enabled));
    const area = mpArea(mp);
    if (area < Math.max(minPlate, 1)) {
      stoppedBy = k === 0 ? "Setbacks leave no buildable area" : "Height plane / setbacks shrink the floor plate";
      break;
    }
    if (gfa + area > cap + 1e-6) {
      stoppedBy = by;
      break;
    }
    floors.push({ k, z0: z, z1: top, mp, area, part: base.part });
    gfa += area;
    z = top;
  }
  return { floors, stoppedBy };
}

function finish(kind: ConceptKind, regime: Regime, r: { floors: Floor[]; stoppedBy: string }, note?: string): Concept {
  const footprintMp = union(...r.floors.map((f) => f.mp));
  return {
    kind,
    name: CONCEPT_NAMES[kind],
    regime,
    floors: r.floors,
    gfa: r.floors.reduce((s, f) => s + f.area, 0),
    height: r.floors.at(-1)?.z1 ?? 0,
    footprintMp,
    footprint: mpArea(footprintMp),
    largestFloor: Math.max(0, ...r.floors.map((f) => f.area)),
    stoppedBy: r.stoppedBy,
    note,
  };
}

function groundPlate(site: Site, inp: RuleInputs, regime: Regime): MultiPoly {
  const env = envelopeAt(site, GROUND_FLOOR_H, regime, inp.enabled);
  const { cap } = gfaCap(inp, regime);
  const target = Number.isFinite(cap) ? cap : mpArea(env) * 20;
  return shrinkTo(env, maxFootprint(inp, target));
}

function podiumTower(site: Site, inp: RuleInputs, regime: Regime): Concept {
  const podium = groundPlate(site, inp, regime);
  const pa = mpArea(podium);
  const tower = shrinkTo(podium, Math.min(Math.max(0.5 * pa, 250), 1600));
  const podiumFloors = regime === "low" ? 2 : 4;
  const r = stack(site, inp, regime, (k) => (k < podiumFloors ? { mp: podium, part: "podium" } : { mp: tower, part: "tower" }));
  return finish("podium", regime, r);
}

function frontageEdge(site: Site): [Pt, Pt] {
  const edges = edgesOf(site.ring);
  let best = -1;
  edges.forEach((_, i) => {
    const e = site.edges[i];
    if (!e.road) return;
    if (best < 0 || e.w > site.edges[best].w || (e.w === site.edges[best].w && dist(...edges[i]) > dist(...edges[best]))) best = i;
  });
  if (best < 0) best = edges.reduce((bi, s, i) => (dist(...s) > dist(...edges[bi]) ? i : bi), 0);
  return edges[best];
}

function slab(site: Site, inp: RuleInputs, regime: Regime): Concept {
  const [a, b] = frontageEdge(site);
  const len = dist(a, b);
  const u: Pt = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
  const n: Pt = [-u[1], u[0]]; // inward for a counter-clockwise ring
  const fe = site.edges[edgesOf(site.ring).findIndex(([p]) => p === a)];
  const depth = (fe?.road ? roadSetback(fe.w, regime) : 0) + (inp.type === "office" ? 20 : 16) + (regime === "high" ? 6 : 0);
  const E = 1000;
  const band: MultiPoly = [
    [
      [
        [a[0] - u[0] * E, a[1] - u[1] * E],
        [b[0] + u[0] * E, b[1] + u[1] * E],
        [b[0] + u[0] * E + n[0] * depth, b[1] + u[1] * E + n[1] * depth],
        [a[0] - u[0] * E + n[0] * depth, a[1] - u[1] * E + n[1] * depth],
      ],
    ],
  ];
  const plate = intersect(groundPlate(site, inp, regime), band);
  const r = stack(site, inp, regime, () => ({ mp: plate, part: "slab" }));
  return finish("slab", regime, r);
}

function courtyard(site: Site, inp: RuleInputs, regime: Regime): Concept {
  const base = groundPlate(site, inp, regime);
  const inner = insetUniform(base, 12);
  if (mpArea(inner) < 100) {
    return finish("courtyard", regime, { floors: [], stoppedBy: "Plot too small for a courtyard (needs > 24 m clear width)" });
  }
  const ring = difference(base, inner);
  const r = stack(site, inp, regime, () => ({ mp: ring, part: "ring" }));
  return finish("courtyard", regime, r, "Courtyard counts as unroofed open space");
}

const BUILDERS: Record<Exclude<ConceptKind, "brief">, typeof slab> = { podium: podiumTower, slab, courtyard };

export interface Brief {
  floors: number;
  coverage: number; // share of land area, 0.1–1
}

/** The user's own massing: plot outline scaled to the requested coverage, stacked to the requested floors, NOT fitted to rules. */
export function briefConcept(site: Site, inp: RuleInputs, brief: Brief): Concept {
  const plot: MultiPoly = [[site.ring]];
  const plate = shrinkTo(plot, Math.min(1, Math.max(0.05, brief.coverage)) * inp.L);
  const fh = typeInfo(inp.type).floorH;
  const floors: Floor[] = [];
  let z = 0;
  const area = mpArea(plate);
  for (let k = 0; k < Math.max(1, Math.min(120, Math.round(brief.floors))); k++) {
    const top = z + (k === 0 ? GROUND_FLOOR_H : fh);
    floors.push({ k, z0: z, z1: top, mp: plate, area, part: k < 1 ? "podium" : "tower" });
    z = top;
  }
  const gfa = area * floors.length;
  const regime: Regime = z >= HIGH_RISE_H || gfa >= LARGE_BUILDING_GFA ? "high" : "low";
  return {
    kind: "brief",
    name: CONCEPT_NAMES.brief,
    regime,
    floors,
    gfa,
    height: z,
    footprintMp: plate,
    footprint: area,
    largestFloor: area,
    stoppedBy: "Your requested floors (not fitted to rules)",
    note: "Checks your own brief against every rule",
  };
}

/** For each concept, try low-rise and high-rise rule sets and keep the one with more floor area. */
export function generateConcepts(site: Site, inp: RuleInputs, highRiseAllowed: boolean): Concept[] {
  return (Object.keys(BUILDERS) as (keyof typeof BUILDERS)[]).map((kind) => {
    const low = BUILDERS[kind](site, inp, "low");
    if (!highRiseAllowed) return low;
    const high = BUILDERS[kind](site, inp, "high");
    return high.gfa > low.gfa ? high : low;
  });
}
