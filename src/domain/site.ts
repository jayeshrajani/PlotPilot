import type { EdgeInfo, Site } from "./envelope";
import { dist, distPointSeg, edgesOf, pointInRing, ringArea, segmentsIntersect, toLocal, type Pt, type Ring } from "./geo";

export interface RoadSeg {
  a: Pt;
  b: Pt;
  w: number;
  name: string;
}

export interface EdgeOverride {
  road?: boolean;
  w?: number;
}

/** Approximate station platform centres (BTS Sukhumvit line, MRT Blue line). */
export const STATIONS: { name: string; lonlat: Pt }[] = [
  { name: "BTS Nana", lonlat: [100.5549, 13.7405] },
  { name: "BTS Asok", lonlat: [100.5604, 13.7371] },
  { name: "MRT Sukhumvit", lonlat: [100.5612, 13.7384] },
  { name: "BTS Phloen Chit", lonlat: [100.5491, 13.7430] },
];

export function roadSegments(fc: GeoJSON.FeatureCollection): RoadSeg[] {
  const out: RoadSeg[] = [];
  for (const f of fc.features) {
    const g = f.geometry;
    const lines = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];
    const p = f.properties as { w: number; name: string };
    for (const ln of lines)
      for (let i = 0; i + 1 < ln.length; i++)
        out.push({ a: toLocal(ln[i] as Pt), b: toLocal(ln[i + 1] as Pt), w: p.w, name: p.name });
  }
  return out;
}

const angleBetween = (a1: Pt, a2: Pt, b1: Pt, b2: Pt) => {
  const t1 = Math.atan2(a2[1] - a1[1], a2[0] - a1[0]);
  const t2 = Math.atan2(b2[1] - b1[1], b2[0] - b1[0]);
  let d = Math.abs(t1 - t2) % Math.PI;
  if (d > Math.PI / 2) d = Math.PI - d;
  return d;
};

/** Match each plot edge to a parallel city road within ~20 m of the road edge. */
export function detectRoads(ring: Ring, roads: RoadSeg[]): EdgeInfo[] {
  const edges = edgesOf(ring);
  const info: EdgeInfo[] = edges.map(([a, b]) => {
    const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    let best: RoadSeg | null = null;
    for (const r of roads) {
      const d = distPointSeg(mid, r.a, r.b);
      if (d <= r.w / 2 + 20 && angleBetween(a, b, r.a, r.b) < (35 * Math.PI) / 180 && (!best || r.w > best.w)) best = r;
    }
    return best ? { road: true, w: best.w, name: best.name, src: "auto" } : { road: false, w: 0, name: "", src: "auto" };
  });
  if (!info.some((e) => e.road)) {
    // No match: treat the edge nearest any road as frontage so the tool still works.
    let bi = 0;
    let bd = Infinity;
    let br: RoadSeg | null = null;
    edges.forEach(([a, b], i) => {
      const mid: Pt = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      for (const r of roads) {
        const d = distPointSeg(mid, r.a, r.b);
        if (d < bd) {
          bd = d;
          bi = i;
          br = r;
        }
      }
    });
    const r = br as RoadSeg | null;
    info[bi] = r && bd < 80 ? { road: true, w: r.w, name: r.name, src: "assumed" } : { road: true, w: 6, name: "Unmapped soi", src: "assumed" };
  }
  return info;
}

export function buildSite(lonlat: Pt[], roads: RoadSeg[], overrides: Record<number, EdgeOverride>): Site {
  let ring = lonlat.map(toLocal);
  const reversed = ringArea(ring) < 0;
  if (reversed) ring = ring.slice().reverse();
  const detected = detectRoads(ring, roads);
  const n = ring.length;
  const edges = detected.map((e, i) => {
    // Overrides are keyed by the user's edge order; map back if we reversed the ring.
    const key = reversed ? (n - 2 - i + n) % n : i;
    const o = overrides[key];
    if (!o) return e;
    const road = o.road ?? e.road;
    return { road, w: o.w ?? (e.w || 8), name: e.name || "User road", src: "user" as const };
  });
  return { ring, edges };
}

/** Map a site edge index to the user's (map) edge index. */
export function userEdgeIndex(i: number, lonlat: Pt[]): number {
  const n = lonlat.length;
  return ringArea(lonlat.map(toLocal)) < 0 ? (n - 2 - i + n) % n : i;
}

export function nearestStation(lonlat: Pt[]): { name: string; m: number } {
  const c = lonlat.reduce<Pt>((s, p) => [s[0] + p[0] / lonlat.length, s[1] + p[1] / lonlat.length], [0, 0]);
  const lc = toLocal(c);
  let best = { name: "", m: Infinity };
  for (const s of STATIONS) {
    const d = dist(lc, toLocal(s.lonlat));
    if (d < best.m) best = { name: s.name, m: d };
  }
  return best;
}

export function inZone(lonlat: Pt[], zone: GeoJSON.FeatureCollection): boolean {
  const c = lonlat.reduce<Pt>((s, p) => [s[0] + p[0] / lonlat.length, s[1] + p[1] / lonlat.length], [0, 0]);
  return pointInZone(c, zone);
}

export function allInZone(lonlat: Pt[], zone: GeoJSON.FeatureCollection): boolean {
  if (!lonlat.every((p) => pointInZone(p, zone))) return false;
  // Corners inside is not enough: an edge may still cut across a notch in the zone.
  const boundary: [Pt, Pt][] = [];
  for (const f of zone.features) {
    const g = f.geometry;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    for (const poly of polys) for (const ring of poly) for (let i = 0; i + 1 < ring.length; i++) boundary.push([ring[i] as Pt, ring[i + 1] as Pt]);
  }
  return lonlat.every((p, i) => {
    const q = lonlat[(i + 1) % lonlat.length];
    return !boundary.some(([a, b]) => segmentsIntersect(p, q, a, b));
  });
}

function pointInZone(c: Pt, zone: GeoJSON.FeatureCollection): boolean {
  return zone.features.some((f) => {
    const g = f.geometry;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
    return polys.some((p) => pointInRing(c, p[0] as Ring) && !p.slice(1).some((h) => pointInRing(c, h as Ring)));
  });
}
