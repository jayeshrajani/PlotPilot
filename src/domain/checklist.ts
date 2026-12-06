import type { Concept } from "./concepts";
import { roadEdgeSegments, type Site } from "./envelope";
import { dist, distPointSeg, edgesOf, minDistToSeg } from "./geo";
import {
  HIGH_RISE_H,
  LARGE_BUILDING_GFA,
  RULES,
  ZONE,
  roadSetback,
  typeInfo,
  type RuleId,
  type RuleInputs,
} from "./rules";

export type Status = "pass" | "fail" | "na" | "declared" | "off";

export interface CheckRow {
  id: RuleId;
  n: number;
  title: string;
  formula: string;
  source: string;
  status: Status;
  actual: string;
  limit: string;
  margin: string;
  wouldFail?: boolean;
}

export interface Declarations {
  permeable: boolean;
}

const f0 = (v: number) => Math.round(v).toLocaleString("en-US");
const f1 = (v: number) => v.toFixed(1);
const f2 = (v: number) => v.toFixed(2);

export function isHighRise(c: Concept) {
  return c.height >= HIGH_RISE_H || c.gfa >= LARGE_BUILDING_GFA;
}

export function checklist(c: Concept, site: Site, inp: RuleInputs, stationM: number, decl: Declarations): CheckRow[] {
  const L = inp.L;
  const O = L - c.footprint;
  const hr = isHighRise(c);
  const roads = roadEdgeSegments(site);
  const others = edgesOf(site.ring).filter((_, i) => !site.edges[i].road);
  const Wmax = Math.max(0, ...roads.map((r) => r.e.w));
  const empty = c.floors.length === 0;

  const rows: Record<RuleId, Omit<CheckRow, "id" | "n" | "title" | "formula" | "source">> = {} as never;
  const set = (id: RuleId, ok: boolean | null, actual: string, limit: string, margin: string, declared = false) => {
    rows[id] = { status: ok === null ? "na" : declared ? "declared" : ok ? "pass" : "fail", actual, limit, margin };
  };

  const farCap = ZONE.far * (1 + Math.min(inp.bonus, ZONE.maxBonus));
  set("far", c.gfa <= farCap * L + 1e-6, `${f2(c.gfa / L)} (${f0(c.gfa)} m²)`, `≤ ${f2(farCap)} (${f0(farCap * L)} m²)`, `${f0(farCap * L - c.gfa)} m²`);
  set("osr", O >= ZONE.osr * c.gfa - 1e-6, `${f0(O)} m²`, `≥ ${f0(ZONE.osr * c.gfa)} m²`, `${f0(O - ZONE.osr * c.gfa)} m²`);
  set("permeable", decl.permeable ? true : false, decl.permeable ? `Declared ≥ ${f0(0.5 * O)} m²` : "Not declared", `≥ ${f0(0.5 * O)} m²`, "—", decl.permeable);

  const r = typeInfo(inp.type).residential ? 0.3 : 0.1;
  const needO = Math.max(r * L, r * c.largestFloor);
  set("bca_open", O >= needO - 1e-6, `${f0(O)} m² (${f1((O / L) * 100)}%)`, `≥ ${f0(needO)} m² (${r * 100}% of L / largest floor)`, `${f0(O - needO)} m²`);

  if (!roads.length || empty) set("height_plane", null, "No road-facing edge", "—", "—");
  else {
    let worst = Infinity;
    for (const fl of c.floors)
      for (const poly of fl.mp)
        for (const ring of poly)
          for (const p of ring) {
            const allowed = Math.min(...roads.map((rd) => 2 * (distPointSeg(p, rd.seg[0], rd.seg[1]) + rd.e.w)));
            worst = Math.min(worst, allowed - fl.z1);
          }
    set("height_plane", worst >= -1e-3, `H ${f1(c.height)} m`, "≤ 2·(s+W) everywhere", `${f1(worst)} m`);
  }

  if (!roads.length || empty) set("road_setback", null, "No road-facing edge", "—", "—");
  else {
    let worst = Infinity;
    let a = Infinity;
    let req = 0;
    for (const rd of roads) {
      const need = c.height > 8 || c.floors.length > 2 ? roadSetback(rd.e.w, hr ? "high" : "low") : 0;
      const got = minDistToSeg(c.footprintMp, rd.seg[0], rd.seg[1]);
      if (got - need < worst) {
        worst = got - need;
        a = got;
        req = need;
      }
    }
    set("road_setback", worst >= -1e-3, `${f1(a)} m`, `≥ ${f1(req)} m`, `${f1(worst)} m`);
  }

  if (!others.length || empty) set("side_setback", null, "No side/rear edges", "—", "—");
  else {
    const need = hr ? 6 : c.height <= 9 ? 2 : 3;
    const got = Math.min(...others.map(([p, q]) => minDistToSeg(c.footprintMp, p, q)));
    set("side_setback", got >= need - 1e-3, `${f1(got)} m`, `≥ ${need} m`, `${f1(got - need)} m`);
  }

  if (!hr) set("hr_access", null, "Not high-rise / large", "—", "—");
  else {
    const fr = roads.reduce((s, rd) => s + dist(rd.seg[0], rd.seg[1]), 0);
    const needW = c.gfa > 30_000 ? 18 : 10;
    set("hr_access", fr >= 12 && Wmax >= needW, `fr ${f1(fr)} m, W ${f1(Wmax)} m`, `fr ≥ 12 m, W ≥ ${needW} m`, `W ${f1(Wmax - needW)} m`);
  }

  if (!hr) set("hr_far", null, "Not high-rise / large", "—", "—");
  else set("hr_far", c.gfa <= 10 * L + 1e-6, `${f2(c.gfa / L)}`, "≤ 10.00", `${f0(10 * L - c.gfa)} m²`);

  {
    const rooms = Math.floor((c.gfa * typeInfo(inp.type).efficiency) / 36);
    const retailGfa = inp.type === "retail" ? c.gfa : inp.type === "mixed" ? (c.floors[0]?.area ?? 0) : 0;
    let trigger = "";
    let needW = 12;
    if (inp.type === "hotel" && rooms > 80) trigger = `Hotel ~${rooms} rooms`;
    if (inp.type === "office" && c.gfa > 10_000) trigger = `Office ${f0(c.gfa)} m²`;
    if (retailGfa > 5_000) {
      trigger = `Retail ${f0(retailGfa)} m²`;
      if (retailGfa > 10_000) needW = 16;
    }
    if (!trigger) set("use_gate", null, "Below size thresholds", "—", "—");
    else {
      const near = stationM <= 500;
      set("use_gate", Wmax >= needW || near, `${trigger}; W ${f1(Wmax)} m; station ${f0(stationM)} m`, `W ≥ ${needW} m or station ≤ 500 m`, near ? "Station ✓" : `W ${f1(Wmax - needW)} m`);
    }
  }

  if (!hr || empty) set("fire_lane", null, "Not high-rise / large", "—", "—");
  else {
    const got = Math.min(...edgesOf(site.ring).map(([p, q]) => minDistToSeg(c.footprintMp, p, q)));
    set("fire_lane", got >= 6 - 1e-3, `${f1(got)} m clear`, "≥ 6 m ring", `${f1(got - 6)} m`);
  }

  return RULES.map((m) => {
    const row = rows[m.id];
    const off = !inp.enabled[m.id];
    return {
      id: m.id,
      n: m.n,
      title: m.title,
      formula: m.formula,
      source: m.source,
      ...row,
      status: off ? "off" : row.status,
      wouldFail: off && row.status === "fail",
    };
  });
}

