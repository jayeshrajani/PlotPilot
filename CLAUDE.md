# CLAUDE.md

Rules for AI agents working in this repo. PlotPilot is a client-side feasibility tool for one Bangkok zone (Y.10-6, Sukhumvit Soi 2–12). Read [README.md](README.md) first; decisions are in [docs/decisions.md](docs/decisions.md), assumptions in [docs/assumptions.md](docs/assumptions.md).

## Structure

- `src/domain/` — pure TypeScript: geometry (`geo.ts`), rules table and rule functions (`rules.ts`), road detection and zone test (`site.ts`), allowed-space envelope (`envelope.ts`), concept generators (`concepts.ts`), per-concept checks (`checklist.ts`).
- `src/analysis.ts` — loads `public/data/*` and runs the pipeline: `buildSite` -> `computeEnvelope` (low + high) -> `generateConcepts` -> `checklist` / `verdict`.
- `src/store.ts` — Zustand state, presets, plot validation, URL hash read/write.
- `src/map/MapView.tsx` — MapLibre map, GeoJSON sources and layers, drawing and editing.
- `src/App.tsx` — panels and layout.
- `scripts/fetch_bma.py` — data download; `public/data/` — its output.

## Hard rules

- `src/domain/` has no React, no MapLibre, no DOM, no `fetch`. It takes plain data and returns plain data. UI and map code call into it, never the reverse.
- No live API calls at runtime. The app reads only the static files in `public/data/` and the OpenFreeMap base-map style. Never call the BMA server from the browser.
- Domain geometry is in local metres (UTM 47N, fixed origin in `geo.ts`). Convert with `toLocal` / `toLonLat` at the boundary only.
- `RULES` in `rules.ts` is the single source of rule ids, formulas and legal sources. Do not duplicate rule text in UI code.
- Floor areas must stay consistent: GFA = sum of clipped plate areas, footprint = union of plates, open space = land − footprint. Round only for display.
- Checks in `checklist.ts` must measure the final geometry, not reuse generator limits.
- Do not add dependencies without a reason recorded in `docs/decisions.md`. Versions are pinned exactly.

## Conventions

- TypeScript strict; types `Pt`, `Ring`, `Poly`, `MultiPoly` from `geo.ts`. Site rings are counter-clockwise.
- Boolean polygon ops via the `intersect` / `union` / `difference` wrappers in `geo.ts` (they handle empty inputs); per-edge setbacks via `insetByEdges`.
- Short functions, short names in geometry code, one-line comments only where the code cannot say it.
- Tailwind utility classes in JSX; no CSS modules or component library.
- New assumptions go into `docs/assumptions.md` (one line, right group); new technical choices into `docs/decisions.md` (date, decision, why, alternative rejected).

## Testing

- `npm test` runs Vitest. Put tests next to the code as `src/domain/*.test.ts`; test the domain layer with hand-calculated expected values (rectangle, L-shape, sliver, corner plot) and invariants (envelope inside the plot, GFA = sum of plates, FAR cap respected).
- `npm run typecheck` (tsc -b) and `npm run build` must pass before handing work back.
- A dev server usually runs on port 5173; do not kill it. Browser checks are optional unless the change is visual and hard to reason about.

## Data pipeline

- `npm run data` (`python3 scripts/fetch_bma.py`, standard library only) queries the BMA City Planning ArcGIS server (`cpudgiapp.bangkok.go.th`) with paging and `outSR=4326`, for a 900 m box around 100.5553 E, 13.7364 N.
- Outputs: `zone.geojson` (Y.10-6), `zones-nearby.geojson`, `buildings.geojson` (properties `h`, `storeys`, `src`, `name`), `roads.geojson` (properties `name`, `w`, `src`), `provenance.json` (date, counts, height/width sources).
- Commit regenerated data together with an updated `provenance.json`. Keep the data credit "ข้อมูล: สำนักผังเมือง กรุงเทพมหานคร" intact in the UI and docs.
