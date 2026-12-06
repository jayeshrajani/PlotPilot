import { describe, expect, it } from "vitest";
import zoneRaw from "../../public/data/zone.geojson?raw";
import { checklist, siteChecks, verdict, type CheckRow, type SiteCheck } from "./checklist";
import { briefConcept, generateConcepts, type Concept } from "./concepts";
import { computeEnvelope, type EdgeInfo, type Site } from "./envelope";
import {
  distPointSeg,
  edgesOf,
  insetByEdges,
  isSelfIntersecting,
  mpArea,
  pointInRing,
  ringArea,
  toLocal,
  type MultiPoly,
  type Pt,
  type Ring,
} from "./geo";
import {
  ALL_ON,
  GROUND_FLOOR_H,
  gfaCap,
  roadSetback,
  sideSetback,
  typeInfo,
  type BuildingType,
  type RuleId,
  type RuleInputs,
} from "./rules";
import { allInZone, buildSite, inZone, nearestStation, userEdgeIndex, type EdgeOverride, type RoadSeg } from "./site";

const RECT: Ring = [
  [0, 0],
  [40, 0],
  [40, 50],
  [0, 50],
];

const road = (w: number, name = "Soi"): EdgeInfo => ({ road: true, w, name, src: "user" });
const side = (): EdgeInfo => ({ road: false, w: 0, name: "", src: "auto" });

function siteWithRoad(ring: Ring, roadEdge: number, w: number): Site {
  return { ring, edges: ring.map((_, i) => (i === roadEdge ? road(w) : side())) };
}

function inputs(site: Site): RuleInputs {
  const L = ringArea(site.ring);
  const maxRoadW = Math.max(0, ...site.edges.filter((e) => e.road).map((e) => e.w));
  return { L, type: "condo", bonus: 0, enabled: ALL_ON, maxRoadW };
}

function highRiseAllowed(site: Site): boolean {
  const roads = edgesOf(site.ring).filter((_, i) => site.edges[i].road);
  const fr = roads.reduce((s, [a, b]) => s + Math.hypot(b[0] - a[0], b[1] - a[1]), 0);
  return fr >= 12 && Math.max(0, ...site.edges.filter((e) => e.road).map((e) => e.w)) >= 10;
}

const distToBoundary = (p: Pt, r: Ring) => Math.min(...edgesOf(r).map(([a, b]) => distPointSeg(p, a, b)));

function expectInsideRing(mp: MultiPoly, r: Ring) {
  for (const poly of mp)
    for (const ring of poly)
      for (const p of ring) {
        const ok = pointInRing(p, r) || distToBoundary(p, r) < 0.01;
        if (!ok) throw new Error(`vertex ${p.join(",")} outside plot`);
      }
}

function expectConceptInvariants(c: Concept, L: number) {
  if (!c.floors.length) return;
  expect(c.gfa).toBe(c.floors.reduce((s, f) => s + f.area, 0));
  expect(c.gfa).toBeLessThanOrEqual(8 * L + 1e-6);
  expect(c.footprint).toBeLessThanOrEqual(L + 1e-6);
  for (const f of c.floors) {
    expect(f.area).toBeCloseTo(mpArea(f.mp), 9);
    expect(f.area).toBeLessThanOrEqual(c.footprint + 1e-6);
  }
  expect(c.height).toBe(c.floors.at(-1)!.z1);
  if (c.regime === "low") expect(c.gfa).toBeLessThan(10_000);
}

