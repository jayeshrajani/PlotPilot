import { difference, edgesOf, insetByEdges, mpArea, type MultiPoly, type Ring } from "./geo";
import { HIGH_RISE_H, roadSetback, sideSetback, type Enabled, type Regime, type RuleId } from "./rules";

export interface EdgeInfo {
  road: boolean;
  w: number;
  name: string;
  src: "auto" | "user" | "assumed";
}

export interface Site {
  ring: Ring; // local metres, counter-clockwise
  edges: EdgeInfo[];
}

export interface Slice {
  z0: number;
  z1: number;
  mp: MultiPoly;
  area: number;
  planeCut: boolean;
}

export const LOW_CAP = HIGH_RISE_H - 0.01;
export const HIGH_CAP = 240;
const STEP = 3;

/** Per-edge inset distances at height z. */
export function insets(site: Site, z: number, regime: Regime, en: Enabled): { d: number[]; plane: boolean } {
  let plane = false;
  const d = site.edges.map((e) => {
    let v = 0;
    if (e.road) {
      const base = en.road_setback ? roadSetback(e.w, regime) : 0;
      v = base;
      if (en.height_plane && z / 2 - e.w > v) {
        v = z / 2 - e.w;
        plane = true;
      }
    } else if (en.side_setback) {
      v = sideSetback(regime === "low" ? HIGH_RISE_H - 1 : z, regime);
    }
    if (regime === "high" && en.fire_lane) v = Math.max(v, 6);
    return v;
  });
  return { d, plane };
}

export function envelopeAt(site: Site, z: number, regime: Regime, en: Enabled): MultiPoly {
  return insetByEdges([[site.ring]], site.ring, insets(site, z, regime, en).d);
}

export interface Envelope {
  regime: Regime;
  slices: Slice[];
  ground: MultiPoly;
  volume: number;
  top: number;
  ruleShapes: Partial<Record<RuleId, MultiPoly>>;
}

export function computeEnvelope(site: Site, regime: Regime, en: Enabled): Envelope {
  const cap = regime === "low" ? LOW_CAP : HIGH_CAP;
  const slices: Slice[] = [];
  let prevKey = "";
  for (let z0 = 0; z0 < cap; z0 += STEP) {
    const z1 = Math.min(z0 + STEP, cap);
    const { d, plane } = insets(site, z1, regime, en);
    const key = d.map((v) => v.toFixed(3)).join(",");
    if (key === prevKey && slices.length) {
      slices[slices.length - 1].z1 = z1;
      continue;
    }
    const mp = insetByEdges([[site.ring]], site.ring, d);
    const area = mpArea(mp);
    if (area < 1) break;
    slices.push({ z0, z1, mp, area, planeCut: plane });
    prevKey = key;
  }
  const volume = slices.reduce((s, x) => s + x.area * (x.z1 - x.z0), 0);

  const plot: MultiPoly = [[site.ring]];
  const strip = (dist: (i: number) => number): MultiPoly => {
    const d = site.edges.map((_, i) => dist(i));
    const inner = insetByEdges(plot, site.ring, d);
    return d.some((v) => v > 0) ? difference(plot, inner) : [];
  };
  const ruleShapes: Partial<Record<RuleId, MultiPoly>> = {
    road_setback: en.road_setback ? strip((i) => (site.edges[i].road ? roadSetback(site.edges[i].w, regime) : 0)) : [],
    side_setback: en.side_setback
      ? strip((i) => (site.edges[i].road ? 0 : sideSetback(regime === "low" ? HIGH_RISE_H - 1 : HIGH_RISE_H, regime)))
      : [],
    fire_lane: regime === "high" && en.fire_lane ? strip(() => 6) : [],
  };
  return { regime, slices, ground: slices[0]?.mp ?? [], volume, top: slices.at(-1)?.z1 ?? 0, ruleShapes };
}

export function roadEdgeSegments(site: Site) {
  return edgesOf(site.ring)
    .map((seg, i) => ({ seg, i, e: site.edges[i] }))
    .filter((x) => x.e.road);
}
