# Roadmap: Bangkok Feasibility Tool (48-hour build)

**Assumptions:** zone **Y.10** (P.5 as fallback), one developer working with AI agents. Hours count from the call to `start_assignment`; that clock can't be paused, so the site choice and data checks can be done before calling it.

**Stack:**

| Part | Choice |
|---|---|
| Build | Vite + React + TypeScript |
| Interface | Tailwind + shadcn/ui |
| App state | Zustand |
| Map | MapLibre GL JS v6 with OpenFreeMap as the background map |
| Our own data | PMTiles (one static file) |
| Drawing | Terra Draw |
| 3D | Three.js as a custom MapLibre layer |
| Geometry | clipper2-ts + Turf + proj4 (UTM 47N) |
| Background processing | Web Worker via Comlink |
| Charts | Recharts |
| PDF export | jsPDF |
| Tests | Vitest + Playwright |
| Hosting | Cloudflare Pages |

**Data:**
- The BMA City Planning map server (`cpudgiapp.bangkok.go.th`): zoning areas with rule values, building outlines with floor counts, and road widths.
- Overture for buildings the city data lacks.
- Everything downloaded once into one static file. No keys and no live API calls.

**Rules:**
- Bangkok Comprehensive Plan 2013 (MR56; still in force, the 4th revision is not enacted).
- Bangkok Building Control Ordinance B.E. 2544 (BB44).
- Ministerial Regulations No. 33 and No. 55 (MR33, MR55).

---

## Overview

| Phase | Hours | Outcome |
|---|---|---|
| 0. Setup and deploy skeleton | 0–2 | Public live link and repo exist from hour 2 |
| 1. Data pipeline | 2–7 | One static PMTiles file with zone, buildings and roads for the site |
| 2. Map, drawing, road picking | 7–13 | Draw and edit any plot shape in 3D context; facing road and width detected |
| 3. Rules engine and allowed space | 13–21 | Allowed building space follows the plot; each rule visibly shapes it |
| 4. Concepts and checklist | 21–29 | 3 concept designs with consistent floor areas and pass/fail checks |
| 5. Interface polish and client features | 29–35 | Panels fit to show a client, comparison view, PDF export, shareable link |
| 6. Break-testing and performance | 35–41 | Bad input handled cleanly; 60 fps on a laptop |
| 7. Write-up and submission | 41–46 | All 7 parts of the public document done; first submission sent |
| Buffer | 46–48 | Fixes, then resubmit |

**Order of dependencies:** data, then map and drawing, then rules engine, then allowed space, then concepts, then checklist. Interface polish and write-up notes can run alongside from Phase 3 onwards.

---

## Phase 0: Setup and deploy skeleton (H0–2)
- Create the repo:
  - Vite, React, TypeScript, Tailwind and shadcn.
  - ESLint and Prettier, plus Vitest and Playwright.
  - Install the remaining packages: MapLibre, pmtiles, Terra Draw, Three.js, clipper2-ts, Turf, proj4, Comlink, Zustand.
- Check every package version against npm and pin them exactly.
- Connect Cloudflare Pages so each push to `main` deploys automatically. The live link exists from hour 2 and stays live from then on.
- Add a `CLAUDE.md` rules file covering structure, conventions, "`domain/` has no screen or map code" and the testing rules.
- Start `docs/decisions.md` and `docs/assumptions.md`. Record decisions as they are made; the write-up draws on these.

**Done when:** the public URL shows a full-screen MapLibre map of Bangkok using OpenFreeMap.

## Phase 1: Data pipeline (H2–7)
1. **Choose the site.**
   - Query the city's zoning layer (`GI_Platform/BMAGI_Planing/MapServer/1`) for Y.10 areas within 500 m of BTS/MRT stations.
   - Pick one with dense building data and a mix of road widths (e.g. Sukhumvit, Ratchada or Phahonyothin).
   - Record the zone code (Y.10-x) and why it was chosen.
2. **Download script** (`scripts/fetch-bma.ts`):
   - Page through the server's 1000-record limit and request lat/long coordinates (`outSR=4326`).
   - Fetch the zone area for the site.
   - Fetch buildings within about 1.5 km (`BMAGI_Basemap/MapServer/3`).
   - Fetch road centrelines (`ROAD/ROAD_BMA/FeatureServer`) and road-area shapes.
