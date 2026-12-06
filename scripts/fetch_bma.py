"""Download Y.10-6 site data from the BMA City Planning ArcGIS server into public/data/.

Run: python3 scripts/fetch_bma.py
"""

import json
import math
import os
import urllib.parse
import urllib.request
from datetime import date

BASE = "https://cpudgiapp.bangkok.go.th/arcgis/rest/services"
ZONE_LAYER = f"{BASE}/GI_Platform/BMAGI_Planing/MapServer/1"
BLDG_LAYER = f"{BASE}/GI_Platform/BMAGI_Basemap/MapServer/3"
ROAD_LAYERS = [f"{BASE}/ROAD/ROAD_BMA/FeatureServer/{i}" for i in (0, 1, 2)]

# Sukhumvit Soi 11-21 (Y.10-6), between BTS Nana and Asok.
CENTER = (100.5553, 13.7364)
RADIUS_M = 900
OUT = os.path.join(os.path.dirname(__file__), "..", "public", "data")


def bbox(center, r):
    dlat = r / 111_320
    dlon = r / (111_320 * math.cos(math.radians(center[1])))
    return f"{center[0]-dlon},{center[1]-dlat},{center[0]+dlon},{center[1]+dlat}"


def query(layer, where="1=1", fields="*", geom=None):
    feats, offset = [], 0
    while True:
        params = {
            "where": where,
            "outFields": fields,
            "outSR": 4326,
            "geometryPrecision": 7,
            "f": "geojson",
            "resultOffset": offset,
            "resultRecordCount": 1000,
        }
        if geom:
            params.update(
                geometry=geom,
                geometryType="esriGeometryEnvelope",
                inSR=4326,
                spatialRel="esriSpatialRelIntersects",
            )
        url = f"{layer}/query?{urllib.parse.urlencode(params)}"
        with urllib.request.urlopen(url, timeout=120) as r:
            data = json.load(r)
        page = data.get("features", [])
        feats += page
        if len(page) < 1000:
            return feats
        offset += 1000


def num(v):
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return v if 0 < v < 900 else None


def main():
    os.makedirs(OUT, exist_ok=True)
    env = bbox(CENTER, RADIUS_M)

    zones = query(ZONE_LAYER, "LUP_SUBZON='ย.๑๐-๖'", "LUP_ZONE,LUP_SUBZON,LUP_FAR,LUP_OSR,LUP_DEST,LAW_URL")
    nearby_zones = query(ZONE_LAYER, "1=1", "LUP_ZONE,LUP_SUBZON,LUP_FAR,LUP_OSR", env)

    raw_b = query(BLDG_LAYER, "1=1", "OBJECTID,BL_NSTOREY,BL_HEIGHT,BL_NAME,UPDATE_YEAR", env)
    buildings, src_count = [], {"storeys": 0, "height": 0, "default": 0}
    for f in raw_b:
        p = f.get("properties") or {}
        storeys, height = num(p.get("BL_NSTOREY")), num(p.get("BL_HEIGHT"))
        if storeys:
            h, src = 4.5 + (storeys - 1) * 3.2, "storeys"
        elif height:
            h, src = height, "height"
        else:
            h, src = 4.5 + 3.2, "default"
        src_count[src] += 1
        buildings.append({
            "type": "Feature",
            "geometry": f["geometry"],
            "properties": {"h": round(h, 1), "storeys": storeys, "src": src, "name": p.get("BL_NAME") or ""},
        })

    roads, wsrc = [], {"ROAD_WIDTH": 0, "SURFACE_WIDTH": 0, "estimate": 0}
    for layer in ROAD_LAYERS:
        for f in query(layer, "1=1", "ROAD_NAME,ROAD_WIDTH,SURFACE_WIDTH,ROAD_TYPE_1", env):
            p = f.get("properties") or {}
            w, src = num(p.get("ROAD_WIDTH")), "ROAD_WIDTH"
            if not w:
                w, src = num(p.get("SURFACE_WIDTH")), "SURFACE_WIDTH"
            if not w:
                w, src = 6.0, "estimate"
            wsrc[src] += 1
            roads.append({
                "type": "Feature",
                "geometry": f["geometry"],
                "properties": {"name": p.get("ROAD_NAME") or "", "w": round(w, 1), "src": src},
            })

    def dump(name, feats):
        with open(os.path.join(OUT, name), "w") as fh:
            json.dump({"type": "FeatureCollection", "features": feats}, fh, ensure_ascii=False, separators=(",", ":"))

    dump("zone.geojson", zones)
    dump("zones-nearby.geojson", nearby_zones)
    dump("buildings.geojson", buildings)
    dump("roads.geojson", roads)
    with open(os.path.join(OUT, "provenance.json"), "w") as fh:
        json.dump({
            "source": "Bangkok Metropolitan Administration, City Planning Department (cpudgiapp.bangkok.go.th)",
            "fetched": date.today().isoformat(),
            "center": CENTER,
            "radius_m": RADIUS_M,
            "counts": {"zones": len(zones), "buildings": len(buildings), "roads": len(roads)},
            "height_source": src_count,
            "width_source": wsrc,
        }, fh, ensure_ascii=False, indent=2)
    print(len(zones), len(nearby_zones), len(buildings), len(roads), src_count, wsrc)


if __name__ == "__main__":
    main()
