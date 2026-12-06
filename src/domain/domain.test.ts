import { describe, expect, it } from "vitest";
import { checklist, verdict, type CheckRow } from "./checklist";
import { generateConcepts, type Concept } from "./concepts";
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
import { ALL_ON, gfaCap, roadSetback, sideSetback, type RuleId, type RuleInputs } from "./rules";
import { buildSite, userEdgeIndex, type RoadSeg } from "./site";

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
