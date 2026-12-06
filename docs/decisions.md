# Decisions

Each entry: decision, why, alternative rejected. All dated 2026-12-06 unless noted. Where the roadmap planned something else, the entry says so.

## Scope and site

**2026-12-06 — Implement zone Y.10-6 (ย.๑๐-๖), Sukhumvit Soi 2–12, between BTS Nana and Asok.**
Why: Y.10 is the highest-density residential zone (FAR 8, OSR 4%), so every rule (height plane, high-rise thresholds, FAR caps, use gates) actually binds; the area has dense BMA building data, a mix of road widths (Sukhumvit Rd plus narrow sois) and two BTS stations within 500 m.
Rejected: P.5 (commercial) as primary; kept only as a roadmap fallback, never needed.

**2026-12-06 — Out-of-zone plots still compute, with a "hypothetical" banner.**
Why: judges will draw anywhere; a hard block looks broken, silent results would mislead.
Rejected: refusing to analyse plots outside the zone.

## Stack

**2026-12-06 — Vite 8, React 19, TypeScript 7, Tailwind 4, Zustand 5, MapLibre GL 6; versions pinned exactly in package.json.**
Why: fast dev loop, small dependency surface, current majors.
Rejected: shadcn/ui (plain Tailwind components were enough for the panel set; one less generator step).

**2026-12-06 — OpenFreeMap positron as base map.**
Why: free, no API key, light style that keeps the 3D massing readable. Its own building layers are hidden so only BMA buildings show.
Rejected: keyed providers (MapTiler, Mapbox).

## Data

**2026-12-06 — BMA City Planning ArcGIS server (`cpudgiapp.bangkok.go.th`) as the single data source.**
Why: official zone polygons with rule values (`LUP_FAR`, `LUP_OSR`), building outlines with surveyed floor counts, and road widths (`ROAD_WIDTH`, `SURFACE_WIDTH`). OpenStreetMap has no reliable widths or floor counts here.
Rejected: OSM-only (first suggestion from the AI research session).

**2026-12-06 — Static GeoJSON files in `public/data/` instead of PMTiles.**
Why: tippecanoe was not available on the build machine; the site extract is small (about 1.7 MB, 5,239 buildings, 48 road segments) and MapLibre loads it as GeoJSON sources without a tile pipeline. The domain code also needs raw road geometry for edge matching, which GeoJSON gives directly.
Rejected: PMTiles via tippecanoe (tooling not available, no benefit at this size).

**2026-12-06 — Download script in Python (`scripts/fetch_bma.py`, standard library only) instead of the planned TypeScript fetch + build scripts.**
Why: one short script with no dependencies covers paging (1000-record limit), `outSR=4326`, height and width fallbacks and provenance counts.
Rejected: separate `fetch-bma.ts` and `build-site.ts` (two scripts and a runtime for one-off work).

**2026-12-06 — No Overture gap fill.**
Why: time budget; BMA coverage of the site is dense (5,026 of 5,239 buildings have surveyed storeys). Missing heights default to 2 floors and are drawn lighter.
Rejected: Overture via DuckDB (extra tooling and de-duplication work for little visible gain).

**2026-12-06 — Building height = 4.5 m ground floor + 3.2 m per additional storey; values outside 0–900 treated as missing (catches the 999 placeholder).**
Why: matches typical Bangkok floor-to-floor heights; floor count is the field BMA fills most reliably.
Rejected: using `BL_HEIGHT` first (empty for this extract: 0 records).

**2026-12-06 — Road edges can be set by the user.**
Why: the BMA road layer lacks many small sois, so automatic detection alone would give wrong frontage on many real plots. Detection is a default; clicking an edge overrides road/not-road and width.
Rejected: estimating unmapped soi widths from OSM.

## Geometry

**2026-12-06 — `polygon-clipping` for all boolean operations instead of clipper2-ts.**
Why: works directly on float coordinates and supports union/difference/intersection of multipolygons, which is all the envelope needs; no integer scaling layer to maintain.
Rejected: clipper2-ts (offsetting is uniform per polygon, but setbacks differ per edge, so its main advantage did not apply).

**2026-12-06 — Per-edge inset by subtracting "capsules" (points within d of each edge segment).**
Why: gives the exact set of points at least d_i from every edge i for any non-convex shape, including splits into pieces and vanishing plots, with no special cases.
Rejected: offsetting lines and re-intersecting them (fails on reflex corners and short edges).

**2026-12-06 — proj4 to UTM 47N with a fixed local origin at the site centre (100.5553 E, 13.7364 N).**
Why: metre coordinates stay small, which keeps clipping numerically stable, and every module shares one frame.
Rejected: a per-plot origin (rule shapes and road segments would need re-projection on every edit).

**2026-12-06 — Height plane as an inset that grows with height: d(z) = max(setback, z/2 − W) on road edges; envelope sliced every 3 m, identical consecutive slices merged.**
Why: turns a sloped 3D constraint into the same 2D inset operation as setbacks; slices are evaluated at their top height, so they are conservative.
Rejected: a true 3D solid (mesh booleans would need a 3D library and are harder to test).

