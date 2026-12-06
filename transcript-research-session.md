# Transcript: research and planning session (Claude Code)

**Note on this file:** this is a written-out copy of the conversation, rebuilt from the session, covering your prompts and my replies from the first message up to the creation of `roadmap.md`. It is **not** the raw machine export. Tool calls are shown as short bracketed notes. The email address, system context and internal IDs are left out. If the submission needs a raw transcript, use Claude Code's own export (if your version has `/export`) or copy the chat panel.

---

## 1. User

*[Selected text attached from `requirements.txt`, lines 1–84: the General Machines "Founding Team Engineer, Generalist" assignment requirements.]*

> let's start this requirement as a browser based project with :
>
> comparing openstreetMap, and other such map sources, give a list, which is the most suitable one for our case, and w the list the pros and cons for each such map source...

## 1. Claude

For this tool, the map has to do five jobs:

- **Drawing:** let the user draw any plot shape, not just rectangles.
- **Site context:** show the real nearby buildings in 3D, at believable heights.
- **Roads:** provide road data, ideally including road width, since Bangkok rules depend on it.
- **Free and public:** work without a sign-in, and survive judges hammering it without running out of free usage or running up a bill.
- **Performance:** run smoothly on an ordinary laptop.

### Map sources compared

| # | Source | What it is | Pros | Cons |
|---|---|---|---|---|
| 1 | **OpenStreetMap, raw data** (queried through the free Overpass API) | Community-made map data: buildings, roads, land use | Free (the ODbL licence only requires credit). Bangkok building outlines and road network are good. Has road types and names. Lets you query exactly what's around the plot. | Building heights are sparse (`height` / `building:levels` are often missing). Road width is almost never tagged. The public servers limit how often you can query them, so you can't rely on them during a live demo. |
| 2 | **Ready-made OpenStreetMap map tiles** (OpenFreeMap, Protomaps, MapTiler, Stadia) | Pre-drawn background map built from OpenStreetMap, used with the MapLibre map library | OpenFreeMap and self-hosted Protomaps need **no API key and have no usage limit**. Already includes building heights for 3D display. Fast. Protomaps is a single file you can host yourself. | Heights are only as good as OpenStreetMap's (often a default guess). MapTiler and Stadia need a key and cap free usage. |
| 3 | **Overture Maps** | Open building dataset combining OSM, Microsoft, Google and Esri data | **Best open building coverage and heights**. Free. Each building is a separate record you can query. You can download the Bangkok area once and serve it as a static file. | Not a map service, so it needs a one-time processing script (DuckDB). Heights are still missing for some buildings. Large raw files. |
| 4 | **Google Open Buildings 2.5D** | Building outlines plus heights estimated by machine learning from satellite images, covering the Global South | Fills height gaps where OSM has none. Free. | Heights are approximate (±a few metres), and the data covers several years, so it may be out of date. Thailand coverage needs checking. Needs preprocessing. |
| 5 | **Microsoft Global ML Building Footprints** | Building outlines detected by machine learning | Free. Covers buildings that OSM misses. | Few or no heights. Mostly already included in Overture. |
| 6 | **Google Photorealistic 3D Tiles** (Map Tiles API) | Photographic 3D model of the city | **Most impressive for a client demo**. Real massing and textures. | Needs a billing account, and the key is visible in the browser, so judges could burn your quota or run up a bill. Strict terms on caching and display. The city is one continuous mesh, so you can't pick out or measure individual buildings. Heavy on graphics, so a risk for an ordinary laptop. |
| 7 | **Mapbox GL JS + Mapbox Streets** | Commercial map library and map tiles | Polished. Good 3D buildings and drawing tools. | Needs a token, charges after the free usage tier, and v2 or later is not open source. MapLibre does the same job for free. |
| 8 | **Cesium (CesiumJS + Cesium ion)** | 3D globe engine; includes 3D buildings built from OSM | Real 3D terrain and buildings worldwide. Can also show Google's 3D tiles. | Large download (~3 MB+) and slower. Free tier needs a token. Polygon drawing is clunkier than in MapLibre. |
| 9 | **Esri ArcGIS JS** | Commercial mapping platform | Strong for 3D and planning work, including setback tools. | Needs a key and has licence limits. Very large library. Overkill here. |
| 10 | **Longdo Map** (Thai provider) | Thailand-focused maps | Best Thai street names and local points of interest. | Needs a key. No 3D buildings. Thai-language documentation. |
| 11 | **Bangkok city planning data** (BMA City Planning Dept. / the 2556 Comprehensive Plan) | Official zoning map (the colour-coded zones, e.g. ย.1–ย.10, พ., ก.) | **The only authoritative source for zone boundaries**. | Not a base map. Usually published as PDFs or a web map viewer, not clean geodata, so the one zone you implement will need hand-digitising. |

### Recommendation

Use a free, key-less, open-source stack:

- **MapLibre GL JS** as the map library, with **OpenFreeMap or Protomaps** tiles for the background map.
  - No keys, no quotas, and no sign-in, so the public link can't break.
- **Overture buildings for the Bangkok study area**, downloaded once and served as a static file.
  - Where a height is missing, estimate it as `building:levels × 3.2 m`.
  - Optionally fill remaining gaps with Google Open Buildings 2.5D heights.
