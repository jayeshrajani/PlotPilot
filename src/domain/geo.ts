import proj4 from "proj4";
import pc from "polygon-clipping";

export type Pt = [number, number];
export type Ring = Pt[];
export type Poly = Ring[];
export type MultiPoly = Poly[];

const UTM47 = "+proj=utm +zone=47 +datum=WGS84 +units=m +no_defs";
// Fixed local origin (site centre) keeps metre coordinates small for robust clipping.
const ORIGIN = proj4("EPSG:4326", UTM47, [100.5553, 13.7364]) as Pt;

export function toLocal([lon, lat]: Pt): Pt {
  const [x, y] = proj4("EPSG:4326", UTM47, [lon, lat]);
  return [x - ORIGIN[0], y - ORIGIN[1]];
}

export function toLonLat([x, y]: Pt): Pt {
  return proj4(UTM47, "EPSG:4326", [x + ORIGIN[0], y + ORIGIN[1]]) as Pt;
}

export function ringArea(r: Ring): number {
  let s = 0;
  for (let i = 0, n = r.length; i < n; i++) {
    const [x1, y1] = r[i];
    const [x2, y2] = r[(i + 1) % n];
    s += x1 * y2 - x2 * y1;
  }
  return s / 2;
}

export function mpArea(mp: MultiPoly): number {
  let a = 0;
  for (const poly of mp) {
    poly.forEach((ring, i) => {
      a += i === 0 ? Math.abs(ringArea(ring)) : -Math.abs(ringArea(ring));
    });
  }
  return a;
}

export function perimeter(r: Ring): number {
  let p = 0;
  for (let i = 0; i < r.length; i++) p += dist(r[i], r[(i + 1) % r.length]);
  return p;
}

export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

export function distPointSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)) : 0;
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/** Polygon covering every point within r of segment ab (arcs circumscribed, so insets are never short). */
export function capsule(a: Pt, b: Pt, r: number, seg = 10): Ring {
  const th = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const step = Math.PI / seg;
  const R = r / Math.cos(step / 2);
  const out: Ring = [];
  const arc = (c: Pt, t0: number) => {
    out.push([c[0] + r * Math.cos(t0), c[1] + r * Math.sin(t0)]);
    for (let i = 0; i < seg; i++) {
      const t = t0 + (i + 0.5) * step;
      out.push([c[0] + R * Math.cos(t), c[1] + R * Math.sin(t)]);
    }
    out.push([c[0] + r * Math.cos(t0 + Math.PI), c[1] + r * Math.sin(t0 + Math.PI)]);
  };
  arc(b, th - Math.PI / 2);
  arc(a, th + Math.PI / 2);
  return out;
}

// polygon-clipping throws "Unable to find segment" on float noise like -3.7e-16; snap its inputs to a micrometre grid.
const snapRing = (r: Ring): Ring => r.map(([x, y]) => [Math.round(x * 1e6) / 1e6, Math.round(y * 1e6) / 1e6]);
const snap = (mp: MultiPoly): MultiPoly => mp.map((poly) => poly.map(snapRing));

export function edgesOf(ring: Ring): [Pt, Pt][] {
  return ring.map((p, i) => [p, ring[(i + 1) % ring.length]] as [Pt, Pt]);
}

/** Remove from `mp` everything within d[i] of edge i of `ring`. */
export function insetByEdges(mp: MultiPoly, ring: Ring, d: number[]): MultiPoly {
  if (!mp.length) return [];
  const caps: Poly[] = [];
  edgesOf(ring).forEach(([a, b], i) => {
    if (d[i] > 1e-6) caps.push([snapRing(capsule(a, b, d[i]))]);
  });
  if (!caps.length) return mp;
  return snap(pc.difference(snap(mp), ...caps) as MultiPoly);
}

/** Inset every ring edge of a multipolygon by d (used for courtyards). */
export function insetUniform(mp: MultiPoly, d: number): MultiPoly {
  const caps: Poly[] = [];
  for (const poly of mp) for (const ring of poly) for (const [a, b] of edgesOf(ring)) caps.push([snapRing(capsule(a, b, d))]);
  return caps.length ? snap(pc.difference(snap(mp), ...caps) as MultiPoly) : mp;
}

export const intersect = (a: MultiPoly, b: MultiPoly): MultiPoly =>
  a.length && b.length ? snap(pc.intersection(snap(a), snap(b)) as MultiPoly) : [];
export const union = (...m: MultiPoly[]): MultiPoly => {
  const nonEmpty = m.filter((x) => x.length).map(snap);
  if (!nonEmpty.length) return [];
  return snap(pc.union(nonEmpty[0], ...nonEmpty.slice(1)) as MultiPoly);
};
export const difference = (a: MultiPoly, b: MultiPoly): MultiPoly =>
  !a.length ? [] : !b.length ? a : snap(pc.difference(snap(a), snap(b)) as MultiPoly);

export function centroid(mp: MultiPoly): Pt {
  let cx = 0;
  let cy = 0;
  let A = 0;
  for (const poly of mp) {
    const r = poly[0];
    for (let i = 0; i < r.length; i++) {
      const [x1, y1] = r[i];
      const [x2, y2] = r[(i + 1) % r.length];
      const f = x1 * y2 - x2 * y1;
      cx += (x1 + x2) * f;
      cy += (y1 + y2) * f;
      A += f;
    }
  }
  return A ? [cx / (3 * A), cy / (3 * A)] : mp[0]?.[0]?.[0] ?? [0, 0];
}

export function scaleAbout(mp: MultiPoly, c: Pt, s: number): MultiPoly {
  return mp.map((poly) => poly.map((ring) => ring.map(([x, y]) => [c[0] + (x - c[0]) * s, c[1] + (y - c[1]) * s] as Pt)));
}

/** Shrink `mp` (about its centroid, staying inside itself) until its area <= target. */
export function shrinkTo(mp: MultiPoly, target: number): MultiPoly {
  const a0 = mpArea(mp);
  if (a0 <= target) return mp;
  if (target <= 0) return [];
  const c = centroid(mp);
  let lo = 0;
  let hi = 1;
  let best: MultiPoly = [];
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const cand = intersect(scaleAbout(mp, c, mid), mp);
    if (mpArea(cand) <= target) {
      lo = mid;
      best = cand;
    } else hi = mid;
  }
  return best;
}

/** Minimum distance between a multipolygon's boundary and a segment. */
export function minDistToSeg(mp: MultiPoly, a: Pt, b: Pt): number {
  let m = Infinity;
  for (const poly of mp)
    for (const ring of poly) {
      for (const p of ring) m = Math.min(m, distPointSeg(p, a, b));
      for (const [p, q] of edgesOf(ring)) m = Math.min(m, distPointSeg(a, p, q), distPointSeg(b, p, q));
    }
  return m;
}

export function segmentsIntersect(p1: Pt, p2: Pt, p3: Pt, p4: Pt): boolean {
  const d = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = d(p3, p4, p1);
  const d2 = d(p3, p4, p2);
  const d3 = d(p1, p2, p3);
  const d4 = d(p1, p2, p4);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** True when the closed ring crosses itself or has repeated corners. */
export function isSelfIntersecting(r: Ring): boolean {
  const n = r.length;
  for (let i = 0; i < n; i++) {
    if (dist(r[i], r[(i + 1) % n]) < 0.05) return true;
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue;
      if (segmentsIntersect(r[i], r[(i + 1) % n], r[j], r[(j + 1) % n])) return true;
    }
  }
  return false;
}

export function pointInRing(p: Pt, r: Ring): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i];
    const [xj, yj] = r[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
