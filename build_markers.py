"""Build markers.json: map-placeable items for the "A Long Road" (100% completion) trophy.

Run: python3 build_markers.py <map-layers dir> <collectibles dir>
Source: https://leonidapedia.wiki/downloads/ (game files, build 1.0.2.1).
Checklist: psnprofiles.com GTA VI trophy guide, "A Long Road" section.
"""
import json, sys, collections

layers, coll = sys.argv[1], sys.argv[2]
rows = lambda path: [json.loads(l) for l in open(path, encoding="utf8") if l.strip()]
out, seen_spot = [], set()

def where(r):
    return ", ".join(p for p in (r.get("near"), r.get("county")) if p)

def add(id_, name, cat, x, y, desc="", dedupe=False):
    if x is None or y is None:
        return
    if dedupe:  # several script starts at one venue -> one marker
        spot = (cat, round(x / 25), round(y / 25))
        if spot in seen_spot:
            return
        seen_spot.add(spot)
    out.append({"id": id_, "name": name, "category": cat, "x": round(x, 1), "y": round(y, 1), "description": desc})

# 100% list -> which activity starts count
for r in rows(f"{layers}/map_activities.jsonl"):
    n = r["name"]
    if r["kind"] == "compound":
        add(r["id"], n.replace("Compound ", "").replace("Front ", "Front: "), "Gang operation (39/39)", r["x"], r["y"],
            where(r) + (" — also Let's Go Bowling trophy (Hit Kingpin Bowling)." if "Bowling" in n else ""))
    elif r["kind"] == "side_mission":
        add(r["id"], n.replace("Mission script: ", ""), "Side mission (optional tasks)", r["x"], r["y"], where(r), dedupe=True)
    elif n.startswith("Drone Race"):
        add(r["id"], "Top Fun drone trial", "Drone trial (42/42)", r["x"], r["y"], where(r), dedupe=True)
    elif n.startswith("Shooting Range"):
        add(r["id"], "Shooting range", "Shooting range (42/42 golds)", r["x"], r["y"], where(r), dedupe=True)
    elif n.startswith("Minigolf"):
        add(r["id"], "Mini golf", "Mini golf (2/3)", r["x"], r["y"], where(r), dedupe=True)
    elif "Lucia Tutorial Meditation" in n:
        add(r["id"], "Meditation spot", "Meditation spot (Positive Mental Attitude)", r["x"], r["y"], where(r), dedupe=True)
    elif n == "Showroom Contact":
        add(r["id"], "Vehicle showroom", "Vehicle showroom (Capital Offense)", r["x"], r["y"], where(r), dedupe=True)
    elif n == "Hunter Contact":
        add(r["id"], "Bret (hunting contact)", "Trophy spot", r["x"], r["y"], "Fair Game: hunt a unique animal for Bret. " + where(r))

# Single-place trophies, pinned at the game's own place labels.
LABELS = {"VCIA": "Catch Me If You Can: steal a passenger plane at VCIA.",
          "Mile Zero Air Station": "Challenging Tank: steal a Rhino here and take out enemies.",
          "Ocean Beach": "In the Beginning: Apple Martini at the Ocean View Rooftop Bar, Ocean Beach (pin is the district, not the bar)."}
for l in json.load(open(f"{layers}/map.json", encoding="utf8"))["labels"]:
    if l["name"] in LABELS:
        add("label:" + l["name"], l["name"], "Trophy spot", l["x"], l["y"], LABELS.pop(l["name"]))

SHOPS = {"Bank": "Bank job (22/22)", "Loan": "Payday loan (7/7)",
         "Convenience": "Stick-up store (50/91)", "Liquor": "Stick-up store (50/91)",
         "Jewelry": "Jewelry store (Sneakthief)", "JewelryPawn": "Jewelry store (Sneakthief)",
         "Gym": "Gym (Personal Best)"}
for r in rows(f"{layers}/map_shops.jsonl"):
    if r.get("shop_type") in SHOPS:
        add(r["id"], r["name"], SHOPS[r["shop_type"]], r["x"], r["y"], where(r))

OBJECTS = {"basketball_hoop": "Basketball hoop (90/100)", "pool_table": "Pool table (5/7 opponents)",
           "arcade_machine": "Arcade machine (video games 4/4)"}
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
    add("kenton:" + s, s, "Kenton set (5/7)", v["xy"][0], v["xy"][1],
        f"Dive site with {len(v['items'])} treasures: " + ", ".join(sorted(v["items"])))

ids = [m["id"] for m in out]
assert len(ids) == len(set(ids)), "duplicate marker ids"
assert all(-14336 <= m["x"] <= 7168 and -11264 <= m["y"] <= 13312 for m in out), "marker outside map"
json.dump(out, open("markers.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(out), "markers")
for c, n in sorted(collections.Counter(m["category"] for m in out).items()): print(f"  {n:5}  {c}")