// Rows whose geometry comes straight from the envelope: a generated concept must never fail them.
const GEOMETRIC: RuleId[] = ["far", "osr", "bca_open", "height_plane", "road_setback", "side_setback", "hr_far", "fire_lane"];
const geometricFails = (rows: CheckRow[]) => rows.filter((r) => GEOMETRIC.includes(r.id) && r.status === "fail");

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("geo", () => {
  it("computes ring and multipolygon area", () => {
    expect(ringArea(RECT)).toBe(2000);
    expect(ringArea(RECT.slice().reverse())).toBe(-2000);
    expect(mpArea([[RECT]])).toBe(2000);
    const hole: Ring = [
      [10, 10],
      [20, 10],
      [20, 20],
      [10, 20],
    ];
    expect(mpArea([[RECT, hole]])).toBe(1900);
  });

  it("insets every edge of a rectangle by its own distance", () => {
    const out = insetByEdges([[RECT]], RECT, [3, 3, 3, 3]);
    expect(Math.abs(mpArea(out) - 34 * 44) / (34 * 44)).toBeLessThan(0.01);
    expectInsideRing(out, RECT);
    const uneven = insetByEdges([[RECT]], RECT, [6, 0, 2, 0]);
    expect(Math.abs(mpArea(uneven) - 40 * 42) / (40 * 42)).toBeLessThan(0.01);
  });

  it("insets remove everything closer than the distance, even at obtuse and reflex corners", () => {
    const shapes: Ring[] = [
      [
        [0, 0],
        [40, 0],
        [55, 30],
        [20, 50],
        [-10, 30],
      ],
      [
        [0, 0],
        [60, 0],
        [60, 35],
        [28, 35],
        [28, 70],
        [0, 70],
      ],
    ];
    for (const r of shapes) {
      const d = r.map((_, i) => 4 + i);
      const out = insetByEdges([[r]], r, d);
      expect(mpArea(out)).toBeGreaterThan(0);
      for (const poly of out)
        for (const ring of poly)
          for (const p of ring)
            edgesOf(r).forEach(([a, b], i) => expect(distPointSeg(p, a, b)).toBeGreaterThanOrEqual(d[i] - 1e-6));
    }
  });

  it("detects self-intersection and duplicate corners", () => {
    expect(isSelfIntersecting(RECT)).toBe(false);
    const bowtie: Ring = [
      [0, 0],
      [40, 50],
      [40, 0],
      [0, 50],
    ];
    expect(isSelfIntersecting(bowtie)).toBe(true);
    const dup: Ring = [[0, 0], [40, 0], [40, 0], [40, 50], [0, 50]];
    expect(isSelfIntersecting(dup)).toBe(true);
    const nearDup: Ring = [[0, 0], [40, 0], [40, 50], [0.01, 0.02]];
    expect(isSelfIntersecting(nearDup)).toBe(true);
  });
});

describe("rules", () => {
  it("road setback", () => {
    expect(roadSetback(8, "low")).toBe(2);
    expect(roadSetback(10, "low")).toBe(1);
    expect(roadSetback(15, "low")).toBe(1.5);
    expect(roadSetback(20, "low")).toBe(2);
    expect(roadSetback(30, "low")).toBe(2);
    expect(roadSetback(8, "high")).toBe(6);
    expect(roadSetback(30, "high")).toBe(6);
    expect(roadSetback(0, "low")).toBe(6);
  });

  it("side setback", () => {
    expect(sideSetback(9, "low")).toBe(2);
    expect(sideSetback(9.01, "low")).toBe(3);
    expect(sideSetback(22, "low")).toBe(3);
    expect(sideSetback(5, "high")).toBe(6);
    expect(sideSetback(100, "high")).toBe(6);
  });

  it("GFA cap", () => {
    const base = { type: "condo" as const, bonus: 0, enabled: ALL_ON, maxRoadW: 10 };
    expect(gfaCap({ ...base, L: 1000 }, "low").cap).toBe(8000);
    expect(gfaCap({ ...base, L: 2000 }, "low").cap).toBe(9999);
    expect(gfaCap({ ...base, L: 2000 }, "high").cap).toBe(16000);
    // FAR with the full 20% bonus (9.6L) stays under the 10L high-rise cap.
    expect(gfaCap({ ...base, L: 2000, bonus: 0.5 }, "high").cap).toBeCloseTo(19200, 6);
    expect(gfaCap({ ...base, L: 5000 }, "high")).toEqual({ cap: 30000, by: "30,000 m² limit on roads under 18 m" });
    expect(gfaCap({ ...base, L: 5000, maxRoadW: 18 }, "high").cap).toBe(40000);
    expect(gfaCap({ ...base, L: 2000, enabled: { ...ALL_ON, far: false } }, "high").cap).toBe(20000);
  });
});

