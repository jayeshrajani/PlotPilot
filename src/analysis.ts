import { useEffect, useMemo, useState } from "react";
import { checklist, verdict, type CheckRow } from "./domain/checklist";
import { generateConcepts, type Concept } from "./domain/concepts";
import { computeEnvelope, type Envelope, type Site } from "./domain/envelope";
import { dist, edgesOf, mpArea, perimeter } from "./domain/geo";
import type { RuleInputs } from "./domain/rules";
import { buildSite, inZone, nearestStation, roadSegments, type RoadSeg } from "./domain/site";
import { useStore } from "./store";

export interface SiteData {
  buildings: GeoJSON.FeatureCollection;
  roads: GeoJSON.FeatureCollection;
  zone: GeoJSON.FeatureCollection;
  zonesNearby: GeoJSON.FeatureCollection;
  roadSegs: RoadSeg[];
  provenance: { fetched: string; counts: Record<string, number>; height_source: Record<string, number>; width_source: Record<string, number> };
}

export function useSiteData() {
  const [data, setData] = useState<SiteData | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const get = (f: string) => fetch(`${import.meta.env.BASE_URL}data/${f}`).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`${f}: ${r.status}`))));
    Promise.all([get("buildings.geojson"), get("roads.geojson"), get("zone.geojson"), get("zones-nearby.geojson"), get("provenance.json")])
      .then(([buildings, roads, zone, zonesNearby, provenance]) => {
        buildings.features.forEach((f: GeoJSON.Feature, i: number) => (f.properties!.i = i));
        setData({ buildings, roads, zone, zonesNearby, roadSegs: roadSegments(roads), provenance });
      })
      .catch((e) => setError(String(e)));
  }, []);
  return { data, error };
}

export interface ConceptResult {
  concept: Concept;
  rows: CheckRow[];
  verdict: "pass" | "fail";
}

export interface Analysis {
  site: Site;
  L: number;
  perimeter: number;
  inp: RuleInputs;
  inZone: boolean;
  station: { name: string; m: number };
  highRiseAllowed: boolean;
  envelopes: { low: Envelope; high: Envelope };
  concepts: ConceptResult[];
  ms: number;
}

export function useAnalysis(data: SiteData | null): Analysis | null {
  const plot = useStore((s) => s.plot);
  const overrides = useStore((s) => s.overrides);
  const type = useStore((s) => s.type);
  const bonus = useStore((s) => s.bonus);
  const enabled = useStore((s) => s.enabled);
  const decl = useStore((s) => s.decl);

  return useMemo(() => {
    if (!data) return null;
    const t0 = performance.now();
    const site = buildSite(plot, data.roadSegs, overrides);
    const L = mpArea([[site.ring]]);
    const roads = edgesOf(site.ring).filter((_, i) => site.edges[i].road);
    const maxRoadW = Math.max(0, ...site.edges.filter((e) => e.road).map((e) => e.w));
    const frontage = roads.reduce((s, [a, b]) => s + dist(a, b), 0);
    const inp: RuleInputs = { L, type, bonus, enabled, maxRoadW };
    const highRiseAllowed = !enabled.hr_access || (frontage >= 12 && maxRoadW >= 10);
    const envelopes = { low: computeEnvelope(site, "low", enabled), high: computeEnvelope(site, "high", enabled) };
    const station = nearestStation(plot);
    const concepts = generateConcepts(site, inp, highRiseAllowed).map((concept) => {
      const rows = checklist(concept, site, inp, station.m, decl);
      return { concept, rows, verdict: verdict(rows, concept) } as ConceptResult;
    });
    return {
      site,
      L,
      perimeter: perimeter(site.ring),
      inp,
      inZone: inZone(plot, data.zone),
      station,
      highRiseAllowed,
      envelopes,
      concepts,
      ms: performance.now() - t0,
    };
  }, [data, plot, overrides, type, bonus, enabled, decl]);
}
