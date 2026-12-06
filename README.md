# PlotPilot

PlotPilot is a browser-based massing feasibility tool for one Bangkok zoning area: **Y.10-6 (ย.๑๐-๖, high-density residential)**, the Sukhumvit Soi 2–12 area between BTS Nana and BTS Asok. Draw or edit any plot shape on a 3D map with the real surrounding buildings and roads, pick the facing road and building type, and the tool computes the space the building may legally fill, fits three concept designs into it, and checks each concept against 11 rules from the Bangkok Comprehensive Plan 2013 (MR56), the Building Control ordinance BB44 and Ministerial Regulations 33 and 55. Everything recalculates live in the browser from static data files; there are no live API calls at runtime.

## Quick start

Requires Node 20+ and npm. Python 3 is needed only to refetch the data.

```sh
npm install            # behind a TLS-intercepting proxy: NODE_OPTIONS=--use-system-ca npm install
npm run dev            # http://localhost:5173
npm test               # Vitest (picks up src/**/*.test.ts)
npm run typecheck      # tsc -b
npm run build          # tsc -b && vite build -> dist/
npm run data           # python3 scripts/fetch_bma.py: refetch BMA data into public/data/
```

## Features

- **Plot input:** three presets (rectangle on Soi 4, L-shape on Sukhumvit Rd, irregular pentagon on Soi 8), click-to-draw (close on the first point or double-click), drag corners, click a midpoint to add a corner, right-click / Alt-click / Shift-click to delete one. Plots must have 3–300 corners, 100–60,000 m², and no crossing edges; invalid edits are rejected with a message.
- **Site readout:** area in m² and rai-ngan-wah, perimeter, nearest station, zone check (banner when the plot centre is outside Y.10-6; results are then hypothetical).
- **Facing roads:** each plot edge is matched automatically to a parallel city road and its width. Click any edge to mark it as road / not road or override the width (1–100 m).
- **Allowed space:** translucent 3D stack of the legal envelope, with the height-plane slices tinted, setback and fire-lane strips drawn on the ground, and each rule toggleable on/off. Hovering a rule highlights its strip or the height-plane slices.
- **Concepts:** podium + tower, slab along the frontage, courtyard block. Each reports floors, height, GFA, FAR, footprint, open space, sellable area (stated efficiency) and which limit stopped it.
- **Checklist:** per concept, one row per rule with pass / fail / n.a. / user-declared / off, the actual value, the limit, the margin, the formula and the clause. Disabled rules show whether they would have failed.
- **Client features:** side-by-side concept comparison, camera presets (top, oblique, street), PNG export of the map view, "Assumptions & data sources" drawer, shareable URL (plot, type, bonus, disabled rules, edge overrides, selected concept are kept in the URL hash).

## How the allowed space is computed

1. The plot is projected to UTM 47N metres around a fixed local origin (the site centre) and oriented counter-clockwise.
2. Each edge gets its own inset distance: road edges use the road setback for their road width, other edges the side/rear setback, and in the high-rise case at least 6 m (fire lane).
3. The inset is exact for any non-convex shape: the envelope is the plot minus the union of "capsules" (all points within *d* of each edge segment), computed with `polygon-clipping`. It can split into pieces or vanish ("no buildable area").
4. The height plane *H ≤ 2·(s + W)* is applied by growing each road edge's inset with height: *d(z) = max(setback, z/2 − W)*.
5. The envelope is sliced every 3 m (insets evaluated at the slice top, so slices are conservative); consecutive slices with identical insets are merged.
6. Two envelopes are computed: low-rise (below 23 m) and high-rise (6 m setbacks and fire lane, up to 240 m). Each concept is generated under both regimes and the one with more floor area is kept. Low-rise schemes are capped below 10,000 m² so they stay outside the large-building rules. High-rise is only tried when the plot has ≥ 12 m frontage on a road ≥ 10 m wide.

Floors are stacked until the GFA cap (FAR, high-rise FAR cap, 30,000 m² limit on roads under 18 m), the height plane / setbacks, or the 23 m low-rise limit stops them. GFA is the sum of the exact clipped floor plates; footprint is the union of all plates; open space = land − footprint. The checklist recomputes the height plane and setbacks independently from the final geometry instead of trusting the generator.

## Rules implemented

| # | Rule | Formula | Source |
|---|---|---|---|
| 1 | Floor area ratio | GFA ≤ 8·(1+B)·L, B ≤ 0.20 | MR56 cl. 17, 57 |
| 2 | Open space ratio (of GFA) | O ≥ 4%·GFA → F ≤ L − 0.04·GFA | MR56 cl. 4, 17 |
| 3 | Permeable area | Permeable ≥ 50%·O (user-declared) | MR56 cl. 17 |
| 4 | Open space (Building Control) | O ≥ 30%·L residential / 10%·L other; MR55: of largest floor | BB44 cl. 52; MR33 cl. 6; MR55 cl. 33 |
| 5 | Height plane from road | H ≤ 2·(s + W) at every point | BB44 cl. 49; MR55 cl. 44 |
| 6 | Road setback | W<10: s ≥ 6−W/2 · 10–20: s ≥ W/10 · >20: s ≥ 2 · high-rise: s ≥ 6 | BB44 cl. 50; MR33 cl. 4 |
| 7 | Side & rear setbacks | H ≤ 9: b ≥ 2 · H > 9: b ≥ 3 · high-rise: b ≥ 6 | BB44 cl. 54–55; MR33 cl. 4 |
| 8 | High-rise / large building access | fr ≥ 12, W ≥ 10 (W ≥ 18 if GFA > 30,000) | MR33 cl. 2 |
| 9 | High-rise FAR cap | GFA ≤ 10·L | MR33 cl. 5 |
| 10 | Use size gates | Hotel > 80 rooms, office > 10,000 m², retail > 5,000 m²: W ≥ 12 (16 retail > 10,000) or ≤ 500 m to station | MR56 cl. 17, 36–37 |
| 11 | Fire lane ring | 6 m clear around a high-rise, inside the plot | MR33 cl. 3 |