describe("envelope", () => {
  const site = siteWithRoad(RECT, 0, 10);

  it("high-rise slices stay inside the plot and shrink with height", () => {
    const env = computeEnvelope(site, "high", ALL_ON);
    expect(env.slices.length).toBeGreaterThan(1);
    let prev = Infinity;
    for (const s of env.slices) {
      expect(s.area).toBeLessThanOrEqual(2000);
      expect(s.area).toBeLessThanOrEqual(prev + 1e-6);
      expect(s.z1).toBeGreaterThan(s.z0);
      expectInsideRing(s.mp, RECT);
      prev = s.area;
    }
    expect(mpArea(env.ruleShapes.road_setback!)).toBeGreaterThan(0);
    expect(env.top).toBe(env.slices.at(-1)!.z1);
  });

  it("dropping the height plane never lowers the top", () => {
    for (const regime of ["low", "high"] as const) {
      const on = computeEnvelope(site, regime, ALL_ON);
      const off = computeEnvelope(site, regime, { ...ALL_ON, height_plane: false });
      expect(off.top).toBeGreaterThanOrEqual(on.top);
      expect(off.volume).toBeGreaterThanOrEqual(on.volume - 1e-6);
    }
  });
});

describe("concepts + checklist", () => {
  it("40x50 plot on a 10 m road: three valid concepts, at least two pass", () => {
    const site = siteWithRoad(RECT, 0, 10);
    const inp = inputs(site);
    expect(inp.L).toBe(2000);
    const concepts = generateConcepts(site, inp, highRiseAllowed(site));
    expect(concepts).toHaveLength(3);
    let passes = 0;
    for (const c of concepts) {
      expectConceptInvariants(c, inp.L);
      for (const f of c.floors) expectInsideRing(f.mp, RECT);
      const rows = checklist(c, site, inp, 1000, { permeable: true });
      expect(rows).toHaveLength(11);
      if (c.floors.length) expect(geometricFails(rows)).toEqual([]);
      if (verdict(rows, c) === "pass") passes++;
    }
    expect(passes).toBeGreaterThanOrEqual(2);
  });

  it("a 4 m road rules out high-rise and still gives valid low-rise concepts", () => {
    const site = siteWithRoad(RECT, 0, 4);
    const inp = inputs(site);
    expect(highRiseAllowed(site)).toBe(false);
    const concepts = generateConcepts(site, inp, false);
    expect(concepts).toHaveLength(3);
    expect(concepts.some((c) => c.floors.length > 0)).toBe(true);
    for (const c of concepts) {
      expect(c.regime).toBe("low");
      expect(c.height).toBeLessThan(23);
      expectConceptInvariants(c, inp.L);
      for (const f of c.floors) expectInsideRing(f.mp, RECT);
      const rows = checklist(c, site, inp, 1000, { permeable: true });
      if (c.floors.length) expect(geometricFails(rows)).toEqual([]);
    }
  });

  it("L-shaped plot (reflex corner) concepts pass every geometric check", () => {
    const ring: Ring = [
      [0, 0],
      [60, 0],
      [60, 35],
      [28, 35],
      [28, 70],
      [0, 70],
    ];
    const site = siteWithRoad(ring, 2, 12);
    const inp = inputs(site);
    for (const c of generateConcepts(site, inp, highRiseAllowed(site))) {
      expectConceptInvariants(c, inp.L);
      for (const f of c.floors) expectInsideRing(f.mp, ring);
      if (c.floors.length) expect(geometricFails(checklist(c, site, inp, 1000, { permeable: true }))).toEqual([]);
    }
  });
});

describe("fuzz", () => {
  it("random star-shaped plots: floors stay inside, checklist holds", () => {
    const rnd = mulberry32(12345);
    let checked = 0;
    for (let t = 0; t < 50; t++) {
      const n = 5 + Math.floor(rnd() * 5);
      const ring: Ring = [];
      for (let i = 0; i < n; i++) {
        const th = ((i + 0.15 + rnd() * 0.7) / n) * 2 * Math.PI;
        const r = 20 + rnd() * 40;
        ring.push([r * Math.cos(th), r * Math.sin(th)]);
      }
      expect(ringArea(ring)).toBeGreaterThan(0);
      if (isSelfIntersecting(ring)) continue;
      const site: Site = {
        ring,
        edges: ring.map((_, i) => (i === 0 || (t % 3 === 0 && i === 2) ? road(4 + Math.round(rnd() * 26)) : side())),
      };
      const inp = inputs(site);
      const concepts = generateConcepts(site, inp, highRiseAllowed(site));
      expect(concepts).toHaveLength(3);
      for (const c of concepts) {
        expectConceptInvariants(c, inp.L);
        for (const f of c.floors) expectInsideRing(f.mp, ring);
        let rows: CheckRow[] = [];
        expect(() => (rows = checklist(c, site, inp, 300 + rnd() * 2000, { permeable: rnd() < 0.5 }))).not.toThrow();
        expect(["pass", "fail"]).toContain(verdict(rows, c));
        if (c.floors.length) expect(geometricFails(rows), `plot ${t} ${c.kind}/${c.regime}`).toEqual([]);
      }
      checked++;
    }
    expect(checked).toBeGreaterThanOrEqual(45);
  }, 30_000);
});

