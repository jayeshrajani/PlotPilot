# Data sources and APIs

PlotPilot uses only public sources. None of them needs an API key, account or token.

## At runtime (in the browser)

| Source | URL | What it provides | Access |
|---|---|---|---|
| Static site data | `public/data/*.geojson`, `public/data/provenance.json` (served by the app itself) | Zone, buildings, roads, provenance | Bundled with the app |
| OpenFreeMap | `https://tiles.openfreemap.org/styles/positron` (+ the tiles, fonts and sprites it references) | Base map (vector tiles) | Public, free, no key. Map data © OpenStreetMap contributors (ODbL) |

The app makes no other network calls. It never calls the BMA server from the browser.

## Data pipeline (`npm run data`)

`scripts/fetch_bma.py` (Python standard library only) queries the public ArcGIS REST server of the Bangkok Metropolitan Administration, City Planning Department:

**Base URL:** `https://cpudgiapp.bangkok.go.th/arcgis/rest/services` (ArcGIS Server 11.5)

| Layer | Endpoint | Fields used | Output |
|---|---|---|---|
| Land-use plan zones (แผนผังข้อกำหนดการใช้ประโยชน์ที่ดิน) | `GI_Platform/BMAGI_Planing/MapServer/1` | `LUP_ZONE`, `LUP_SUBZON`, `LUP_FAR`, `LUP_OSR`, `LUP_DEST`, `LAW_URL` | `zone.geojson` (Y.10-6), `zones-nearby.geojson` |
| Buildings (อาคาร) | `GI_Platform/BMAGI_Basemap/MapServer/3` | `BL_NSTOREY`, `BL_HEIGHT`, `BL_NAME` | `buildings.geojson` |
| Roads (ถนน), Public Works / district office / other agencies | `ROAD/ROAD_BMA/FeatureServer/0`, `/1`, `/2` | `ROAD_NAME`, `ROAD_WIDTH`, `SURFACE_WIDTH` | `roads.geojson` |

Query parameters: `f=geojson`, `outSR=4326`, envelope filter for a 900 m box around 100.5553 E, 13.7364 N, paging with `resultOffset` / `resultRecordCount=1000` (server `maxRecordCount` is 1000). All three layers allow anonymous `Query`. Data credit: **ข้อมูล: สำนักผังเมือง กรุงเทพมหานคร**. The BMA does not state a data licence.

### Other layers on the same server (public, not used yet)

- `GI_Platform/BMAGI_Planing/MapServer`: comprehensive plan (0), building-control ordinance areas (2), transport network and projects (3–5), open-space plans (6–8), utility, treatment and flood-drainage projects (9–12).
- `GI_Platform/BMAGI_Basemap/MapServer`: landmarks (0), rail and BTS/MRT stations (1–2), road edges and centre lines (4, 6), expressways and elevated roads (7–8, 13–14), rail lines (9–10), waterways (11, 16), district and sub-district boundaries (12, 17–18).
- `GI_Platform/BMAGI_Planing_2024`, `BMAGI_Basemap_2562`, `BMAGI_Basemap_2564`, `BMAGI_Thematic`: other editions and thematic maps.
- `Plan4BKK/*`: draft of the 4th Bangkok Comprehensive Plan (public-hearing versions, including the 90-day notice of 2026-08-18).

Folders such as `BMA3D`, `BMA_Parcel` and `DOL` list no public services.

## Hard-coded reference data

- BTS Nana and BTS Asok coordinates in `src/domain/site.ts`.
- Rule values and legal sources (Bangkok Comprehensive Plan 2013 / MR56, BB44, Ministerial Regulations 33 and 55) in `src/domain/rules.ts`.

## Packages

npm dependencies resolve from the public registry `https://registry.npmjs.org/` (`.npmrc`, `package-lock.json`). Versions are pinned exactly in `package.json`.