- **OpenStreetMap roads**, also downloaded once rather than queried live, for picking the facing road and its type.
- **Terra Draw** for drawing the plot shape.
- **Three.js, as a custom MapLibre layer**, for the allowed building space and the concept designs.
  - This keeps everything in one 3D scene, which is cheap enough to run on a normal laptop.
- **Optional:** a "Photoreal" switch using Google 3D Tiles, off by default and with a usage cap.

### Open questions to note in the write-up

1. **Road width.** Bangkok rules depend on how wide the road in front of the plot is (for example, 6 m, 10 m or more). OSM rarely records this, so the plan is to estimate it from the road type and let the user override it.
2. **Building heights.** Some will be estimated, so show that clearly in the interface.
3. **Zone boundaries.** These must be hand-digitised from the official plan, which means picking one zone (for example, a ย.-series residential zone) and recording the source and date.

I haven't checked two claims above against live sources: that Google's 3D tiles cover Bangkok, and that Open Buildings 2.5D covers Thailand. I can confirm both, then set up the project skeleton (Vite + TypeScript + MapLibre + Terra Draw + Three.js).

---

## 2. User

> will a combination of OpenStreetMap + OpenFreeMap + MapLibre, solve the other metrics' prob as well? and can we combine these data sources for a unified one

## 2. Claude

**Partly.** These three cover the map, the roads and the rough shape of nearby buildings. They don't cover building heights, road widths, zoning, drawing, or the 3D designs. Note also that OpenFreeMap is made from OpenStreetMap data, so it's the same data already drawn as a map, not a second source.

### Which requirements OSM + OpenFreeMap + MapLibre cover

| Requirement | Covered? | What fills the gap |
|---|---|---|
| Real map, roads, nearby buildings | ✅ Yes | — |
| Smooth on a normal laptop, no keys, no sign-in | ✅ Yes | MapLibre runs on the graphics card; OpenFreeMap has no usage limit |
| Live updates without reloading | ✅ Yes (MapLibre redraws instantly) | — |
| **Realistic building heights** | ⚠️ Weak. Many Bangkok buildings have no height in OSM, so they show up flat or at a default height | **Overture** buildings, with heights estimated from floor counts as a fallback |
| **Facing road width** (Bangkok rules depend on it) | ❌ OSM rarely records it | Estimate from road type and let the user override it |
| **Zoning (the one zone we implement)** | ❌ Not in OSM | Draw the zone boundary by hand from the official BMA plan (ผังเมืองรวม กทม.) |
| Draw any plot shape | ❌ MapLibre has no drawing tool | **Terra Draw** |
| Allowed building space, setbacks, 3D designs | ❌ | **Turf.js** to shrink the plot shape for setbacks, **Three.js** to render the 3D shapes |
| Rules, floor-area maths, pass/fail checklist | ❌ | Our own rules code, kept as plain functions so it's easy to test |

### Can we combine the sources into one?

Yes. Merge them once, before deployment, into **one file** that MapLibre reads directly:

```
OSM extract (Bangkok study area) ─┐
Overture buildings ───────────────┼─► merge script ─► site.pmtiles
Hand-drawn zone boundary ─────────┘   (DuckDB/Python)   ├─ buildings: id, height, height_source, levels
                                                         ├─ roads:     id, name, class, width_m, width_source
                                                         └─ zones:     code, max FAR, open space, setbacks, max height
```

The merge works like this:

1. **Buildings come from Overture.** Overture has already merged OSM with Microsoft's and Google's machine-detected buildings, and keeps the OSM ID, so there's no need to match buildings ourselves.
2. **Heights are filled in priority order:** the building's actual height tag, then floor count × 3.2 m, then the estimated height from the source datasets, then a default of 2 floors. Each building records which method was used (`height_source`), so the interface can mark estimated heights honestly.
3. **Roads come from OSM.** Width is the OSM width tag if one exists, otherwise an estimate from the road type (for example, main road ≈ 12 m, residential ≈ 6 m), with `width_source` recorded.
4. **The zone boundary is drawn by hand from the official plan**, with that zone's rules stored alongside it.
5. **The output is one PMTiles file** (one static file, served from the same host). OpenFreeMap supplies only the background map; our merged layers draw on top of it.

What this gets us:
- **One schema:** the app never has to know which source a feature came from.
- **No external services at runtime:** nothing can go down or run out mid-demo.
- **Fast:** a few MB for the study area.
- **Transparent:** the `*_source` fields feed straight into the "assumptions" section the judges want.

**Trade-off:** the data is a snapshot, not live, so it only covers the area we pre-process. Picking one district matches the "exactly one zone" requirement anyway.

Should I set up the project (Vite + TypeScript + MapLibre + Terra Draw + Three.js + Turf) and write the merge script for a chosen Bangkok area?

---

## 3. User

> deploy 3 research agents,
>
> agent 1: researches on these datasets, which combinations will be the best for us, bring me 3 options of combinations, and rank them, with each' disadvantages and adv..
>
> agent 2: once we have the data sources set up and a 3d playable map, what tools/ ui libraries / sdks do we need to integrate, and how do we set the flow up.. dynamic, live, calculated, but all these are to be free
>
> agent 3: research on bangkok rules and regulations w the context of this project, our requirements against their policies, FAR ratios, land:road ratios, commercial , residential and other all such policies that can come in play for our checklist here,

## 3. Claude