export const verdict = (rows: CheckRow[], c: Concept, site: SiteCheck[] = []) =>
  c.floors.length > 0 && !rows.some((r) => r.status === "fail") && !site.some((s) => s.status === "fail") ? "pass" : "fail";

export interface SiteCheck {
  id: "zone" | "zone_whole" | "road" | "buildable";
  title: string;
  status: "pass" | "fail";
  detail: string;
}

/** Plot-level conditions that apply to every concept. */
export function siteChecks(a: { centroidInZone: boolean; allInZone: boolean; site: Site; groundArea: number }): SiteCheck[] {
  const roads = a.site.edges.filter((e) => e.road);
  const mapped = roads.filter((e) => e.src !== "assumed");
  return [
    {
      id: "zone",
      title: "Inside zone Y.10-6",
      status: a.centroidInZone ? "pass" : "fail",
      detail: a.centroidInZone ? "Plot centre lies in ย.๑๐-๖ (BMA zoning layer)" : "Outside the one implemented zone — Y.10 rules would not apply here",
    },
    {
      id: "zone_whole",
      title: "Whole plot in one zone",
      status: a.allInZone ? "pass" : "fail",
      detail: a.allInZone ? "Every corner is inside Y.10-6" : "Plot crosses the zone boundary; split-zone plots need per-part rules",
    },
    {
      id: "road",
      title: "Frontage on a public road",
      status: mapped.length ? "pass" : "fail",
      detail: mapped.length
        ? `${mapped.map((e) => `${e.name || "Road"} (W ${e.w} m${e.src === "user" ? ", set by you" : ""})`).join(" · ")}`
        : "No BMA-mapped road within 20 m of any edge. Click an edge to declare the road and its width.",
    },
    {
      id: "buildable",
      title: "Buildable area after setbacks",
      status: a.groundArea >= 30 ? "pass" : "fail",
      detail: a.groundArea >= 30 ? `${Math.round(a.groundArea).toLocaleString("en-US")} m² left after setbacks` : "Setbacks consume the whole plot",
    },
  ];
}