describe("site", () => {
  // ~40 m x 50 m around the local origin, drawn clockwise (up, right, down, left).
  const dLon = 40 / (111320 * Math.cos((13.7364 * Math.PI) / 180));
  const dLat = 50 / 110600;
  const cw: Pt[] = [
    [100.5553, 13.7364],
    [100.5553, 13.7364 + dLat],
    [100.5553 + dLon, 13.7364 + dLat],
    [100.5553 + dLon, 13.7364],
  ];
  const roads: RoadSeg[] = [];
  const sameEdge = (s: [Pt, Pt], u: [Pt, Pt]) => {
    const eq = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
    return (eq(s[0], u[0]) && eq(s[1], u[1])) || (eq(s[0], u[1]) && eq(s[1], u[0]));
  };

  it("reverses a clockwise ring and applies overrides to the right physical edge", () => {
    const local = cw.map(toLocal);
    expect(ringArea(local)).toBeLessThan(0);
    const userEdges = edgesOf(local);
    for (let u = 0; u < 4; u++) {
      const site = buildSite(cw, roads, { [u]: { road: true, w: 14 } });
      expect(ringArea(site.ring)).toBeGreaterThan(0);
      const siteEdges = edgesOf(site.ring);
      const si = userEdgeIndex(u, cw);
      expect(sameEdge(siteEdges[si], userEdges[u])).toBe(true);
      expect(site.edges[si]).toMatchObject({ road: true, w: 14, src: "user" });
      site.edges.forEach((e, i) => {
        if (i !== si) expect(e.src).not.toBe("user");
      });
    }
  });

  it("keeps a counter-clockwise ring as is", () => {
    const ccw = cw.slice().reverse();
    const site = buildSite(ccw, roads, { 2: { road: false } });
    expect(site.ring).toEqual(ccw.map(toLocal));
    expect(userEdgeIndex(2, ccw)).toBe(2);
    expect(site.edges[2]).toMatchObject({ road: false, src: "user" });
  });

  it("detects a parallel road and treats the rest as side edges", () => {
    const local = cw.map(toLocal);
    // Road centreline 8 m beyond the top edge (user edge 1).
    const [a, b] = edgesOf(local)[1];
    const off = (p: Pt): Pt => [p[0], p[1] + 8];
    const site = buildSite(cw, [{ a: off(a), b: off(b), w: 12, name: "Sukhumvit Soi" }], {});
    const si = userEdgeIndex(1, cw);
    expect(site.edges[si]).toMatchObject({ road: true, w: 12, src: "auto" });
    expect(site.edges.filter((e) => e.road)).toHaveLength(1);
  });
});

const DECL = { permeable: true };
const statusOf = (rows: CheckRow[]) => Object.fromEntries(rows.map((r) => [r.id, r.status])) as Record<RuleId, CheckRow["status"]>;
const rowOf = (rows: CheckRow[], id: RuleId) => rows.find((r) => r.id === id)!;

