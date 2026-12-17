"""Build markers.json from LeonidaPedia's map-layers + collectibles downloads.

Run: python3 build_markers.py <map-layers dir> <collectibles dir>
Source: https://leonidapedia.wiki/downloads/ (game files, build 1.0.2.1).
"""
import json, sys, collections

layers, coll = sys.argv[1], sys.argv[2]
rows = lambda path: [json.loads(l) for l in open(path, encoding="utf8") if l.strip()]

ACTIVITY = {"random_event": "Random event", "mission": "Story mission", "side_mission": "Side mission",
            "activity": "Side activity", "discovery": "Discovery", "secret": "Secret",
            "compound": "Gang compound", "other": "Other activity"}
OBJECTS = {"safe": "Safe", "atm": "ATM", "arcade_machine": "Arcade machine"}
out = []

def where(r):
    return ", ".join(p for p in (r.get("near"), r.get("county")) if p)

skipped = collections.Counter()

def add(id_, name, cat, x, y, desc="", page=None):
    if x is None or y is None:
        skipped[cat] += 1
        return
    out.append({"id": id_, "name": name, "category": cat, "x": round(x, 1), "y": round(y, 1),
                "description": desc, **({"page": page} if page else {})})

for r in rows(f"{layers}/map_activities.jsonl"):
    add(r["id"], r["name"], ACTIVITY.get(r["kind"], "Other activity"), r["x"], r["y"], where(r))

for r in rows(f"{layers}/map_shops.jsonl"):
    add(r["id"], r["name"], "Shop: " + (r.get("shop_type") or "Other"), r["x"], r["y"],
        "; ".join(x for x in (where(r), ", ".join(r.get("stock_categories") or [])[:200]) if x))

for r in rows(f"{layers}/map_objects.jsonl"):
    if r["kind"] in OBJECTS:
        add(r["id"], r["name"], OBJECTS[r["kind"]], r["x"], r["y"], where(r))

# Kenton's treasures: the game script names one point per wreck/dive site, not per item.
sites = collections.OrderedDict()
for r in rows(f"{coll}/placements.jsonl"):
    for ref in r["code_refs"]:
        for c in ref.get("coords_in_function") or []:
            sites.setdefault(r["set"], {"xy": c[:2], "items": set()})["items"].add(r["name"])
for s, v in sites.items():
    add("kenton:" + s, s, "Kenton's treasure site", v["xy"][0], v["xy"][1],
        f"Dive site with {len(v['items'])} treasures: " + ", ".join(sorted(v["items"])))

ids = [m["id"] for m in out]
assert len(ids) == len(set(ids)), "duplicate marker ids"
assert all(-14336 <= m["x"] <= 7168 and -11264 <= m["y"] <= 13312 for m in out), "marker outside map"
json.dump(out, open("markers.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(out), "markers; skipped (no position):", dict(skipped))
for c, n in sorted(collections.Counter(m["category"] for m in out).items()): print(f"  {n:5}  {c}")