3. **Clean-up script** (`scripts/build-site.ts`):
   - **Building height:** use the floor count × 3.2 m (ground floor 4.5 m). Treat 999 and 0 as missing, then fall back to Overture's height or floor count, then to 2 floors. Record which method was used (`height_source`).
   - **Road width:** use `ROAD_WIDTH`, then `SURFACE_WIDTH`, then an estimate from road type. Record `width_source`.
   - **Overture gap fill:** add Overture outlines (via DuckDB) only where they don't overlap a city building.
   - **Zone rules:** store the floor-area ratio, open-space ratio, setbacks and legal links as zone properties. Cross-check them against MR56 clause 17.
4. **Build the file:** turn the cleaned data into `site.pmtiles` with tippecanoe (target under 25 MB) and save `provenance.json` (sources, dates, record counts).
5. **Check it:** spot-check 10 buildings and 5 road widths against satellite imagery or Street View, and write the results into the assumptions log.

**Done when:** the map shows the site's buildings in 3D at realistic heights, the zone boundary is highlighted, and the credit lines are visible.

## Phase 2: Map, drawing and road picking (H7–13)
- **Context layers:**
  - Extruded buildings, coloured by `height_source`: solid for city data, faded for estimates.
  - Roads labelled with their width.
  - A tinted zone boundary.
- **Drawing (Terra Draw):**
  - Draw a polygon, then edit it: drag corners, add midpoints, delete corners.
  - Block self-crossing shapes and snap to corners.
  - Set minimum and maximum plot area.
- **Live plot readout:** area in m² and rai (Thai land unit), perimeter, and number of corners.
- **Facing road:**
  - Each plot edge is matched to the nearest city road within about 20 m.
  - The edge nearest the widest road becomes the default frontage; the user can click any edge to change it.
  - Road width fills in automatically, with an override field.
  - Corner plots are detected (two edges facing roads).
- **Zone check:** if the plot centre is outside Y.10, show a clear banner saying the plot is outside the implemented zone, with the result shown as hypothetical.
- **Building type selector:** condo, apartment, hotel, office, retail, mixed.
- **App state and URL:** state lives in Zustand and is written into the URL, so the browser's back button and shared links work.
- **Preset plots:** 3 sample plots (rectangle, L-shape, irregular five-sided) so a demo never starts from a blank map.

**Done when:** any shape can be drawn and edited live, and the road, width and zone status update without a reload.

## Phase 3: Rules engine and allowed space (H13–21)

### Rules engine
Lives in `domain/rules/` as pure functions, built test-first.

- `resolveRules(zone, buildingType, roadWidth, landArea, height, gfa, bonuses)` returns a RuleSet.
- Each rule has an ID, formula, inputs, limit, source clause, and the shape it produces.

### Y.10 checklist rules

**Abbreviations used in the table:**
- L = land area
- GFA = total floor area of all floors
- F = footprint
- O = unroofed open area
- H = height
- W = road width
- s = setback from the road boundary
- b = distance to side or rear boundary
- fr = frontage length
- B = total bonus fraction

| # | Rule | Formula | Source |
|---|---|---|---|
| 1 | Floor-area ratio | GFA ≤ 8·(1+B)·L, B ≤ 0.20 | MR56 cl. 17, 57 |
| 2 | Open-space ratio (measured against total floor area) | O ≥ 0.04·GFA, so F ≤ L − 0.04·GFA | MR56 cl. 4, 17 |
| 3 | Permeable area | permeable ≥ 0.5·O | MR56 cl. 17 |
| 4 | Building Control Act open space | O ≥ 0.30·L (residential) / 0.10·L (other); also check MR55's base of the largest floor and apply the stricter | BB44 cl. 52; MR33 cl. 6; MR55 cl. 33 |
| 5 | Height plane | at every point, H ≤ 2·(s + W) | BB44 cl. 49; MR55 cl. 44 |
| 6 | Road setback | Applies if H > 8 m or more than 2 storeys. W < 10: s ≥ 6 − W/2. 10–20: s ≥ W/10. W > 20: s ≥ 2. High-rise: s ≥ 6 | BB44 cl. 50; MR33 cl. 4 |
| 7 | Side and rear setbacks | H ≤ 9: b ≥ 2. Over 9: b ≥ 3. High-rise: b ≥ 6 | BB44 cl. 54–55; MR33 cl. 4 |
| 8 | High-rise access (H ≥ 23 or GFA ≥ 10,000) | fr ≥ 12, W ≥ 10 (W ≥ 18 if GFA > 30,000) | MR33 cl. 2 |
| 9 | High-rise floor-area ratio cap | GFA ≤ 10·L | MR33 cl. 5 |
| 10 | Use gates | Hotel over 80 rooms, office over 10,000 m², retail over 5,000 m²: W ≥ 12 (W ≥ 16 for retail over 10,000 m²) or within 500 m of a station | MR56 cl. 17, 36–37 |
| 11 | Fire lane | a 6 m clear ring around the building fits inside the plot (high-rise) | MR33 cl. 3 |