**2026-12-06 — Solve the setback/height circularity by computing both regimes.**
Why: setbacks depend on whether the building is high-rise, which depends on height and GFA. Low-rise (below 23 m, GFA capped below 10,000 m²) and high-rise (6 m setbacks, fire lane) envelopes are both built; each concept tries both and keeps the larger GFA.
Rejected: iterating to a fixed point (can oscillate at the 23 m / 10,000 m² thresholds).

## Concepts and checks

**2026-12-06 — Three concepts: podium + tower, slab along the widest-road frontage, courtyard ring (12 m deep).**
Why: three distinct typologies that respond differently to plot shape; the courtyard drops out on small plots with a stated reason.
Rejected: cutting the courtyard (roadmap cut list item 2; not needed).

**2026-12-06 — GFA is the sum of exact clipped floor plates; footprint is the union of plates; rounding only for display.**
Why: floor areas stay mathematically consistent (FAR, open space and checks all derive from the same shapes).
Rejected: plate area × floor count (wrong once the height plane trims upper floors).

**2026-12-06 — The checklist re-measures the height plane and setbacks from the final geometry.**
Why: the checks are independent of the generator, so a generator bug shows up as a red row instead of a false pass.
Rejected: reporting the generator's own limits as checks.

## Rendering, state, performance

**2026-12-06 — No Three.js: the allowed space and the concepts are MapLibre `fill-extrusion` stacks (one feature per slice or floor).**
Why: every envelope slice and floor is a prism, which fill-extrusion draws natively with correct depth against the context buildings; no custom layer, camera syncing or MapLibre v6 compatibility risk.
Rejected: a Three.js custom layer (more code, a second renderer, and the roadmap's main integration risk).

**2026-12-06 — Custom drawing and editing in MapView (click to draw, drag corners, midpoints to add, right/Alt/Shift-click to delete).**
Why: a few dozen lines on MapLibre events; full control over validation (self-crossing, 3–300 corners, 100–60,000 m²) and edge selection for road overrides.
Rejected: Terra Draw (another dependency with its own state model and v6 compatibility risk).

**2026-12-06 — Recalculation on the main thread in one `useMemo`; time shown in the header.**
Why: the full pipeline (two envelopes, six concept runs, three checklists) is fast enough for typical plots, and corner dragging is throttled to one update per animation frame. Simpler to debug and no serialisation of results.
Rejected: Web Worker via Comlink (added complexity before there was a measured need).

**2026-12-06 — State in Zustand, mirrored to the URL hash (plot, type, bonus, disabled rules, edge overrides, selected concept) with `replaceState`.**
Why: every view is a shareable link; broken or invalid hashes fall back to the sample plot with a message.
Rejected: pushing history entries on every drag (floods the back button).

**2026-12-06 — PNG export of the map canvas instead of a PDF report.**
Why: time budget (roadmap cut list item 3); `preserveDrawingBuffer` makes the snapshot a one-liner.
Rejected: jsPDF report.

**2026-12-06 — No Recharts; comparison is a strip of concept cards with key numbers.**
Why: three numbers per concept read faster as text than as a chart.
Rejected: stacked floor-area charts.

## UI redesign

**2026-12-06 — Full-bleed map with floating glass panels; Kokonut UI look built by hand in Tailwind.**
Why: the map is the product, so it gets the whole viewport; Kokonut-style details (segmented controls, animated gradient border, shimmer button, hairline KPI grids) are a few utility classes and CSS rules, with no generator or component registry. Map padding (`setPadding`) keeps the plot centred between the panels; MapLibre controls are offset in CSS.
Rejected: installing shadcn/ui + Kokonut components (Radix and class-variance tooling for a dozen small components).

**2026-12-06 — `motion` 15.0.1 (imported from `motion/react`).**
Why: panel enter, layout-animated tab and segment indicators, presence animations for badges, drawer and toasts, and number tweening on KPI changes; honours `prefers-reduced-motion` via `MotionConfig`.
Rejected: CSS-only transitions (no shared-layout indicator, no exit animations, no number tweening).

**2026-12-06 — `lucide-react` 1.88.0 for icons.**
Why: consistent stroke icons, tree-shaken per icon.
Rejected: inline hand-drawn SVGs for every icon.

**2026-12-06 — `@fontsource-variable/geist` and `@fontsource-variable/geist-mono` 5.3.0, bundled.**
Why: a distinctive, tight UI typeface with tabular figures, served from the build (no runtime font fetch). Thai text falls back to the system font.
Rejected: Google Fonts CDN (runtime network call), plain system stack (less polished).

**2026-12-06 — Cursor follower and magnetic buttons with `gsap` 3.15.1 directly, not `sheryjs`.**
Why: `sheryjs` 1.0.0-beta.0.1.8 does not build with Vite: its `src` entry imports raw `.glsl` shader files (parse error without a custom loader), and its UMD `dist` requires the non-existent module ids `THREE` and `ControlKit`. It would also pull in three.js and inject a global `body { background: #fff }`. The two effects used (Shery.js `mouseFollower` and `makeMagnet`) are about 80 lines on gsap. They load by dynamic import after mount, are off on touch devices and with reduced motion, and the follower hides over the map so it never competes with map dragging.
Rejected: `sheryjs` (build failure, ~600 KB of three.js for two effects).
