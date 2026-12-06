# General Machines Application Submission

## 1. Live Link

**PlotPilot:** https://plotpilot-sigma.vercel.app

PlotPilot is a browser-based feasibility tool for the Bangkok Y.10-6 zone around Sukhumvit Soi 2-12.

## 2. Repository

**GitHub repository:** https://github.com/jayeshrajani/PlotPilot

Setup and architecture documentation is in the repository's [README](https://github.com/jayeshrajani/PlotPilot/blob/main/README.md), and data provenance is documented in [DATASOURCES.md](https://github.com/jayeshrajani/PlotPilot/blob/main/DATASOURCES.md).

## 3. One-Pager

### What you understood

The task is to build a useful feasibility study, not a permit-drawing or a general map. A judge should be able to draw or edit a Bangkok plot, see its real surrounding context, receive the applicable rules, understand the legal volume available to the building, compare at least two massing concepts, and identify exactly which rules pass or fail.

I chose Y.10-6 around Sukhumvit Soi 2-12 because it exercises the full problem: dense nearby buildings, a mix of narrow sois and wider roads, BTS proximity, a high FAR of 8, open-space requirements, height-plane constraints, setbacks and high-rise rules.

The strongest implementation is one that keeps geometry, rules and floor areas consistent. It must not let the interface, concept generator or checklist use separate approximations. It must also state where data or regulation is uncertain instead of presenting a guess as a fact.

### What you did, and why

PlotPilot is a client-side React and TypeScript application with a MapLibre 3D site context. The map shows a static extract of official BMA zone, building and road data around the selected area. It supports click-to-draw plots, corner dragging, midpoint insertion, corner deletion, road-edge selection and road-width overrides.

The analysis pipeline:

1. Converts the plot to local UTM 47N metres.
2. Detects or lets the user declare facing road edges.
3. Computes the buildable envelope for low-rise and high-rise regimes.
4. Generates podium-and-tower, slab and courtyard concepts.
5. Recomputes every rule against the final geometry.
6. Reports consistent GFA, FAR, footprint, open space and pass/fail values.

The app includes live recalculation, a rule checklist, concept comparison, camera presets, URL state sharing and PNG export. It also documents assumptions and open regulatory questions in the interface and repository.

### Technical decisions, and why

**Stack:** Vite, React 19, TypeScript 7, Zustand and Tailwind for a small, fast client application. I used MapLibre GL JS with OpenFreeMap's positron base map. These choices avoid API keys and keep the public demo usable without credentials.

**Data:** I used the Bangkok Metropolitan Administration's public ArcGIS REST services rather than OSM-only data. The BMA extract supplies the Y.10-6 zone polygon, surveyed building storeys and road widths. The app bundles the data as static GeoJSON, with no BMA calls at runtime. OpenFreeMap supplies the surrounding base map, and OpenStreetMap remains the underlying map contributor.

**Geometry:** The plot is projected around a fixed Bangkok-centre origin. Setbacks are computed as exact edge segments and "capsules" subtracted from the plot. This is more reliable on L-shaped and irregular plots than shrinking a rectangular bounding box. The height plane is converted into a height-dependent inset, and the allowed space is represented as conservative 3-metre slices. Low-rise and high-rise circularity is handled by computing both regimes and choosing the concept result with the greater GFA.

**Rules:** I treat the rule table in `src/domain/rules.ts` as the source of truth. The checklist independently re-measures final geometry instead of trusting each concept generator's limits.

**Concepts:** Three concept strategies were implemented: podium and tower, slab along the frontage, and courtyard ring. They stop at FAR, open-space, height or high-rise constraints and report the limit that stopped each one.

**Floor areas:** GFA is the sum of exact clipped floor plates. Footprint is the union of those plates, and open space is land area minus footprint. The UI rounds only display values.

**Performance:** Recalculation uses one memoized in-browser pipeline, and the full typical run is small enough to remain responsive on the main thread. Complex plot dragging is throttled to one update per animation frame. There is no worker, WebAssembly or serialised geometry in the current implementation, keeping debugging and correctness simple.

**Rejected alternatives:** PMTiles was unnecessary for this roughly 1.7 MB static extract. Three.js was replaced by native MapLibre fill-extrusion layers. Terra Draw was replaced with a small purpose-built editor. A PDF report was cut in favour of PNG export.

### What's still wrong, and what you'd do next

The tool is a massing feasibility study, not a permit determination. It does not model parking ratios, EIA thresholds, airport or conservation height restrictions, road-widening lines, corner-plot provisions under MR55, or every parking, balcony and roof-deck GFA interpretation.

