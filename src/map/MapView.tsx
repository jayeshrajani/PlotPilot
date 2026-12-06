import * as maplibregl from "maplibre-gl";
import type { ExpressionSpecification, GeoJSONSource, Map as MLMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useEffect, useRef, useState } from "react";
import type { Analysis, SiteData } from "../analysis";
import { pointInRing, segmentsIntersect, toLonLat, type MultiPoly, type Pt } from "../domain/geo";
import { userEdgeIndex } from "../domain/site";
import { useStore } from "../store";

// v6 derives the worker URL from import.meta.url, which breaks once Vite bundles the module.
maplibregl.setWorkerUrl(workerUrl);

const STYLE = "https://tiles.openfreemap.org/styles/positron";
const flag = (k: string): ExpressionSpecification => ["boolean", ["get", k], false];
const empty: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

const mpToGeo = (mp: MultiPoly): GeoJSON.MultiPolygon => ({
  type: "MultiPolygon",
  coordinates: mp.map((poly) => poly.map((ring) => [...ring.map(toLonLat), toLonLat(ring[0])])),
});

const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: "FeatureCollection", features });

function setData(map: MLMap, id: string, data: GeoJSON.FeatureCollection) {
  (map.getSource(id) as GeoJSONSource | undefined)?.setData(data);
}

export type CameraPreset = "top" | "oblique" | "street";

export function flyCamera(map: MLMap, plot: Pt[], preset: CameraPreset) {
  const b = new maplibregl.LngLatBounds();
  plot.forEach((p) => b.extend(p as [number, number]));
  const center = b.getCenter();
  if (preset === "top") map.easeTo({ center, zoom: 18, pitch: 0, bearing: 0, duration: 800 });
  if (preset === "oblique") map.easeTo({ center, zoom: 17.4, pitch: 58, bearing: 75, duration: 800 });
  if (preset === "street") map.easeTo({ center, zoom: 18.3, pitch: 80, bearing: 20, duration: 800 });
}