**Circular dependency:** setbacks depend on height, and the allowed height depends on setbacks. Solve this by checking both cases, low-rise (under 23 m) and high-rise (23 m or taller), and taking whichever allows more floor area.

### Allowed space
Lives in `domain/envelope/` and runs in the background worker.

- Convert the plot to metres (UTM 47N).
- Inset each edge by its own setback: road edges by the road setback, other edges by the side or rear setback, using Clipper2 with integer millimetres.
- Apply the height limits:
  - a flat cap from the zone;
  - a sloping plane facing the road from the height rule (cut into the space);
  - the high-rise rules applied above 23 m.
- **Output:** the 3D shape, the buildable footprint, and one shape per rule.
- Handle edge cases: the inset can split into pieces or vanish entirely ("no buildable area" plus the reason).

### 3D rendering and rule toggles
- A Three.js custom map layer shows a translucent allowed-space shape, setback strips on the ground, and the height plane.
- Build meshes in local metres around the plot origin.
- Turning each rule on or off reshapes the allowed space live, and hovering a rule highlights its shape.

### Tests
- Fixed reference plots (rectangle, L-shape, sliver, corner plot) with hand-calculated expected values.
- Random test cases checking that the allowed space always stays inside the plot.

**Done when:** the allowed space follows the real plot outline, and each rule's effect can be shown on its own.

## Phase 4: Concepts and checklist (H21–29)

### Concept generators
Live in `domain/concepts/`. Each takes the allowed space and the rules and returns a list of floors with shape, base height, floor height and area.

1. **Podium + tower:** podium on the buildable footprint; tower placed at the polylabel centre and kept inside the height plane.
2. **Slab / bar:** a long block along the frontage, with depth set by the inset.
3. **Courtyard / perimeter block:** a ring of building inset from the footprint (for larger plots).

### Fitting each concept to the rules
- Add floors until the floor-area ratio, the open-space ratio or the height limit would be broken.
- Report which limit stopped it.

### Floor-area consistency
- Total floor area is the sum of the exact clipped floor plates.
- Floor-area ratio = total floor area ÷ land area.
- Open space = land area − footprint.
- Round only for display.
- A unit test recomputes every reported number from the raw shapes.

### Checklist for each concept
- One row per rule showing pass, fail or not applicable, the actual value against the limit, the margin, the formula and the legal clause.
- An overall verdict.
- Rules that need the user's declaration (e.g. road continuity, distance to a station) appear as "user-declared" with a yes/no toggle.

### Totals panel
Land area, total floor area, sellable area estimate (efficiency factor stated as an assumption), floors, height, footprint, open space and permeable area.

**Done when:** at least 2 concepts fit and pass, and changing a rule input (e.g. shrinking the road width to 8 m) turns specific checks red as expected.

## Phase 5: Interface polish and client features (H29–35)
- **Layout:**
  - left panel: inputs (plot, road, type, bonuses);
  - centre: 3D map;
  - right panel: rules, concepts and checklist;
  - bottom strip: compare concepts side by side.
- **Concept comparison:** cards with a thumbnail, key numbers and a stacked floor-area chart (Recharts).
- **Camera presets:** top, oblique and street level. Optional sun-study slider (suncalc plus shadows), only if performance allows.
- **PDF report:** site map, 3D snapshot, rules table, checklists, assumptions and data credits (jsPDF plus a canvas snapshot with `preserveDrawingBuffer`).
- **Explanations:** a tooltip on every number giving its formula and legal clause, and an "Assumptions & data sources" drawer.
- **Finish:** loading states, empty states, error banners, keyboard shortcuts, a Thai/English zone label, and a layout that degrades well on tablets.

**Done when:** it is ready to show on a client call.

## Phase 6: Break-testing and performance (H35–41)

### Bad inputs to test (Playwright plus manual)
- Self-crossing shapes, duplicate corners, two-corner shapes, zero area.
- Slivers 2 m wide, huge plots over 50,000 m², shapes with 200+ corners.
- Plots across a road or overlapping buildings, plots outside the zone.
- Road width of 0 or 200 m, rapid dragging of corners.
- A plot that leaves no buildable area, a corner plot.
- Switching building type mid-drag.
- Browser back and forward, broken URL state.