The BMA building extract has estimated heights for older or missing storey records, and road coverage misses many small sois. Recent towers may be absent or represented by outdated heights. The app makes these limits visible and lets the user override frontage and width.

Before production use, I would add a regulator-authenticated assumptions and citation workflow, a PDF report, Playwright end-to-end coverage in CI, an actual worker for complex 300-corner plots, measured browser-performance budgets and cross-browser testing. I would also verify the 2013 plan's current status, site spot-checks, road widths and the exact open-space and GFA interpretations with a Thai planning or building-control professional.

## 4. Transcripts

The research and planning transcript is recreated in the Markdown file [transcript-research-session.md](https://github.com/jayeshrajani/PlotPilot/blob/main/transcript-research-session.md). It is not a raw, unedited export. I do not have public links to the original session transcripts, and I apologize for not being able to provide those links.

**Note:** My first AI research recommendation proposed OSM-first data and estimated road widths. Research found the Bangkok Metropolitan Administration's public GIS server, which provided official zone properties, building storeys and actual road-width fields. That changed the plan from estimate-based OSM data to a static BMA extract.

Another issue was the open-space interpretation: the original plan treated it only as a land-area ratio. The tool now distinguishes the MR56 4% of GFA rule and the BB44/MR55 open-space interpretations. The result applies the stricter rule and records the assumptions.

## 5. Setup

**Tools, models and agents:** I use GitHub Copilot in VS Code, usually with Opus 5.5, alongside Git, GitHub CLI, Node.js, npm, Python 3, Vite and Vitest. I use coding and research agents for implementation, independent research, test running and review.

**How I run them:** I work in VS Code with repository guidance such as `CLAUDE.md`, exact package pins and domain-layer tests. For this assignment I used parallel research for data sources, tooling and Bangkok regulations, then used AI assistance during implementation and validation. My workflow is to inspect the repository, make focused changes, and verify them with tests and builds.

**Monthly usage:** I use more than 100,000 (1,00,000) GitHub Copilot credits per month.

**Most ambitious AI-built project:** RootCause. It is an evidence-driven agricultural investigation system that combines crop-photo analysis, weather, satellite-style evidence, Tavily retrieval and NVIDIA Nemotron reasoning on Nebius Token Factory. It also separates observations, hypotheses and recommendations behind structured output and deterministic guardrails.

**Where the AI broke:** In the early PlotPilot research, AI recommended relying on OpenStreetMap and estimating road widths, and suggested the zone boundary might need to be drawn manually. That was incomplete: research into the Bangkok Metropolitan Administration's public GIS services found zoning, building-storey and road-width data. I changed the data plan to use that official source and kept user overrides for roads that the city layer misses. This was a useful reminder that a confident AI answer is a starting hypothesis, not a verified source.

**How I get up to speed:** I begin by reading the assignment and existing repository, locating the external domain facts and separating them from implementation assumptions. I convert those facts into a small source-of-truth table or code module, record unresolved questions, build the smallest working vertical slice and add tests around measurable behaviour. For unfamiliar Bangkok regulations, I used official city GIS data and legal clauses, then marked low-confidence interpretations explicitly.

**3D, vision, diffusion, local or open-source models:** I do not have professional 3D-modelling experience. I have basic experience with 3D games, which are available through my GitHub and portfolio. In PlotPilot, I used MapLibre's 3D rendering for building context and massing rather than building custom 3D models.

## 6. Best Project

**Project:** https://github.com/jayeshrajani/RootCause-Hackathon

**Live project:** https://rootcause-web-lp7bmse7yq-el.a.run.app

I owned RootCause end to end: product definition, AI-provider research, system architecture, evidence rules, provider integration, structured output, deterministic guardrails, source retrieval, frontend-to-backend flow, deployment and the evidence/provenance experience. The project gathers crop observations, weather and other evidence, uses Tavily to retrieve approved agricultural guidance, reconciles that evidence with NVIDIA Nemotron models through Nebius Token Factory, asks one separating follow-up question and keeps scores and safety decisions separate from model reasoning.

## 7. About You

I am Jayesh Rajani, a Bengaluru-based developer interested in practical tools that combine engineering, data and AI. I build complete applications and enjoy turning ambiguous real-world rules into interactive, inspectable software.

- **Resume:** https://drive.google.com/file/d/1XI5BjiVA_I-eGQF2B8EgKPSPSNI7OuJn/view?usp=sharing
- **LinkedIn:** https://www.linkedin.com/in/jayesh-rajani/
- **GitHub:** https://github.com/jayeshrajani
- **Portfolio or personal site:** https://jayeshrajani.vercel.app
