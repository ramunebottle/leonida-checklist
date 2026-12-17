"""Build markers.json: map-placeable items for the "A Long Road" (100% completion) trophy.

Run: python3 build_markers.py <map-layers dir> <jeanropke dir>
Sources: https://leonidapedia.wiki/downloads/ (game files, build 1.0.2.1) and
https://jeanropke.github.io/GTAVIMap/ data/gtavi/*.json + locales/en.json ("You may reuse the data").
Checklist: psnprofiles.com GTA VI trophy guide (every trophy).
"""
import json, sys, glob, os, collections

layers, jr = sys.argv[1], sys.argv[2]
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

for r in rows(f"{layers}/map_objects.jsonl"):
    if r["kind"] == "basketball_hoop":  # LeonidaPedia's 105 is closest to the checklist's 100
        add(r["id"], r["name"], "Basketball hoop (90/100)", r["x"], r["y"], where(r))
    elif r["kind"] == "pool_table":  # jeanropke flags all its pool tables hidden
        add(r["id"], r["name"], "Pool table (5/7 opponents)", r["x"], r["y"], where(r))

# jeanropke categories -> our trophy categories (cards get one category per set)
JR = {"native_waink_landmarks": "WAiNK location (100/108)", "native_waink_curiosities": "WAiNK location (100/108)",
      "native_waink_sculptures": "WAiNK location (100/108)", "native_waink_peewees_billboards": "WAiNK location (100/108)",
      "native_waink_no_flusher_tags": "WAiNK location (100/108)", "native_unique_playlists": "Unique playlist spot (2/2)",
      "native_underwater_discoveries": "Underwater discovery (33/33)",
      "native_reading_collectibles": "Magazine / comic (30/34)", "native_book_swaps": "Book swap (30/34)",
      "native_tattoo_magazines": "Tattoo magazine (styles 70/79)", "native_style_magazines": "Style magazine (styles 70/79)",
      "native_luxury_watches": "Luxury watch (styles 70/79)", "native_cocaine_flamingos": "Cocaine flamingo (100/125)",
      "native_stunt_jumps": "Stunt jump (Cunning Stunts)", "native_under_bridges": "Under-bridge stunt (Cunning Stunts)",
      "native_knife_flights": "Knife flight (Cunning Stunts)", "racing_challenges": "Race challenge (10/13)",
      "racing_introductions": "Race (30/40)", "animal_crackers": "Race (30/40)", "hit_n_run_vc": "Race (30/40)",
      "top_fun_drones": "Top Fun drone location (Top Fun)", "native_base_jumps": "Base jump (Master of None)",
      "native_kenton_relics": "Kenton relic (5/7 sets)", "purchasable_garages": "Buyable garage (Little Boxes)",
      "native_fishing_hotspots": "Fishing hotspot (Master of None)", "native_golf_courses": "Golf course (Master of None)",
      "challenge_helipads": "Exploration challenge (One Last Thing)", "challenge_skyscrapers": "Exploration challenge (One Last Thing)",
      "native_world_arcade_machines": "Arcade machine (video games 4/4)"}

def flat(d, p=""):
    for k, v in d.items():
        if isinstance(v, dict): yield from flat(v, p + k + ".")
        else: yield p + k, v
text = dict(flat(json.load(open(f"{jr}/en.json", encoding="utf8"))))
t = lambda key, field: text.get(f"base.{key}.{field}", "")

for path in sorted(glob.glob(f"{jr}/native-*.json")):
    if os.path.basename(path) == "native-racing-venues.json":
        continue  # same venues as native-races.json
    for c in json.load(open(path, encoding="utf8")):
        k = c["key"]
        cat = ("Card set: " + t(k, "name")) if k.startswith("native_cards_") else \
              "Race (30/40)" if k.startswith("native_racing_venue_") else JR.get(k)
        if not cat:
            continue
        for m in c["markers"]:
            if m.get("hidden"):
                continue
            add("jr:" + m["key"], t(m["key"], "name") or t(k, "name"), cat, m["x"], m["y"], t(m["key"], "hint"))

ids = [m["id"] for m in out]
assert len(ids) == len(set(ids)), "duplicate marker ids"
assert all(-14336 <= m["x"] <= 7168 and -11264 <= m["y"] <= 13312 for m in out), "marker outside map"
json.dump(out, open("markers.json", "w", encoding="utf8"), ensure_ascii=False, separators=(",", ":"))
print(len(out), "markers")
for c, n in sorted(collections.Counter(m["category"] for m in out).items()): print(f"  {n:5}  {c}")