L = land area, GFA = gross floor area, F = footprint, O = unroofed open area, H = height, W = road width, s = distance from the road boundary, b = distance to a side/rear boundary, fr = road frontage, B = bonus fraction. High-rise = H ≥ 23 m; large building = GFA ≥ 10,000 m². Source of truth: `RULES` in [src/domain/rules.ts](src/domain/rules.ts).

## Architecture

```mermaid
flowchart LR
  subgraph Data["public/data (static, fetched once)"]
    Z["zone.geojson<br/>zones-nearby.geojson"]
    B["buildings.geojson"]
    R["roads.geojson"]
    P["provenance.json"]
  end
  S["store.ts<br/>Zustand + URL hash"]
  subgraph A["analysis.ts (useMemo, main thread)"]
    A1["site.ts<br/>buildSite: detect roads per edge, overrides"]
    A2["envelope.ts<br/>low-rise + high-rise envelopes"]
    A3["concepts.ts<br/>podium, slab, courtyard"]
    A4["checklist.ts<br/>11 rule checks + verdict"]
    A1 --> A2 --> A3 --> A4
  end
  Data --> A
  S --> A
  A --> M["map/MapView.tsx<br/>MapLibre fill-extrusion layers"]
  A --> UI["App.tsx<br/>inputs, rules, concepts, checklist, compare"]
  Data --> M
  M -->|"draw / drag edits"| S
  UI -->|"type, bonus, toggles, overrides"| S
```

- `src/domain/` is pure TypeScript (no React, no map code): geometry, rules, envelope, concepts, checklist.
- `src/analysis.ts` loads the data files and runs the whole pipeline in one `useMemo` on every state change; the header shows the recalculation time.
- `src/map/MapView.tsx` renders context buildings, roads, zone, the plot handles, the envelope slices and the concept floors as MapLibre GeoJSON sources (fill-extrusion for 3D). Buildings whose centroid lies on the plot are hidden.

## Folder structure

```
index.html
package.json
vite.config.ts, tsconfig.json
public/data/            Static site data from BMA (GeoJSON + provenance.json)
scripts/fetch_bma.py    Data download script (npm run data)
src/
  main.tsx              Entry; URL hash read/write wiring
  App.tsx               Layout and panels (inputs, rules, concepts, checklist, compare, drawer)
  store.ts              Zustand state, presets, plot validation, URL hash
  analysis.ts           Data loading + analysis pipeline hook
  index.css             Tailwind entry
  map/MapView.tsx       MapLibre map, layers, drawing and editing
  domain/
    geo.ts              Projection, polygon ops, per-edge inset, helpers
    rules.ts            Rules table, building types, setback and GFA-cap functions
    site.ts             Road segments, road detection per edge, stations, zone test
    envelope.ts         Allowed-space slices and rule shapes
    concepts.ts         Concept generators and floor stacking
    checklist.ts        Per-concept rule checks and verdict
docs/
  decisions.md          Dated technical decisions
  assumptions.md        Assumptions and open questions
```

## Data

| File | Source layer | Notes |
|---|---|---|
| `zone.geojson` | `GI_Platform/BMAGI_Planing/MapServer/1`, `LUP_SUBZON = 'ย.๑๐-๖'` | `LUP_FAR = 8`, `LUP_OSR = 4` |
| `zones-nearby.geojson` | same layer, 900 m box | Context outlines only |
| `buildings.geojson` | `GI_Platform/BMAGI_Basemap/MapServer/3` | 5,239 buildings; height = 4.5 + 3.2·(storeys − 1) from `BL_NSTOREY`; 213 without a valid floor count assumed 2 floors (7.7 m, drawn lighter) |
| `roads.geojson` | `ROAD/ROAD_BMA/FeatureServer/0–2` | 48 segments; width from `ROAD_WIDTH` (39), else `SURFACE_WIDTH` (9) |
| `provenance.json` | generated | Fetch date, centre, radius, counts, height and width sources |

Server: `https://cpudgiapp.bangkok.go.th/arcgis/rest/services`. Fetched 2026-12-06 for a 900 m box around 100.5553 E, 13.7364 N. About 1.7 MB in total, served as plain static files.

Credits: **ข้อมูล: สำนักผังเมือง กรุงเทพมหานคร** (Bangkok Metropolitan Administration, City Planning Department). Base map: OpenFreeMap (positron style), © OpenStreetMap contributors. The BMA data licence is not stated.

## Limitations

- One zone only (Y.10-6). Plots elsewhere get Y.10 rules with a "hypothetical" banner.
- The BMA road layer misses many small sois. If no edge matches a road, the edge nearest any road (within 80 m) is assumed to be frontage, otherwise a 6 m "unmapped soi"; set real frontage by clicking edges.
- Setbacks and the height plane are measured from the plot edge (treated as the road boundary); road widening lines and corner-plot provisions (MR55 cl. 45–46) are not modelled.
- Building heights are estimates from floor counts (survey 2008–2017); recent towers may be missing.
- Concepts are massing studies: no cores, parking, structure or unit layouts. Parking, balconies and roof decks are not separated in GFA.
- Not covered: airport height limits, conservation areas, EIA, parking ratios.
- Recalculation runs on the main thread (no worker); very complex plots near the 300-corner limit may feel slower.
- Export is a PNG of the map view, not a PDF report.