describe("brief concept", () => {
  const site = siteWithRoad(RECT, 0, 10);
  const inp = inputs(site);

  it("stacks exactly the requested floors on a plate of the requested coverage", () => {
    const cases: [BuildingType, number, number][] = [
      ["condo", 3, 0.3],
      ["condo", 7, 0.5],
      ["office", 12, 0.6],
      ["retail", 1, 1],
      ["hotel", 60, 0.9],
      ["mixed", 20, 0.15],
    ];
    for (const [type, floors, coverage] of cases) {
      const c = briefConcept(site, { ...inp, type }, { floors, coverage });
      const plate = c.floors[0].area;
      expect(c.kind).toBe("brief");
      expect(c.floors).toHaveLength(floors);
      expect(plate).toBeCloseTo(mpArea(c.floors[0].mp), 9);
      for (const f of c.floors) expect(f.area).toBe(plate);
      expect(c.gfa).toBe(plate * floors);
      expect(Math.abs(c.gfa - c.floors.reduce((s, f) => s + f.area, 0))).toBeLessThan(1e-9 * c.gfa);
      expect(Math.abs(c.footprint - coverage * inp.L) / (coverage * inp.L)).toBeLessThan(0.01);
      expect(c.footprint).toBeLessThanOrEqual(coverage * inp.L + 1e-6);
      expect(c.footprint).toBeCloseTo(mpArea(c.footprintMp), 9);
      expect(c.largestFloor).toBe(plate);
      expectInsideRing(c.footprintMp, RECT);
      const H = GROUND_FLOOR_H + (floors - 1) * typeInfo(type).floorH;
      expect(c.height).toBeCloseTo(H, 9);
      expect(c.height).toBe(c.floors.at(-1)!.z1);
      expect(c.regime).toBe(H >= 23 || c.gfa >= 10_000 ? "high" : "low");
    }
  });

  it("regime switches at 23 m height and at 10,000 m² GFA", () => {
    // condo: 6 floors = 20.5 m, 7 floors = 23.7 m
    expect(briefConcept(site, inp, { floors: 6, coverage: 0.3 }).regime).toBe("low");
    expect(briefConcept(site, inp, { floors: 7, coverage: 0.3 }).regime).toBe("high");
    // full coverage on L = 2000: 4 floors = 8,000 m², 5 floors = exactly 10,000 m² at 17.3 m
    expect(briefConcept(site, inp, { floors: 4, coverage: 1 }).regime).toBe("low");
    const five = briefConcept(site, inp, { floors: 5, coverage: 1 });
    expect(five.gfa).toBe(10_000);
    expect(five.height).toBeCloseTo(17.3, 9);
    expect(five.regime).toBe("high");
  });

  it("clamps floors to at least 1 and coverage to at least 5%", () => {
    const c = briefConcept(site, inp, { floors: 0, coverage: 0 });
    expect(c.floors).toHaveLength(1);
    expect(c.height).toBe(GROUND_FLOOR_H);
    expect(Math.abs(c.footprint - 0.05 * inp.L) / (0.05 * inp.L)).toBeLessThan(0.01);
  });

  it("an oversized brief (60 floors, 90% coverage, 10 m road) fails the geometric rules", () => {
    const c = briefConcept(site, inp, { floors: 60, coverage: 0.9 });
    expect(c.regime).toBe("high");
    expect(c.gfa / inp.L).toBeCloseTo(54, 0);
    const rows = checklist(c, site, inp, 1000, DECL);
    const s = statusOf(rows);
    for (const id of ["far", "osr", "bca_open", "height_plane", "road_setback"] as RuleId[]) expect(s[id], id).toBe("fail");
    // high-rise: 6 m sides and fire lane, GFA > 10·L, GFA > 30,000 on a road under 18 m
    for (const id of ["side_setback", "fire_lane", "hr_far", "hr_access"] as RuleId[]) expect(s[id], id).toBe("fail");
    expect(verdict(rows, c)).toBe("fail");
  });

  it("a modest brief (3 floors, 30% coverage) passes, matching a hand calculation", () => {
    const c = briefConcept(site, inp, { floors: 3, coverage: 0.3 });
    // plate = 40x50 scaled by sqrt(0.3) about the centre: ~21.9 x 27.4 = 600 m²
    const k = 1 - Math.sqrt(0.3);
    expect(c.height).toBeCloseTo(10.9, 9);
    expect(c.regime).toBe("low");
    expect(c.gfa).toBeCloseTo(1800, 0);
    const rows = checklist(c, site, inp, 1000, DECL);
    expect(statusOf(rows)).toEqual({
      far: "pass",
      osr: "pass",
      permeable: "declared",
      bca_open: "pass",
      height_plane: "pass",
      road_setback: "pass",
      side_setback: "pass",
      hr_access: "na",
      hr_far: "na",
      use_gate: "na",
      fire_lane: "na",
    });
    // FAR 0.90 of 8.00; O = 2000 − 600 = 1400 ≥ 4%·1800 = 72 and ≥ 30%·L = 600
    expect(rowOf(rows, "far").actual).toMatch(/^0\.90 \(1,800 m²\)$/);
    expect(rowOf(rows, "far").margin).toBe("14,200 m²");
    expect(rowOf(rows, "osr").actual).toBe("1,400 m²");
    expect(rowOf(rows, "osr").margin).toBe("1,328 m²");
    expect(rowOf(rows, "bca_open").margin).toBe("800 m²");
    // road gap 25·k ≈ 11.31 m (need W/10 = 1 m); side gap 20·k ≈ 9.05 m (need 3 m above 9 m)
    expect(rowOf(rows, "road_setback").actual).toBe(`${(25 * k).toFixed(1)} m`);
    expect(rowOf(rows, "road_setback").limit).toBe("≥ 1.0 m");
    expect(rowOf(rows, "side_setback").actual).toBe(`${(20 * k).toFixed(1)} m`);
    expect(rowOf(rows, "side_setback").limit).toBe("≥ 3 m");
    // plane margin at the top floor: 2·(11.31 + 10) − 10.9 ≈ 31.7 m
    expect(rowOf(rows, "height_plane").margin).toBe(`${(2 * (25 * k + 10) - 10.9).toFixed(1)} m`);
    expect(verdict(rows, c)).toBe("pass");
  });
});

