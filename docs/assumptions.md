# Assumptions and open questions

One line each. "Open" marks questions not resolved; the tool's current behaviour is stated so results can be read correctly.

## Regulations

- The Bangkok Comprehensive Plan B.E. 2556 (2013, MR56) is in force; the 4th revision is expected around 2027 and not enacted. Open: re-check before relying on results.
- Y.10-6 values come from the BMA zoning layer: FAR 8 (`LUP_FAR`), OSR 4% of GFA (`LUP_OSR`), cross-checked against MR56 cl. 17.
- FAR bonus (MR56 cl. 57) is a user-declared fraction capped at 20%; the qualifying measures are not checked.
- Open space under BB44 is 30% of land (residential, incl. mixed use) or 10% (hotel, office, retail); MR55 measures against the largest floor. Both are checked and the stricter applies.
- High-rise = height ≥ 23 m; large building = GFA ≥ 10,000 m². Either triggers rules 8, 9 and 11 and 6 m setbacks.
- Low-rise schemes are capped at 9,999 m² GFA so they stay outside the large-building rules.
- Road setback applies when H > 8 m or more than 2 storeys (BB44 cl. 50).
- High-rise concepts are only generated when frontage ≥ 12 m on a road ≥ 10 m (rule 8); GFA is capped at 30,000 m² when the widest road is under 18 m.
- Use gates (rule 10): hotel rooms = GFA × efficiency ÷ 36 m²; mixed-use retail area = ground floor; the station test uses distance from the plot centre to approximate station centres, not walking distance.
- Permeable area (rule 3) is user-declared (default: declared yes); the tool does not design landscape.
- Open: whether parking counts towards GFA is unconfirmed; MR33 includes balconies and excludes roof decks. The tool does not separate any of these.
- Open: road continuity and the 200 m distance condition (MR56 cl. 36) are not modelled; the roadmap planned them as yes/no declarations.
- Open: a road-width rule for buildings of 2,000–10,000 m² is unverified and not implemented.
- Not covered: airport height limits, conservation areas (Rattanakosin 16 m, riverside), open-space overlays, EIA thresholds, parking ratios.

## Geometry

- The plot edge facing a road is the road boundary; setbacks and the height plane are measured from that edge, not the road centreline. Road widening lines are not modelled.
- Height plane H ≤ 2·(s + W) is applied per road edge as an inset of max(setback, z/2 − W); with several road edges every plane applies.
- Corner plots are treated as several independent road edges; the MR55 cl. 45–46 corner provisions are not applied.
- The envelope is sliced every 3 m and each slice uses the inset at its top height (conservative by up to one slice).
- Low-rise envelope uses the 3 m side setback (H > 9 m case) at all heights; the checklist uses 2 m when the final building is ≤ 9 m.
- The high-rise fire lane is modelled as a 6 m inset from every plot edge.
- Envelope height is capped at 240 m; concepts stop at 70 floors.
- Floor heights: ground floor 4.5 m; upper floors 3.2 m (condo, apartment), 3.3 m (hotel), 3.5 m (mixed), 4.0 m (office), 4.5 m (retail).
- Ground plate is the envelope at 4.5 m, shrunk about its centroid until the open-space rules (2, 4) are met for the GFA cap.
- Podium + tower: podium 2 floors (low-rise) or 4 (high-rise); tower plate = 50% of the podium, clamped to 250–1,600 m².
- Slab depth = road setback + 16 m (20 m office) + 6 m for high-rise, along the widest road edge (longest on ties).
- Courtyard: 12 m deep ring; dropped when the inner court would be under 100 m².
- A floor is not added when its plate is below min(150 m², 30% of the ground plate).
- Plot validation: 3–300 corners, 100–60,000 m², no crossing edges, no corners closer than 5 cm.
- Sellable area = GFA × efficiency (65–75% by type); stated as an assumption, not a design.

## Data

- BMA data surveyed 2008–2017; towers built since may be missing or shown at old heights. Fetched 2026-12-06.
- Building height = 4.5 m + 3.2 m × (storeys − 1); values ≤ 0 or ≥ 900 (incl. the 999 placeholder) are missing.
- 213 of 5,239 buildings have no valid floor count and are assumed 2 floors (7.7 m), drawn lighter.
- Road width = `ROAD_WIDTH` (right of way, 39 segments), else `SURFACE_WIDTH` (9 segments), else 6 m (0 segments).
- The BMA road layer lacks many small sois; users set road edges and widths manually.
- Road detection: an edge matches a road segment when its midpoint is within W/2 + 20 m of the centreline and the angle is under 35°; the widest match wins.
- With no match, the edge nearest any road (within 80 m) is assumed to be frontage, otherwise a 6 m "unmapped soi"; both are labelled "assumed".
- Zone membership uses the average of the plot corners, not the true centroid.
- Existing buildings whose outline centre lies inside the plot are hidden (assumed demolished).
- Station positions are approximate platform centres (BTS Nana, Asok, Phloen Chit; MRT Sukhumvit).
- Open: the BMA data licence is not stated; data is credited "ข้อมูล: สำนักผังเมือง กรุงเทพมหานคร".
- Open: the planned spot-check of 10 buildings and 5 road widths against imagery is not recorded.

## Product

- Users are developers or architects testing massing on one plot at a time; output is a feasibility study, not a permit drawing.
- Concepts are envelopes filled with floor plates: no cores, structure, parking or unit layouts.
- Each concept shows the regime (low-rise or high-rise) with more GFA, even if the other would pass more checks.
- Only one zone is implemented; plots outside Y.10-6 are computed with Y.10 rules and flagged "hypothetical".
- Shared links restore the state; editing uses `replaceState`, so browser back does not step through edits.
- Export is a PNG of the current map view; no PDF report.
- Open: no measured performance target yet on low-end laptops for plots near the 300-corner limit (recalc runs on the main thread).