### Performance targets
- Recalculation under 30 ms in the background worker; only the latest request is kept, with about 50 ms debounce.
- 60 fps while panning.
- Initial load under 3 s, under 1.5 MB of JavaScript (gzipped); WASM loaded only when needed.
- Tested on a mid-range laptop and in Safari, Firefox and Chrome.

### Monitoring
Cloudflare Web Analytics, plus an error boundary that shows a recoverable error instead of a blank screen.

**Done when:** every case above either works or fails with a clear message, and the end-to-end tests run in CI.

## Phase 7: Write-up and submission (H41–46)
The submission guidelines require the write-up to be written by the candidate. AI can collect facts, numbers and links to write from.

1. **Live link:** the Cloudflare Pages URL, checked in a private browser window.
2. **Repository:** public GitHub repo with a README (setup, `npm run data`, architecture diagram).
3. **One-pager:** the four required headings. Cover the stack, how the allowed space is calculated, the data sources (city data, Overture, OpenFreeMap) and the performance choices.
4. **Transcripts:** 2–3 raw first sessions, including the research session. The note above them should cover what the AI missed and how it was found. Candidates:
   - The early recommendation was OpenStreetMap only; research then found the city's map server with official road widths.
   - The open-space ratio is measured against total floor area, not land area.
   - BB44 and MR55 disagree on the base for the 30% open space.
5. **Setup:** real tools and numbers.
6. **Best project.**
7. **About you.**

Publish the document as a public Google Doc or Notion page and test every link without signing in. Then call `submit_application`.

## Buffer (H46–48)
Fix whatever surfaced during the write-up, resubmit (the latest submission counts), and stop changing things 30 minutes before the deadline.

---

## Risks and mitigations
| Risk | Mitigation |
|---|---|
| The city's server is down or slow | Download early (Phase 1) and commit the data file; nothing calls the server at runtime |
| The city data licence isn't stated | Credit "ข้อมูล: สำนักผังเมือง กรุงเทพมหานคร" prominently and record it as an open question |
| Terra Draw or Three.js breaks on MapLibre v6 | Pin versions; fall back to MapLibre v5 if needed by H9 |
| MapLibre v6 map data silently not loading after a Vite build | `setWorkerUrl(...?worker&url)` from day one |
| Floor count × height per floor is inaccurate | Show estimated heights visibly; let the user override heights for buildings next to the plot |
| The allowed-space geometry fails on strange shapes | Clipper2 with integer coordinates, random tests, and a clear "no buildable area" result |
| Running out of time | Use the cut list below |

## Cut list (drop in this order)
1. Sun study and shadows.
2. Courtyard concept (keep 2).
3. PDF export (keep a PNG snapshot).
4. Bonus floor-area inputs (show them as information only).
5. Corner-plot handling (state it as an assumption).

**Never cut:** drawing any plot shape, rule-driven allowed space with visible rule toggles, at least 2 concepts, the checklist, consistent floor areas, the 3D site context, live updates, and the public link.

## Ways to use agents in parallel
- **Phase 1:** while the data downloads, one agent writes the rules engine tests from the regulations research.
- **Phases 3–4:** one agent builds the geometry and concepts in `domain/`, another builds the interface panels against agreed types.
- **Phase 6:** an agent reviews code for bugs, and another acts as a "judge" trying to break the live URL.

## Open questions and assumptions to state
- **Plan status:** the 2013 plan is in force; the 4th revision is expected in 2027. Re-check before submitting.
- **Floor area:** whether parking counts towards it is unconfirmed; MR33 includes balconies and excludes roof decks.
- **Open-space base:** BB44 measures 30% against land area, MR55 against the largest floor. The tool checks both and applies the stricter.
- **User-declared tests:** frontage, road continuity and the 200 m distance condition (MR56 cl. 36) are yes/no inputs.
- **Road geometry:** a single straight facing road is assumed; corner plots follow MR55 cl. 45–46.
- **Not covered:** height limits near airports and in conservation areas (Rattanakosin 16 m, riverside), open-space overlays, and environmental impact assessment (EIA).
- **City data:** surveyed 2008–2017, so recent towers may be missing; 999 is used as a placeholder floor count.
- **Unverified:** a road-width rule for buildings of 2,000–10,000 m², and parking ratios.