describe("siteChecks + verdict", () => {
  const base = siteWithRoad(RECT, 0, 10);
  const withSrc = (src: "auto" | "user" | "assumed"): Site => ({
    ring: RECT,
    edges: base.edges.map((e) => (e.road ? { ...e, src } : e)),
  });
  const ok = { centroidInZone: true, allInZone: true, site: base, groundArea: 1000 };
  const st = (sc: SiteCheck[]) => Object.fromEntries(sc.map((s) => [s.id, s.status]));

  it("returns the four plot-level rows in order", () => {
    const sc = siteChecks(ok);
    expect(sc.map((s) => s.id)).toEqual(["zone", "zone_whole", "road", "buildable"]);
    expect(sc.every((s) => s.status === "pass")).toBe(true);
  });

  it("zone rows follow the zone flags", () => {
    expect(st(siteChecks({ ...ok, centroidInZone: false }))).toMatchObject({ zone: "fail", zone_whole: "pass" });
    expect(st(siteChecks({ ...ok, allInZone: false }))).toMatchObject({ zone: "pass", zone_whole: "fail" });
  });

  it("road passes only with an auto-detected or user-set road edge", () => {
    expect(st(siteChecks({ ...ok, site: withSrc("assumed") })).road).toBe("fail");
    expect(st(siteChecks({ ...ok, site: withSrc("auto") })).road).toBe("pass");
    expect(st(siteChecks({ ...ok, site: withSrc("user") })).road).toBe("pass");
    const noRoad: Site = { ring: RECT, edges: RECT.map(side) };
    expect(st(siteChecks({ ...ok, site: noRoad })).road).toBe("fail");
    const mixed: Site = { ring: RECT, edges: [{ ...road(6), src: "assumed" }, side(), { ...road(12), src: "auto" }, side()] };
    const r = siteChecks({ ...ok, site: mixed }).find((s) => s.id === "road")!;
    expect(r.status).toBe("pass");
    expect(r.detail).toContain("W 12 m");
    expect(r.detail).not.toContain("W 6 m");
  });

  it("buildable fails below 30 m² of ground area", () => {
    expect(st(siteChecks({ ...ok, groundArea: 29.9 })).buildable).toBe("fail");
    expect(st(siteChecks({ ...ok, groundArea: 30 })).buildable).toBe("pass");
    expect(st(siteChecks({ ...ok, groundArea: 0 })).buildable).toBe("fail");
  });

  it("a failing site check fails a concept whose rule rows all pass", () => {
    const inp = inputs(base);
    const c = generateConcepts(base, inp, highRiseAllowed(base)).find((x) => verdict(checklist(x, base, inp, 1000, DECL), x) === "pass")!;
    expect(c).toBeDefined();
    const rows = checklist(c, base, inp, 1000, DECL);
    expect(rows.some((r) => r.status === "fail")).toBe(false);
    expect(verdict(rows, c, siteChecks(ok))).toBe("pass");
    const bad = [
      { ...ok, centroidInZone: false },
      { ...ok, allInZone: false },
      { ...ok, site: withSrc("assumed") },
      { ...ok, groundArea: 10 },
    ];
    for (const a of bad) expect(verdict(rows, c, siteChecks(a))).toBe("fail");
  });

  it("an empty concept never passes", () => {
    const c: Concept = { ...briefConcept(base, inputs(base), { floors: 1, coverage: 0.3 }), floors: [] };
    expect(verdict([], c, siteChecks(ok))).toBe("fail");
  });
});