*[Launched three background research agents: (1) data-source combinations, (2) free tools, libraries and app flow, (3) Bangkok zoning rules. Each was asked to cite sources and flag anything it couldn't verify.]*

I've started three research agents in the background, all at once:

1. **Data sources:** compares OpenStreetMap, OpenFreeMap, Overture, Google Open Buildings, Microsoft footprints, Google 3D Tiles, Cesium and Thai government sources. It will return **three ranked combinations**, each with advantages, disadvantages, effort and the risk of breaking in a live demo.
2. **Tools and app flow:** covers the free framework, drawing, 3D, geometry and interface libraries, plus where to host it. It will return a recommended set of tools, a diagram of how a change flows through to the 3D view, and known pitfalls.
3. **Bangkok regulations:** first checks which Bangkok zoning plan is in force now, the 2013 plan or the newer revision. Then it covers each zone's floor-area ratio and open-space ratio, extra floor area allowed near transit stations, road-width rules, setbacks, height limits and which building types are allowed. It will recommend **one zone to implement** and write each checklist rule as a formula.

I asked them all to cite sources and flag anything they couldn't verify, which will feed the assumptions section of the write-up. I'll summarise and combine the results as each agent reports back.

---

## 4. Claude (agent 2 reported first)

The tools research (agent 2) is back. The data-sources and regulations agents are still running.

### Recommended tools (all free)

| Layer | Choice |
|---|---|
| Build | Vite + TypeScript |
| Interface | React + Tailwind + shadcn/ui (with Radix underneath) |
| App state | Zustand. The map and 3D code can listen for changes directly, which avoids redrawing the whole interface on every edit. |
| Map | MapLibre GL JS v6 with OpenFreeMap as the background map |
| Our own data | PMTiles (one static file) |
| Drawing | Terra Draw. It blocks self-crossing shapes and supports snapping and dragging corners. |
| 3D | Three.js as a hand-written MapLibre custom layer. Shadows, clicking on objects and sun studies stay under our control. deck.gl is simpler but its shadow support is experimental. |
| Geometry | Clipper2 for setback insets, with different distances per edge. Turf for cross-checks. polylabel and straight-skeleton for placing concept buildings. |
| Units | Rules maths in metres on a flat UTM 47N grid (via proj4). 3D meshes built in metres around the plot. |
| Background processing | A Web Worker (via Comlink), so dragging a corner never freezes the screen |
| Charts, sun, export | Recharts for charts, suncalc for sun position, jsPDF plus a canvas snapshot for PDF reports |
| Tests | Vitest for the rules engine, Playwright for end-to-end tests of drawing and live updates |
| Hosting | Cloudflare Pages. Cloudflare R2 only if the data file is over 25 MB; one district should fit under that. |

### How a change flows through the app

1. **Inputs:** the plot shape, the facing road and its width, and the building type, all held in the app state.
2. **Clean-up:** each edit is converted to metres and checked for a valid shape.
3. **Background worker:**
   - work out which rules apply;
   - compute the allowed building space, with a separate setback for each edge;
   - generate the concepts (podium + tower, courtyard, slab);
   - calculate floor areas and run the checklist.
4. **Results:**
   - the 3D layer;
   - the map overlays;
   - the panels and charts;
   - the PDF export.

Each edit waits about 50 ms before recalculating, and if the user is still dragging, only the latest result is kept. The inputs are also written into the URL, so a design can be shared as a link.

### Pitfalls it flagged

- **Map data silently not loading.** MapLibre v6 with Vite needs an explicit `setWorkerUrl(...?worker&url)`. Without it, the map data fails to load in the production build and nothing shows.
- **Terra Draw on MapLibre v6.** Support has only been smoke-tested, so pin exact versions and cover drawing with an end-to-end test.
- **Three.js inside MapLibre.** Three.js has to reset the shared graphics state on every frame, or MapLibre's own layers can disappear. Translucent shapes also flicker where they overlap the ground.
- **Precision near Bangkok.** Map coordinates there lose sub-metre detail, so meshes must be built in local metres and placed as a whole.
- **Setbacks differ per edge.** A single shrink of the whole plot is wrong. Each edge needs its own inset, and the code must handle an inset that splits the plot into pieces or leaves nothing buildable.
- **Floor areas.** Calculate them from the exact clipped shapes, never from rectangle dimensions.

### Still open

- Which Bangkok zoning plan is in force (agent 3 is checking this).
- How to get the facing road's width.
- How much building-height data exists for Bangkok (agent 1 is checking this).
- Whether GitHub Pages serves PMTiles reliably.

I haven't independently checked the version numbers it quoted (e.g. MapLibre 6.20, Three.js 0.187). I'll check them against npm when I set up the project.

---

## 5. Claude (agent 1 reported)

The data-sources research (agent 1) is back, and it changes the plan. The regulations agent is still running.

### Main finding: Bangkok's city planning department publishes its GIS data publicly

The department runs a public map server (`cpudgiapp.bangkok.go.th/arcgis/rest/services`). The agent queried it live and found three useful datasets:

- **Zoning areas** from the 2013 Bangkok plan (607 areas). Each one carries its rule values (floor-area ratio, open-space ratio, front, side and rear setbacks, max height), plus links to the legal PDFs. A test point at Asok returned zone `พ.๕-๔`, commercial, floor-area ratio 10, open-space ratio 3.0.
- **About 2.09M building outlines with floor counts.** That's roughly 7× as many buildings as OpenStreetMap, and about 98% of the buildings it sampled near Asok have a floor count.
- **Road centrelines with official road widths** (about 70% filled). OpenStreetMap has almost none: only 892 Bangkok roads have a width.

This fixes three gaps I flagged earlier: zones no longer need hand-digitising, heights come from floor counts instead of guesses, and road widths are real data rather than estimates.

### The three options, ranked

| Rank | Combination | Pros | Cons |
|---|---|---|---|
| **1** | **Bangkok city data downloaded once into static files + OpenFreeMap background map + Overture to fill gaps** | Official zone rules, real road widths, dense buildings. No keys, and the government server isn't touched at demo time. | Licence not stated. Building survey dates are 2008–2017, so recent towers are missing. Floor count × 3 m is only an estimate of height. A placeholder value (999) needs cleaning. The server returns at most 1000 records per request. |
| 2 | Overture buildings and roads + OpenFreeMap; zone typed in by hand from the PDF | Clear ODbL licence, nearly complete outlines | Heights mostly missing, road widths essentially absent (the user has to type them), zone entered by hand |
| 3 | OpenStreetMap only + OpenFreeMap | Simplest | About 15% of buildings, about 7% with floor counts, almost no road widths. The live query server timed out during the research. |

It also ruled two sources out:
- **Google Photorealistic 3D Tiles:** needs a billing account, the key would be visible in the browser, there are about 1,000 free uses a month, caching isn't allowed, and Bangkok coverage is unconfirmed.
- **Cesium:** needs a token, its free tier is non-commercial only, and it adds nothing over OpenStreetMap.

### Answer to your earlier question

OpenStreetMap + OpenFreeMap + MapLibre alone would give a site that looks thin: mostly flat or default-height buildings and no road widths. **Option 1 keeps the same map library and background map but swaps the data underneath for Bangkok's own.** The single merged file I sketched earlier still holds; only the inputs change.

### Risks to note in the write-up

- **Licence:** I'll credit "ข้อมูล: สำนักผังเมือง กรุงเทพมหานคร" (data: Bangkok City Planning Department) and state that no licence was found.
- **Which plan is in force:** the 2013 plan applies, and the agent saw a 4th-revision draft on the same server dated August 2026. Agent 3 is confirming whether it has taken effect.
- **Open-space ratio:** we need to confirm whether the ratio is measured against total floor area. Agent 3 is checking this too.

I'll combine all three reports into one plan once the regulations research is in.

---

## 6. Claude (agent 3 reported; all three in)

The regulations research (agent 3) is back, so all three reports are in. Two agents checked independently and their figures agree. The Bangkok planning server returned floor-area ratio 10 and open-space ratio 3 at Asok (zone P.5). The 2013 plan's legal text gives P.5 the same values: floor-area ratio 10, open-space ratio 3%.

### Regulation findings

**Which plan applies:** the **2013 Bangkok Comprehensive Plan is still in force**. The 4th revision finished its public display on 9 Nov 2026 but hasn't been enacted; that's expected in 2027. Its draft figures conflict between sources, so we ignore them.

**A detail most summaries get wrong:** the open-space ratio is measured against total floor area, not land area. So the required open space grows as you build more floor area:
- open space ≥ open-space ratio × total floor area;
- therefore the building footprint can be at most land area − open-space ratio × total floor area.

| Zone | Max floor-area ratio | Min open-space ratio (% of total floor area) |
|---|---|---|
| Y.1–Y.4 (yellow, low-density residential) | 1–3 | 40–10 |
| Y.5–Y.7 (orange, medium-density residential) | 4–5 | 7.5–6 |
| Y.8–Y.10 (brown, high-density residential) | 6–8 | 5–4 |
| P.1–P.5 (red, commercial) | 5–10 | 6–3 |
| Industrial, agricultural, conservation zones | 0.5–4 | 100–7.5 |

**Rules that will show visibly on the allowed building space:**
- **Height:** at every point, height ≤ 2 × the distance to the far edge of the road. This makes a sloping plane facing the road.
- **Road setback by road width:**
  - road under 10 m: 6 m from the road centreline;
  - road 10–20 m: one-tenth of the road width from the road edge;
  - road over 20 m: 2 m.
- **Side and rear boundaries:** 2 m, 3 m or 6 m depending on height. Buildings 23 m or taller ("high-rise" in Thai law) need 6 m from every boundary plus a 6 m fire lane around the building.
- **High-rise and large-building access:** buildings 23 m or taller, or with 10,000 m² or more of floor area, need at least 12 m of frontage on a road at least 10 m wide (18 m if floor area is over 30,000 m²).
- **Bonus floor area:** up to +20% for affordable housing, rainwater retention, or green-building certification.

**Recommended zone: Y.10** (brown, high-density residential: floor-area ratio 8, open-space ratio 4%). It's the typical condo-near-BTS/MRT case, and the rules interact well for a demo: building to the full floor-area ratio needs 32% of the land as open space under the zoning plan, against the 30% the Building Control Act requires. The building also switches to the high-rise rules at 23 m. It produces an 11-rule checklist, each rule written as a formula. P.5 (commercial) is the alternative.

**Assumptions we have to state:**
- **Floor area:** whether parking counts towards it is unconfirmed.
- **Open-space base:** two regulations disagree: one says 30% of land, the other 30% of the largest floor. I'll check both and apply the stricter.
- **Frontage and road-continuity tests:** these will be yes/no inputs the user declares.
- **One straight facing road:** the tool assumes this; corner plots are handled separately.
- **Overlays not covered:** height limits near airports and in conservation areas.

### Combined plan

| Part | Decision |
|---|---|
| Zone | **Y.10** (P.5 as fallback), with the boundary, rule values and legal links taken from the Bangkok planning server |
| Site data | Bangkok city buildings (height = floor count × about 3 m) and official road widths, downloaded once into a static PMTiles file. Overture fills buildings the city data lacks. |
| Background map | OpenFreeMap, used through MapLibre GL JS |
| App | Vite, TypeScript, React, Zustand, Terra Draw, Three.js as a custom map layer, Clipper2 and Turf, with calculations in a Web Worker |
| Rules engine | Pure functions for the checklist above, with tests in Vitest |
| Hosting | Cloudflare Pages, with no keys or live API calls |

**Before building, choose a Y.10 site** that has rail access and good building data, for example along Sukhumvit, Ratchada or Phahonyothin. I can query the planning server to list Y.10 areas near BTS/MRT stations with their sub-zone codes, so you can pick one. Then I'd set up the project and the data-download script.

Should I go ahead with Y.10, or do you prefer P.5 (commercial)?

---

## 7. User

> /before that, responses from other 2 agents

*(`/before` is not a command in this session, so it was treated as a plain request.)*

## 7. Claude

`/before` isn't a command in this session, so I've read it as a request to see what the other two agents reported. Both finished before the regulations agent, and I'd only given you summaries. Here are their full findings, lightly reformatted.

---

### Agent 1: Data sources and combinations

**Main finding:** Bangkok's City Planning Department runs a public map server. It already holds:
- the 2013 plan's zoning areas, each with its floor-area ratio, open-space ratio, setbacks and max height;
- about 2.09M building outlines with floor counts;
- road centrelines with official road widths.

The agent queried it live, and browsers can call it directly. No licence is stated.

**Findings per source**

*Bangkok City Planning map server* (`cpudgiapp.bangkok.go.th/arcgis/rest/services`):
- **Zoning:** `GI_Platform/BMAGI_Planing/MapServer/1` holds 607 zone areas.
  - Fields: `LUP_ZONE`, `LUP_SUBZON`, `LUP_FAR`, `LUP_OSR`, `LUP_F_SETB`/`S_SETB`/`R_SETB`, `LUP_MAX_HE`, `LUP_MIN_LO`, `LUP_DEST`, plus links to the legal PDFs.
  - A test point at Asok returned `พ.๕-๔`, commercial, floor-area ratio 10, open-space ratio 3.0.
  - Layer 2 holds the building-control ordinance areas. The 4th-revision draft sits under `Plan4BKK/…`, dated 2026-08-18.
- **Buildings:** `BMAGI_Basemap/MapServer/3` holds 2,091,357 outlines.
  - `BL_NSTOREY` (floor count) is filled for 840 of 855 buildings around Asok. The height fields are empty.
  - 999 is used as a placeholder floor count (e.g. Terminal 21). Surveys date from 2008–2017.
- **Roads:** `ROAD/ROAD_BMA/FeatureServer/0-2` has 11,100 road centrelines.
  - Fields: `ROAD_WIDTH` (filled for 7,760), `SURFACE_WIDTH`, `ROAD_LANE`. Road-edge and road-area shapes are in basemap layers 4 and 15.
- **Format:** Esri JSON in UTM 47N (it can return lat/long), at most 1000 records per request.
- **Licence:** none stated.
- **Caution:** this is the department's working server, with no uptime promise, and the roads layer allows editing.

*OpenStreetMap (Bangkok, counted live):*
- 304,826 buildings, about 15% of the city's count. 22,264 have a floor count (about 7%); 576 have a height.
- Only 892 roads have a width tag; 8,608 have a lane count.
- Licence: ODbL.

*OpenFreeMap:*
- No keys and no view limits.
- Uses the OpenMapTiles format. Building heights there are estimated from OSM, so they're sparse in Bangkok. Roads carry no width or lane data.

*Protomaps:*
- Buildings have heights; individual buildings appear only when zoomed in (level 15+). No road widths.
- Self-hosted, so no key is needed.

*Overture buildings:*
- ODbL. Built from OSM plus Microsoft, Google and Esri machine-detected outlines, so it's much fuller than OSM.
- Has height, floor-count and roof-height fields. How often they're filled in Bangkok wasn't measured.
- A Bangkok area can be extracted with DuckDB (release 2026-11-18.0).

*Overture roads:* has a width field, but it's probably mostly empty in Bangkok.

*Google Open Buildings v3 and 2.5D:*
- Both cover Thailand.
- Height error is about 1.5 m, but that was only tested in North America, Europe and Japan.
- Heights come as an image grid, so they'd need sampling per building offline. Licence: CC BY 4.0 or ODbL.

*Microsoft Global ML Buildings:* covers Thailand, outlines only, with no heights for Asia.

*Google Photorealistic 3D Tiles:*
- About 1,000 free uses a month, then $6 per 1,000. Needs a key and a billing account.
- No caching allowed. Bangkok coverage unconfirmed. **Ruled out.**

*Cesium:*
- Its buildings come from OSM (3 m per floor). Needs a token, and the free tier is non-commercial only. **Ruled out.**

*Terrain:* Bangkok is treated as flat, so a flat ground plane is fine.

**Ranked options**

**A. Bangkok city data downloaded once into static files + OpenFreeMap background + Overture for gaps** ⭐ Recommended
- **Pros:**
  - Official zone rules, with links to the legal texts.
  - Real road widths.
  - Dense building coverage.
  - No keys, and no live calls at demo time.
- **Cons:**
  - Licence unclear.
  - Buildings date from 2008–2017.
  - The 999 placeholder needs cleaning.
  - The download has to page through 1000-record limits.
  - Floor count is not true height.
- **Effort:** low to medium. **Demo risk:** very low.
- **Credit lines:** OSM, OpenFreeMap/OpenMapTiles, "ข้อมูล: สำนักผังเมือง กรุงเทพมหานคร", and Overture if used.

**B. Overture buildings and roads + OpenFreeMap, with the zone typed in by hand from the PDF**
- **Pros:** clear licence, a pipeline that works for any city, nearly complete outlines.
- **Cons:** heights mostly missing, no road widths, zone entered by hand.
- **Effort:** medium. **Demo risk:** very low.

**C. OpenStreetMap only + OpenFreeMap 3D style**
- **Pros:** simplest.
- **Cons:** about 15% of buildings, 7% with floor counts, almost no road widths. The live OSM query server (Overpass) hits rate limits; it timed out during the research.
- **Effort:** low. **Demo risk:** high if queried live.

**Unresolved**
- The licence for the city's layers.
- Whether the open-space ratio is measured against total floor area (the regulations agent has since confirmed it is).
- How often Overture heights are filled in Bangkok.
- Google 3D coverage of Bangkok (moot, since it's ruled out).
- How often the city data is updated, and when the 4th plan takes effect (2027).

---

### Agent 2: Tools and app flow

**Recommended stack (versions as reported from npm on 4 Dec 2026)**

| Layer | Choice | Licence | Alternative |
|---|---|---|---|
| Build | Vite 8.4 + TypeScript | MIT | — |
| Interface | React 19.3 | MIT | Svelte 5.60, Solid 2.0 |
| App state | Zustand 5.1 + derived values | MIT | Jotai, Preact signals |
| Map | maplibre-gl 6.20 + OpenFreeMap | BSD-3 | — |
| Drawing | terra-draw 1.40 + MapLibre adapter 1.5 | MIT | @watergis/maplibre-gl-terradraw (ready-made controls) |
| 3D | Three.js 0.187, hand-written MapLibre custom layer | MIT | deck.gl 9.4 (shadows are experimental), @dvt3d/maplibre-three-plugin |
| Sun study | suncalc | BSD-2 | — |
| Units | proj4 with UTM 47N | MIT | Local metre grid centred on the plot |
| Geometry | Turf 7.5 + clipper2-ts 3.0 (setback insets) | MIT / BSL | JSTS, turf.buffer |
| Building placement | straight-skeleton 3.0 (WASM) + polylabel | MIT / ISC | Own largest-rectangle search |
| Shapes to 3D | earcut + Three ExtrudeGeometry | ISC / MIT | — |
| Background processing | Comlink 4.4 | Apache-2.0 | Raw `postMessage` |
| Map data file | pmtiles 4.5 | BSD-3 | Plain GeoJSON |
| Interface components | shadcn/ui + Radix + Tailwind 4.3 | MIT | Mantine 9.9 |
| Charts | Recharts 3.11 | MIT | ECharts |
| Export | jsPDF + canvas snapshot + modern-screenshot | MIT | Print stylesheet |
| Tests | Vitest 5.1, Playwright 1.65 | MIT / Apache | — |
| Hosting | Cloudflare Pages (25 MB per file) + R2 for larger files (10 GB free, no transfer fees) | — | GitHub Pages, Netlify, Vercel |

**Rejected:**
- `maplibre-gl-draw` and `mapbox-gl-draw`: out of date, or need patching to work with MapLibre.
- `threebox`: unmaintained since 2022.
- `maplibre-gl-three`: aimed at 3D Tiles; useful only as a reference.

**How a change flows through the app**

```
INPUTS (app state, also written to the URL) → plot shape · road + width · building type · display toggles
   → [main thread] convert to metres (UTM 47N), check the shape, wait ~50 ms, keep only the latest request
   → [WORKER] Rules → Allowed space (setback per edge, height cap, road height plane)
              → Concepts ×N (podium + tower, courtyard, slab)
              → Totals and checklist (floor area = sum of floor plates, ratios, height, inside allowed space)
   → RESULTS → 3D layer · map overlays · panels and charts · PDF export
STATIC CONTEXT: data file → MapLibre extruded buildings
```

**Folder layout**
- `src/domain/` holds rules, geometry, allowed space, concepts and totals, with no screen or map code.
- `workers/` for background code, `map/` for map code, `three/` for 3D, `ui/` for the interface, `export/` for PDF.
- `tests/unit` and `tests/e2e` for tests.

**Pitfalls**
- **MapLibre v6 with Vite:** you must call `setWorkerUrl(...?worker&url)`, or map data silently fails to load in the production build.
- **Terra Draw on v6:** support is only smoke-tested. Pin exact versions.
- **Three.js sharing MapLibre's graphics:**
  - Set `autoClear=false` and call `resetState()` every frame.
  - Restore any graphics state you change, or MapLibre's labels can disappear (bug #8413).
- **Flicker where shapes overlap the ground:** lift the allowed-space shape about 2 cm. Draw translucent shapes without writing depth, after the solid ones.
- **Precision:** build meshes in local metres and place them with one transform, or detail below a metre is lost.
- **Two coordinate grids:** use UTM for rules maths and local metres for rendering, from the same origin.
- **Shape problems:** setback insets can split the plot into pieces or leave nothing. Handle the "no buildable area" case.
- **Setbacks differ per edge:** shrinking the whole plot by one distance is wrong.
- **Floor areas:** calculate them from the exact clipped shapes.
- **Export:** needs `preserveDrawingBuffer`.
- **R2 hosting:**
  - The default `r2.dev` address is rate-limited, so production needs a custom domain.
  - Allow the `range` header for cross-site requests.
  - Expect 500 ms or more latency, so keep the data file small.

**Unresolved**
- Which Bangkok rules are authoritative (since answered by the regulations agent).
- The facing road's width (answered by agent 1: official road widths).
- Height coverage.
- Whether GitHub Pages serves PMTiles reliably.
- Three.js vs deck.gl (pick Three.js if we want a sun study).
- The size of the straight-skeleton WASM file; load it only when needed.

---

These two reports and the regulations one have been combined into the plan in my previous message. The open choice is still **Y.10 (high-density residential) or P.5 (commercial)**. Once you pick, I'll list matching zone areas near BTS/MRT stations from the city's map server.

---

## 8. User

> draft a complete roadmap of this development

## 8. Claude

# Roadmap: Bangkok Feasibility Tool (48-hour build)

**Assumptions:** zone Y.10 (P.5 as fallback), the stack and data plan agreed above, and one developer working with AI agents. Hours count from when you call `start_assignment`. If you haven't called it yet, you could finish Phase 0's site choice and data checks first, because the clock can't be paused.

### Overview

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

**Order of dependencies:** data, then map and drawing, then rules engine, then allowed space, then concepts, then checklist. The interface polish and write-up notes can run alongside from Phase 3 onwards.

**Phase 0: Setup and deploy skeleton (H0–2)**
- Create the repo: Vite, React, TypeScript, Tailwind and shadcn; ESLint and Prettier, plus Vitest and Playwright; install MapLibre, pmtiles, Terra Draw, Three.js, clipper2-ts, Turf, proj4, Comlink, Zustand.
- Check every package version against npm and pin them exactly.
- Connect Cloudflare Pages so each push to `main` deploys automatically. The live link exists from hour 2.
- Add a `CLAUDE.md` rules file, and start `docs/decisions.md` and `docs/assumptions.md`.
- **Done when:** the public URL shows a full-screen MapLibre map of Bangkok using OpenFreeMap.

**Phase 1: Data pipeline (H2–7)**
1. Choose the site: query the city's zoning layer for Y.10 areas within 500 m of BTS/MRT stations; pick one with dense building data and a mix of road widths.
2. Download script: page through the 1000-record limit, request lat/long, fetch the zone, buildings within about 1.5 km, road centrelines and road areas.
3. Clean-up script: building height = floor count × 3.2 m (ground floor 4.5 m), treat 999 and 0 as missing and fall back to Overture then 2 floors, recording `height_source`; road width from `ROAD_WIDTH`, then `SURFACE_WIDTH`, then a road-type estimate, recording `width_source`; add Overture outlines only where they don't overlap city buildings; store zone rules and legal links as zone properties.
4. Build `site.pmtiles` with tippecanoe (target under 25 MB) and save `provenance.json`.
5. Spot-check 10 buildings and 5 road widths against satellite imagery or Street View.
- **Done when:** the map shows the site's buildings in 3D at realistic heights, the zone boundary is highlighted, and credits are visible.

**Phase 2: Map, drawing and road picking (H7–13)**
- Context layers: extruded buildings coloured by `height_source`, roads labelled with width, tinted zone boundary.
- Drawing with Terra Draw: draw and edit polygons, block self-crossing shapes, snap, set min and max plot area.
- Live readout: area in m² and rai, perimeter, number of corners.
- Facing road: match each edge to the nearest city road within about 20 m; default frontage is the edge nearest the widest road, user can click any edge; width auto-fills with an override; detect corner plots.
- Zone check banner if the plot is outside Y.10; building type selector; state in Zustand and the URL; three preset plots.
- **Done when:** any shape can be drawn and edited live, and road, width and zone status update without a reload.

**Phase 3: Rules engine and allowed space (H13–21)**
- Rules engine in `domain/rules/` as pure functions, built test-first. Each rule has an ID, formula, inputs, limit, source clause and the shape it produces.
- Rules covered: floor-area ratio 8 plus up to 20% bonus; open-space ratio 4% of total floor area with half planted; Building Control Act open space 30% / 10% of land (check both regulations, apply the stricter); height ≤ 2 × distance to the far road edge; road setback by road width; side and rear setbacks by height; the high-rise switch at 23 m or 10,000 m²; use gates; floor-area ratio cap of 10 for high-rises.
- Circular dependency (setbacks depend on height): check low-rise and high-rise cases and take whichever allows more floor area.
- Allowed space in `domain/envelope/` in the worker: convert to metres, inset each edge by its own setback with Clipper2, apply height limits, output the 3D shape, footprint and one shape per rule; handle split or vanished insets.
- Three.js custom layer shows the allowed space, setback strips and height plane; rule toggles reshape it live, and hovering a rule highlights its shape.
- Tests on fixed reference plots with hand-calculated values, plus random tests that the allowed space stays inside the plot.
- **Done when:** the allowed space follows the real plot outline, and each rule's effect can be shown on its own.

**Phase 4: Concepts and checklist (H21–29)**
- Generators: podium + tower; slab / bar; courtyard / perimeter block.
- Fit by adding floors until floor-area ratio, open-space ratio or height would be broken; report which limit stopped it.
- Consistency: total floor area = sum of exact clipped floor plates; floor-area ratio = total ÷ land; open space = land − footprint; round only for display; a unit test recomputes every reported number.
- Checklist per concept: one row per rule with pass / fail / not applicable, actual vs limit, margin, formula and clause; user-declared rules get yes/no toggles.
- Totals panel with land area, total floor area, sellable estimate (efficiency stated as an assumption), floors, height, footprint, open space, permeable area.
- **Done when:** at least 2 concepts fit and pass, and shrinking the road width to 8 m turns specific checks red.

**Phase 5: Interface polish and client features (H29–35)**
- Layout: inputs on the left, 3D map in the centre, rules / concepts / checklist on the right, comparison strip at the bottom.
- Concept comparison cards with thumbnails and stacked floor-area charts; camera presets; optional sun study.
- PDF report; tooltips with formula and clause on every number; "Assumptions & data sources" drawer.
- Loading, empty and error states, keyboard shortcuts, Thai/English zone labels, tablet-friendly layout.
- **Done when:** it is ready to show on a client call.

**Phase 6: Break-testing and performance (H35–41)**
- Bad inputs: self-crossing shapes, duplicate corners, zero area, 2 m slivers, plots over 50,000 m², 200+ corners, plots across roads or buildings or outside the zone, road width 0 or 200 m, rapid dragging, no buildable area, corner plots, switching type mid-drag, back/forward and broken URL state.
- Targets: recalculation under 30 ms in the worker, 60 fps panning, initial load under 3 s and under 1.5 MB gzipped JavaScript, tested in Safari, Firefox and Chrome on a mid-range laptop.
- Error boundary and Cloudflare Web Analytics.
- **Done when:** every case works or fails with a clear message, and end-to-end tests run in CI.

**Phase 7: Write-up and submission (H41–46)**
The submission guidelines require the write-up to be written by you. I can collect facts, numbers and links for you to write from.
1. Live link, checked in a private browser window.
2. Public GitHub repo with a README.
3. One-pager with the four required headings.
4. 2–3 raw first-session transcripts, with a note on what the AI missed (the OpenStreetMap-only first recommendation; open-space ratio measured against total floor area; the two regulations disagreeing on the 30% base).
5. Setup answers. 6. Best project. 7. About you.
Publish as a public Google Doc or Notion page, test every link without signing in, then call `submit_application`.

**Buffer (H46–48):** fix whatever surfaced, resubmit (the latest counts), stop changing things 30 minutes before the deadline.

### Risks and mitigations

| Risk | Mitigation |
|---|---|
| The city's server is down or slow | Download early and commit the data file; nothing calls the server at runtime |
| The city data licence isn't stated | Credit the source prominently and record it as an open question |
| Terra Draw or Three.js breaks on MapLibre v6 | Pin versions; fall back to MapLibre v5 if needed by H9 |
| Floor count × height per floor is inaccurate | Show estimated heights visibly; let the user override heights next to the plot |
| The allowed-space geometry fails on strange shapes | Clipper2 with integer coordinates, random tests, and a clear "no buildable area" result |
| Running out of time | Use the cut list |

### Cut list (drop in this order)
1. Sun study and shadows. 2. Courtyard concept (keep 2). 3. PDF export (keep a PNG snapshot). 4. Bonus floor-area inputs. 5. Corner-plot handling.

**Never cut:** drawing any plot shape, rule-driven allowed space with visible rule toggles, at least 2 concepts, the checklist, consistent floor areas, the 3D site context, live updates, and the public link.

### Ways to use agents in parallel
- **Phase 1:** while the data downloads, one agent writes the rules engine tests from the regulations research.
- **Phases 3–4:** one agent builds geometry and concepts in `domain/`, another builds the interface panels against agreed types.
- **Phase 6:** an agent reviews code for bugs, and another acts as a "judge" trying to break the live URL.

Should I save this as `ROADMAP.md` in a new project folder and start Phase 0? The zone choice, Y.10 or P.5, is still yours.

---

## 9. User

> in a roadmap.md

## 9. Claude

*[Created `/Users/jayesh/bangkok-feasibility/roadmap.md` containing the roadmap above, plus a stack and data summary at the top, the 11 Y.10 checklist rules as a formula table with legal clauses, and an open-questions list.]*

I've saved the roadmap to `bangkok-feasibility/roadmap.md`, in a new project folder I created since none existed yet.

It has the plan from before, plus three additions:
- **A summary at the top** of the chosen tools and the data sources.
- **The 11 Y.10 checklist rules as a table**, each with its formula and legal clause.
- **An "open questions and assumptions" list at the end.** You can use it as the starting point for the "What's still wrong" section of the write-up.

The zone is still marked Y.10, with P.5 as the fallback. Once you confirm one, I'll start Phase 0 (project setup and deploying a blank map). If you haven't called `start_assignment` yet, I could pick the Y.10 site from the city's zoning server before the 48-hour clock starts.

---

*End of the requested range. Later messages (deadline question, transcript requests) are not included.*