export function MapView({ data, analysis, onMap }: { data: SiteData; analysis: Analysis | null; onMap: (m: MLMap) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const [ready, setReady] = useState(false);
  const plot = useStore((s) => s.plot);
  const mode = useStore((s) => s.mode);
  const draft = useStore((s) => s.draft);
  const selectedEdge = useStore((s) => s.selectedEdge);
  const selected = useStore((s) => s.selected);
  const show = useStore((s) => s.show);
  const hoverRule = useStore((s) => s.hoverRule);

  useEffect(() => {
    const p0 = useStore.getState().plot;
    const map = new maplibregl.Map({
      container: el.current!,
      style: STYLE,
      center: [p0.reduce((s, p) => s + p[0], 0) / p0.length, p0.reduce((s, p) => s + p[1], 0) / p0.length],
      zoom: 17.4,
      pitch: 58,
      bearing: 75,
      maxPitch: 85,
      doubleClickZoom: false,
      canvasContextAttributes: { preserveDrawingBuffer: true, antialias: true },
      attributionControl: { compact: true, customAttribution: "Buildings, roads, zoning: สำนักผังเมือง กรุงเทพมหานคร (BMA City Planning Dept.)" },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    map.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-right");
    mapRef.current = map;
    if (import.meta.env.DEV) (window as unknown as { __map: MLMap }).__map = map;
    onMap(map);

    map.on("load", () => {
      for (const l of map.getStyle().layers ?? []) if (l.id.includes("building")) map.setLayoutProperty(l.id, "visibility", "none");

      map.addSource("zones", { type: "geojson", data: data.zonesNearby });
      map.addSource("zone", { type: "geojson", data: data.zone });
      map.addSource("roads", { type: "geojson", data: data.roads });
      map.addSource("bldg", { type: "geojson", data: data.buildings });
      for (const id of ["plot", "edges", "verts", "mids", "env", "concept", "ruleshape", "draft"]) map.addSource(id, { type: "geojson", data: empty });

      map.addLayer({ id: "zones-line", type: "line", source: "zones", paint: { "line-color": "#94a3b8", "line-width": 1, "line-dasharray": [2, 2] } });
      map.addLayer({ id: "zone-fill", type: "fill", source: "zone", paint: { "fill-color": "#f59e0b", "fill-opacity": 0.07 } });
      map.addLayer({ id: "zone-line", type: "line", source: "zone", paint: { "line-color": "#d97706", "line-width": 2 } });
      map.addLayer({ id: "roads-line", type: "line", source: "roads", paint: { "line-color": "#64748b", "line-opacity": 0.35, "line-width": ["interpolate", ["exponential", 2], ["zoom"], 14, 1, 19, ["*", ["to-number", ["get", "w"], 8], 3]] } });
      map.addLayer({ id: "ruleshape", type: "fill", source: "ruleshape", paint: { "fill-color": ["match", ["get", "rule"], "road_setback", "#ef4444", "side_setback", "#8b5cf6", "fire_lane", "#f97316", "#0ea5e9"], "fill-opacity": ["case", flag("hl"), 0.65, 0.22] } });
      map.addLayer({ id: "plot-fill", type: "fill", source: "plot", paint: { "fill-color": "#0f766e", "fill-opacity": 0.08 } });
      map.addLayer({
        id: "bldg",
        type: "fill-extrusion",
        source: "bldg",
        paint: {
          "fill-extrusion-color": ["match", ["get", "src"], "default", "#e2e8f0", "#cbd5e1"],
          "fill-extrusion-height": ["get", "h"],
          // Opaque so it shares the depth buffer with the concept; translucent layers composite on top.
          "fill-extrusion-opacity": 1,
        },
      });
      // Concept before envelope: the envelope's faces write depth and would hide the massing inside it.
      map.addLayer({
        id: "concept",
        type: "fill-extrusion",
        source: "concept",
        paint: {
          "fill-extrusion-color": ["match", ["get", "part"], "podium", "#0f766e", "tower", "#14b8a6", "slab", "#0d9488", "ring", "#0f766e", "#0f766e"],
          "fill-extrusion-base": ["get", "z0"],
          "fill-extrusion-height": ["get", "z1"],
          "fill-extrusion-opacity": 1,
        },
      });
      map.addLayer({
        id: "env",
        type: "fill-extrusion",
        source: "env",
        paint: {
          "fill-extrusion-color": ["case", flag("hl"), "#0ea5e9", flag("plane"), "#5eead4", "#2dd4bf"],
          "fill-extrusion-base": ["get", "z0"],
          "fill-extrusion-height": ["get", "z1"],
          "fill-extrusion-opacity": 0.18,
        },
      });
      map.addLayer({
        id: "edges",
        type: "line",
        source: "edges",
        paint: {
          "line-color": ["case", flag("sel"), "#f59e0b", flag("road"), "#dc2626", "#0f766e"],
          "line-width": ["case", flag("sel"), 6, flag("road"), 5, 3],
        },
      });
      map.addLayer({ id: "edges-hit", type: "line", source: "edges", paint: { "line-color": "#000", "line-opacity": 0, "line-width": 16 } });
      map.addLayer({
        id: "edge-labels",
        type: "symbol",
        source: "edges",
        filter: flag("road"),
        layout: { "symbol-placement": "line-center", "text-field": ["get", "label"], "text-font": ["Noto Sans Bold"], "text-size": 12, "text-offset": [0, -1] },
        paint: { "text-color": "#991b1b", "text-halo-color": "#fff", "text-halo-width": 2 },
      });
      map.addLayer({ id: "mids", type: "circle", source: "mids", paint: { "circle-radius": 4, "circle-color": "#fff", "circle-stroke-color": "#0f766e", "circle-stroke-width": 1.5, "circle-opacity": 0.9 } });
      map.addLayer({ id: "verts", type: "circle", source: "verts", paint: { "circle-radius": 6.5, "circle-color": "#0f766e", "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
      map.addLayer({ id: "draft-line", type: "line", source: "draft", paint: { "line-color": "#f59e0b", "line-width": 2.5, "line-dasharray": [2, 1] } });
      map.addLayer({ id: "draft-pts", type: "circle", source: "draft", filter: ["==", ["geometry-type"], "Point"], paint: { "circle-radius": 5, "circle-color": "#f59e0b", "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
      map.addLayer({
        id: "road-labels",
        type: "symbol",
        source: "roads",
        minzoom: 15.5,
        layout: { "symbol-placement": "line", "text-field": ["concat", "W ", ["to-string", ["get", "w"]], " m"], "text-font": ["Noto Sans Regular"], "text-size": 11 },
        paint: { "text-color": "#475569", "text-halo-color": "#fff", "text-halo-width": 1.5 },
      });
      setReady(true);
    });

    // Vertex dragging
    let drag: number | null = null;
    let raf = 0;
    map.on("mousedown", "verts", (e) => {
      if (useStore.getState().mode !== "edit") return;
      e.preventDefault();
      drag = e.features?.[0]?.properties?.i ?? null;
      map.getCanvas().style.cursor = "grabbing";
    });
    map.on("mousemove", (e) => {
      if (drag === null) return;
      const ll: Pt = [e.lngLat.lng, e.lngLat.lat];
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (drag === null) return;
        const p = useStore.getState().plot.slice();
        p[drag] = ll;
        useStore.getState().setPlot(p, { keepOverrides: true });
      });
    });
    map.on("mouseup", () => {
      drag = null;
      map.getCanvas().style.cursor = "";
    });
    for (const l of ["verts", "mids", "edges-hit"]) {
      map.on("mouseenter", l, () => drag === null && (map.getCanvas().style.cursor = l === "verts" ? "grab" : "pointer"));
      map.on("mouseleave", l, () => drag === null && (map.getCanvas().style.cursor = ""));
    }
    const removeVertex = (i: number) => {
      const p = useStore.getState().plot.slice();
      p.splice(i, 1);
      useStore.getState().setPlot(p);
    };
    map.on("contextmenu", "verts", (e) => {
      e.preventDefault();
      const i = e.features?.[0]?.properties?.i;
      if (typeof i === "number") removeVertex(i);
    });

    map.on("click", (e) => {
      const st = useStore.getState();
      if (st.mode === "draw") {
        const d = st.draft;
        const p: Pt = [e.lngLat.lng, e.lngLat.lat];
        if (d.length >= 3) {
          const first = map.project(d[0] as [number, number]);
          if (Math.hypot(first.x - e.point.x, first.y - e.point.y) < 12) {
            if (st.setPlot(d)) st.setMode("edit");
            return;
          }
        }
        st.setDraft([...d, p]);
        return;
      }
      const v = map.queryRenderedFeatures(e.point, { layers: ["verts"] })[0];
      if (v) {
        if (e.originalEvent.altKey || e.originalEvent.shiftKey) removeVertex(v.properties.i);
        return;
      }
      const m = map.queryRenderedFeatures(e.point, { layers: ["mids"] })[0];
      if (m) {
        const p = st.plot.slice();
        p.splice(m.properties.i + 1, 0, [e.lngLat.lng, e.lngLat.lat]);
        st.setPlot(p);
        return;
      }
      const ed = map.queryRenderedFeatures(e.point, { layers: ["edges-hit"] })[0];
      st.setSelectedEdge(ed ? ed.properties.i : null);
    });
    map.on("dblclick", () => {
      const st = useStore.getState();
      if (st.mode === "draw" && st.draft.length >= 3 && st.setPlot(st.draft)) st.setMode("edit");
    });

    return () => {
      setReady(false);
      map.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Plot, edges, handles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const ring = [...plot, plot[0]];
    setData(map, "plot", fc([{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } }]));
    const edgeFeats: GeoJSON.Feature[] = plot.map((p, u) => {
      const q = plot[(u + 1) % plot.length];
      const si = analysis ? userEdgeIndex(u, plot) : -1;
      const e = analysis?.site.edges[si];
      return {
        type: "Feature",
        properties: { i: u, road: !!e?.road, sel: selectedEdge === u, label: e?.road ? `Road W ${e.w} m${e.src === "assumed" ? " (assumed)" : ""}` : "" },
        geometry: { type: "LineString", coordinates: [p, q] },
      };
    });
    setData(map, "edges", fc(mode === "edit" ? edgeFeats : []));
    setData(map, "verts", fc(mode === "edit" ? plot.map((p, i) => ({ type: "Feature", properties: { i }, geometry: { type: "Point", coordinates: p } })) : []));
    setData(
      map,
      "mids",
      fc(
        mode === "edit"
          ? plot.map((p, i) => {
              const q = plot[(i + 1) % plot.length];
              return { type: "Feature", properties: { i }, geometry: { type: "Point", coordinates: [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] } };
            })
          : [],
      ),
    );
  }, [plot, analysis, mode, selectedEdge, ready]);

  // Hide existing buildings that sit on the plot
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !analysis || !ready) return;
    const [minX, minY, maxX, maxY] = plot.reduce((b, p) => [Math.min(b[0], p[0]), Math.min(b[1], p[1]), Math.max(b[2], p[0]), Math.max(b[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]);
    const hide: number[] = [];
    for (const f of data.buildings.features) {
      const g = f.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon;
      const first = (g.type === "Polygon" ? g.coordinates[0] : g.coordinates[0][0]) as Pt[];
      let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
      for (const [x, y] of first) {
        bx0 = Math.min(bx0, x); by0 = Math.min(by0, y); bx1 = Math.max(bx1, x); by1 = Math.max(by1, y);
      }
      if (bx1 < minX || bx0 > maxX || by1 < minY || by0 > maxY) continue;
      const overlaps =
        first.some((p) => pointInRing(p, plot)) ||
        plot.some((p) => pointInRing(p, first)) ||
        first.some((a, i) => plot.some((p, j) => segmentsIntersect(a, first[(i + 1) % first.length], p, plot[(j + 1) % plot.length])));
      if (overlaps) hide.push(f.properties!.i);
    }
    map.setFilter("bldg", hide.length ? ["!", ["in", ["get", "i"], ["literal", hide]]] : null);
  }, [plot, analysis, data, ready]);

  // Envelope, concept, rule shapes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !analysis || !ready) return;
    const cr = analysis.concepts.find((c) => c.concept.kind === selected) ?? analysis.concepts[0];
    const env = analysis.envelopes[cr.concept.regime];
    setData(
      map,
      "env",
      fc(show.envelope ? env.slices.map((s) => ({ type: "Feature", properties: { z0: s.z0, z1: s.z1, plane: s.planeCut, hl: hoverRule === "height_plane" && s.planeCut }, geometry: mpToGeo(s.mp) })) : []),
    );
    setData(
      map,
      "concept",
      fc(show.concept ? cr.concept.floors.map((f) => ({ type: "Feature", properties: { z0: f.z0 + 0.15, z1: f.z1 - 0.15, part: f.part }, geometry: mpToGeo(f.mp) })) : []),
    );
    setData(
      map,
      "ruleshape",
      fc(
        Object.entries(env.ruleShapes)
          .filter(([, mp]) => mp && mp.length)
          .map(([rule, mp]) => ({ type: "Feature", properties: { rule, hl: hoverRule === rule }, geometry: mpToGeo(mp!) })),
      ),
    );
  }, [analysis, selected, show, hoverRule, ready]);

  // Draft
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.getCanvas().style.cursor = mode === "draw" ? "crosshair" : "";
    if (ready)
      setData(
        map,
        "draft",
        fc([
          ...(draft.length > 1 ? [{ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: draft } }] : []),
          ...draft.map((p) => ({ type: "Feature" as const, properties: {}, geometry: { type: "Point" as const, coordinates: p } })),
        ]),
      );
  }, [draft, mode, ready]);

  // Inline style: maplibre-gl.css (unlayered) would override a Tailwind `absolute` class.
  return <div ref={el} style={{ position: "absolute", inset: 0 }} />;
}