describe("zone membership", () => {
  const sq = (lon0: number, lat0: number, lon1: number, lat1: number): Pt[] => [
    [lon0, lat0],
    [lon1, lat0],
    [lon1, lat1],
    [lon0, lat1],
  ];
  const fc = (...geoms: GeoJSON.Geometry[]): GeoJSON.FeatureCollection => ({
    type: "FeatureCollection",
    features: geoms.map((geometry) => ({ type: "Feature", properties: {}, geometry })),
  });
  const poly = (...rings: Pt[][]): GeoJSON.Polygon => ({ type: "Polygon", coordinates: rings.map((r) => [...r, r[0]]) });
  const zone = fc(poly(sq(100.55, 13.73, 100.56, 13.74)));

  it("plot fully inside", () => {
    const p = sq(100.553, 13.733, 100.5534, 13.7334);
    expect(inZone(p, zone)).toBe(true);
    expect(allInZone(p, zone)).toBe(true);
  });

  it("plot straddling with its centre inside", () => {
    const p = sq(100.559, 13.735, 100.5602, 13.7354);
    expect(inZone(p, zone)).toBe(true);
    expect(allInZone(p, zone)).toBe(false);
  });

  it("plot straddling with its centre outside", () => {
    const p = sq(100.5598, 13.735, 100.561, 13.7354);
    expect(inZone(p, zone)).toBe(false);
    expect(allInZone(p, zone)).toBe(false);
  });

  it("plot fully outside", () => {
    const p = sq(100.57, 13.735, 100.5704, 13.7354);
    expect(inZone(p, zone)).toBe(false);
    expect(allInZone(p, zone)).toBe(false);
  });

  it("respects holes, multipolygons and empty collections", () => {
    const holed = fc(poly(sq(100.55, 13.73, 100.56, 13.74), sq(100.553, 13.733, 100.557, 13.737)));
    const inHole = sq(100.554, 13.734, 100.5544, 13.7344);
    expect(inZone(inHole, holed)).toBe(false);
    expect(allInZone(inHole, holed)).toBe(false);
    const multi = fc({ type: "MultiPolygon", coordinates: [poly(sq(100.5, 13.7, 100.51, 13.71)).coordinates, poly(sq(100.55, 13.73, 100.56, 13.74)).coordinates] });
    const p = sq(100.553, 13.733, 100.5534, 13.7334);
    expect(inZone(p, multi)).toBe(true);
    expect(allInZone(p, multi)).toBe(true);
    expect(inZone(p, fc())).toBe(false);
    expect(allInZone(p, fc())).toBe(false);
  });

  it("whole-plot check catches an edge that leaves a concave zone between two inside corners", () => {
    const L = fc(
      poly([
        [100.55, 13.73],
        [100.56, 13.73],
        [100.56, 13.732],
        [100.552, 13.732],
        [100.552, 13.74],
        [100.55, 13.74],
      ]),
    );
    const p: Pt[] = [
      [100.5505, 13.7305],
      [100.5595, 13.7305],
      [100.5515, 13.7395],
    ];
    expect(allInZone(p, L)).toBe(false);
  });
});

describe("presets: checks measure the final geometry against the current inputs", () => {
  const ZONE_FC = JSON.parse(zoneRaw) as GeoJSON.FeatureCollection;
  // Copies of PRESETS in src/store.ts (lon/lat).
  const PRESET_PLOTS: Record<string, Pt[]> = {
    rect: [
      [100.5531426, 13.7377984],
      [100.5531323, 13.7381576],
      [100.5535945, 13.7381702],
      [100.5536048, 13.737811],
    ],
    L: [
      [100.5519245, 13.7396038],
      [100.5519442, 13.7390651],
      [100.5522676, 13.7390763],
      [100.5522571, 13.7393635],
      [100.5525806, 13.7393747],
      [100.5525714, 13.7396261],
    ],
    pent: [
      [100.5558274, 13.7364233],
      [100.555823, 13.7368275],
      [100.5555449, 13.7368875],
      [100.5553164, 13.7366426],
      [100.5555321, 13.7363664],
    ],
  };

  function setup(plot: Pt[], w: number): { site: Site; inp: RuleInputs; sc: SiteCheck[] } {
    const local = plot.map(toLocal);
    const len = ([a, b]: [Pt, Pt]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
    const long = edgesOf(local).reduce((bi, e, i, es) => (len(e) > len(es[bi]) ? i : bi), 0);
    const ov: Record<number, EdgeOverride> = Object.fromEntries(plot.map((_, i) => [i, i === long ? { road: true, w } : { road: false }]));
    const site = buildSite(plot, [], ov);
    return { site, inp: inputs(site), sc: inZoneChecks(site) };
  }

  // Zone membership is asserted separately below; here the plot is taken as in zone.
  const inZoneChecks = (site: Site) =>
    siteChecks({ centroidInZone: true, allInZone: true, site, groundArea: computeEnvelope(site, "low", ALL_ON).slices[0]?.area ?? 0 });

  for (const id of ["rect", "L", "pent"]) {
    it(`${id} preset lies inside zone Y.10-6`, () => {
      expect(inZone(PRESET_PLOTS[id], ZONE_FC)).toBe(true);
      expect(allInZone(PRESET_PLOTS[id], ZONE_FC)).toBe(true);
    });
  }

  for (const [id, plot] of Object.entries(PRESET_PLOTS)) {
    it(`${id}: concepts pass on a 10 m road, adapt to 4 m, and the 10 m geometry fails at 4 m`, () => {
      const station = nearestStation(plot).m;
      const s10 = setup(plot, 10);
      expect(s10.sc.every((s) => s.status === "pass"), JSON.stringify(s10.sc)).toBe(true);
      expect(s10.site.edges.filter((e) => e.road)).toEqual([expect.objectContaining({ w: 10, src: "user" })]);
      const c10 = generateConcepts(s10.site, s10.inp, highRiseAllowed(s10.site));
      expect(c10).toHaveLength(3);
      const built10 = c10.filter((c) => c.floors.length);
      expect(built10.length, `${id} empty: ${c10.filter((c) => !c.floors.length).map((c) => c.kind)}`).toBeGreaterThanOrEqual(2);
      for (const c of c10) {
        if (!c.floors.length) {
          expect(c.kind).toBe("courtyard");
          continue;
        }
        const rows = checklist(c, s10.site, s10.inp, station, DECL);
        expect(verdict(rows, c, s10.sc), `${id} ${c.kind}/${c.regime} ${JSON.stringify(rows.filter((r) => r.status === "fail"))}`).toBe("pass");
      }

      // Same plot, same edges, road narrowed to 4 m via EdgeInfo.
      const site4: Site = { ring: s10.site.ring, edges: s10.site.edges.map((e) => (e.road ? { ...e, w: 4 } : e)) };
      const inp4 = inputs(site4);
      expect(inp4.maxRoadW).toBe(4);
      expect(highRiseAllowed(site4)).toBe(false);
      const sc4 = inZoneChecks(site4);
      expect(sc4.every((s) => s.status === "pass")).toBe(true);
      const c4 = generateConcepts(site4, inp4, false);
      expect(c4.filter((c) => c.floors.length).length).toBeGreaterThanOrEqual(2);
      for (const c of c4) {
        if (!c.floors.length) continue;
        expect(c.regime).toBe("low");
        const rows = checklist(c, site4, inp4, station, DECL);
        expect(verdict(rows, c, sc4), `${id} ${c.kind} @4 m ${JSON.stringify(rows.filter((r) => r.status === "fail"))}`).toBe("pass");
      }

      for (const c of built10) {
        const s = statusOf(checklist(c, site4, inp4, station, DECL));
        expect(s.road_setback === "fail" || s.height_plane === "fail", `${id} ${c.kind}/${c.regime} rechecked at 4 m`).toBe(true);
        expect(verdict(checklist(c, site4, inp4, station, DECL), c, sc4)).toBe("fail");
      }
    });
  }
});
