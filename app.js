(function () {
  "use strict";

  var $ = function (s) { return document.querySelector(s); };

  // ---- saved state (localStorage on the phone) ----
  function load(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }
  function save(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); }
    catch (e) { showError("Couldn't save on this phone: " + e.message); }
  }
  var found = new Set(load("found", []));
  var hiddenCats = new Set(load("hiddenCats", []));
  var hideFound = load("hideFound", false);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

  // ---- map: LeonidaPedia pause-map tiles, game x/y used directly (from their map.json) ----
  var crs = L.extend({}, L.CRS.Simple, { transformation: new L.Transformation(1 / 96, 14336 / 96, -1 / 96, 13312 / 96) });
  var bounds = L.latLngBounds([[-11264, -14336], [13312, 7168]]);
  var land = L.latLngBounds([[-8600, -10000], [9700, 3100]]); // box around every marker
  var map = L.map("map", {
    crs: crs, minZoom: 0, maxZoom: 8, zoomSnap: 0.25, zoomControl: false, attributionControl: false,
    maxBounds: land.pad(0.3), maxBoundsViscosity: 1, preferCanvas: true
  });
  L.tileLayer("tiles/{z}/{x}/{y}.png", {
    minZoom: 0, maxZoom: 8, maxNativeZoom: 6, noWrap: true, bounds: bounds, keepBuffer: 4,
    errorTileUrl: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
  }).addTo(map);
  map.setMinZoom(map.getBoundsZoom(land)); // can't zoom out past "all of Leonida"
  var saved = load("view", null);
  if (saved) map.setView([saved[0], saved[1]], Math.max(saved[2], map.getMinZoom())); else map.fitBounds(land);
  map.on("moveend", function () { var c = map.getCenter(); save("view", [c.lat, c.lng, map.getZoom()]); });

  var renderer = L.canvas({ padding: 0.5, tolerance: 10 }); // tolerance = bigger tap target
  var layer = L.layerGroup().addTo(map);

  // ---- categories ----
  function catColor(slug) {
    var h = 0;
    for (var i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) % 360;
    return "hsl(" + h + ",80%,42%)";
  }

  // Map icons from leonida.gtadb.org (game blips); categories without a match stay dots.
  var ICONS = [[/^Bank job/, "bank"], [/^Payday loan/, "loans"], [/^Stick-up store/, "convenience"],
    [/^Jewelry store/, "jewels"], [/^Gym/, "gym"], [/^Shooting range/, "gunrange"], [/golf/i, "golf"],
    [/^Buyable garage/, "garage"], [/^Race|^Top Fun/, "racing"], [/^Basketball/, "sports"],
    [/^WAiNK/, "landmark"], [/^Trophy spot/, "airport"]];
  function iconFor(cat) {
    for (var i = 0; i < ICONS.length; i++) if (ICONS[i][0].test(cat)) return ICONS[i][1];
    return null;
  }

  var markers = [], byCat = {}, dots = {};

  // Markers grow past zoom 4 so they don't look like specks on a zoomed-in map.
  function grow() { return Math.max(0, map.getZoom() - 4); }
  function styleFor(m) {
    var g = grow();
    return found.has(m.id)
      ? { radius: 4 + g, color: "#fff", weight: 1, fillColor: "#8a8a8a", fillOpacity: 0.6 }
      : { radius: 7 + g * 1.75, color: "#fff", weight: 2, fillColor: catColor(m.category), fillOpacity: 1 };
  }

  function redraw() {
    layer.clearLayers();
    markers.forEach(function (m) {
      if (hiddenCats.has(m.category) || (hideFound && found.has(m.id))) return;
      var d = dots[m.id];
      if (d.setStyle) d.setStyle(styleFor(m)); else d.setOpacity(found.has(m.id) ? 0.35 : 1);
      layer.addLayer(d);
    });
    updateCounts();
  }

  function updateCounts() {
    var total = 0, done = 0;
    markers.forEach(function (m) {
      if (hiddenCats.has(m.category)) return;
      total++; if (found.has(m.id)) done++;
    });
    $("#progress").textContent = done.toLocaleString() + " / " + total.toLocaleString() + " found";
    $("#btn-hide").setAttribute("aria-pressed", String(hideFound));
    GROUPS.forEach(function (g) {
      var el = document.getElementById("gcount-" + g[0]);
      if (!el) return;
      var ms = catsIn(g[0]).reduce(function (a, c) { return a.concat(byCat[c]); }, []);
      el.textContent = ms.filter(function (m) { return found.has(m.id); }).length + "/" + ms.length;
    });
    Object.keys(byCat).forEach(function (c) {
      var el = document.getElementById("count-" + c);
      if (el) el.textContent = byCat[c].filter(function (m) { return found.has(m.id); }).length + "/" + byCat[c].length;
    });
    Array.prototype.forEach.call(document.querySelectorAll("[data-item]"), function (b) { b.checked = found.has(b.dataset.item); });
  }

  function toggleFound(m) {
    if (found.has(m.id)) found.delete(m.id); else found.add(m.id);
    save("found", Array.from(found));
    redraw();
  }

  // ---- marker sheet ----
  var current = null;
  function openSheet(m) {
    current = m;
    var sheet = $("#sheet");
    sheet.querySelector(".cat").textContent = m.category;
    sheet.querySelector(".cat").style.color = catColor(m.category);
    sheet.querySelector(".name").textContent = m.name || "(no name)";
    sheet.querySelector(".desc").textContent = m.description || "";
    paintFoundBtn();
    sheet.classList.remove("hidden");
  }
  function paintFoundBtn() {
    var b = $("#sheet .found-btn"), isFound = found.has(current.id);
    b.textContent = isFound ? "✓ Found — tap to undo" : "Mark as found";
    b.classList.toggle("is-found", isFound);
  }
  $("#sheet .found-btn").addEventListener("click", function () {
    toggleFound(current);
    paintFoundBtn();
  });
  $("#sheet .close").addEventListener("click", function () { $("#sheet").classList.add("hidden"); });
  map.on("click", function () { $("#sheet").classList.add("hidden"); });
  function sizePins() { $("#map").style.setProperty("--pin", 1 + grow() * 0.2); }
  map.on("zoomend", function () { sizePins(); if (markers.length) redraw(); });
  sizePins();

  // ---- groups (menu opens these; tap one for its categories) ----
  var GROUPS = [
    ["Cards", /^Card set/],
    ["Collectibles", /^(Cocaine flamingo|Magazine|Book swap|Style magazine|Tattoo magazine|Luxury watch|Kenton|Underwater|Unique playlist)/],
    ["Exploration", /^(WAiNK|Exploration challenge|Meditation|Trophy spot)/],
    ["Stunts & Races", /^(Stunt jump|Under-bridge|Knife flight|Base jump|Race|Top Fun)/],
    ["Crime", /^(Gang operation|Bank job|Stick-up|Jewelry|Payday loan)/],
    ["Activities", /./] // everything else
  ];
  function groupOf(c) { for (var i = 0; i < GROUPS.length; i++) if (GROUPS[i][1].test(c)) return GROUPS[i][0]; }
  function catsIn(g) {
    return Object.keys(byCat).filter(function (c) { return !g || groupOf(c) === g; }).sort(function (a, b) { return a.localeCompare(b); });
  }
  var openGroup = null;
  function setCats(cats, show) {
    cats.forEach(function (c) { if (show) hiddenCats.delete(c); else hiddenCats.add(c); });
    save("hiddenCats", Array.from(hiddenCats));
    buildCatList(); redraw();
  }

  function buildCatList() {
    var ul = $("#cat-list");
    ul.textContent = "";
    $("#filters .title").textContent = openGroup || "Groups";
    $("#filters .back").classList.toggle("hidden", !openGroup);
    if (!openGroup) {
      GROUPS.forEach(function (g) {
        var cats = catsIn(g[0]);
        var shown = cats.filter(function (c) { return !hiddenCats.has(c); }).length;
        var li = document.createElement("li");
        var row = document.createElement("div");
        row.className = "row";
        var box = document.createElement("input");
        box.type = "checkbox"; box.checked = shown > 0; box.indeterminate = shown > 0 && shown < cats.length;
        box.setAttribute("aria-label", "Show " + g[0] + " on the map");
        box.addEventListener("change", function () { setCats(cats, box.checked); });
        var open = document.createElement("button");
        open.className = "group-open";
        var name = document.createElement("span");
        name.className = "label"; name.textContent = g[0];
        var count = document.createElement("span");
        count.className = "count"; count.id = "gcount-" + g[0];
        open.append(name, count, document.createTextNode(" ›"));
        open.addEventListener("click", function () { openGroup = g[0]; buildCatList(); updateCounts(); $("#cat-list").scrollTop = 0; });
        row.append(box, open);
        li.appendChild(row);
        ul.appendChild(li);
      });
      return;
    }
    catsIn(openGroup).forEach(function (c) {
      var li = document.createElement("li");
      var label = document.createElement("label");
      var box = document.createElement("input");
      box.type = "checkbox"; box.checked = !hiddenCats.has(c);
      box.addEventListener("change", function () {
        if (box.checked) hiddenCats.delete(c); else hiddenCats.add(c);
        save("hiddenCats", Array.from(hiddenCats));
        redraw();
      });
      var dot = document.createElement("span");
      dot.className = "dot"; dot.style.background = catColor(c);
      var name = document.createElement("span");
      name.className = "label"; name.textContent = c;
      var count = document.createElement("span");
      count.className = "count"; count.id = "count-" + c;
      var more = document.createElement("button");
      more.className = "expand"; more.textContent = "▸";
      more.setAttribute("aria-label", "Show items in " + c); more.setAttribute("aria-expanded", "false");
      var items = document.createElement("ul");
      items.className = "items hidden";
      more.addEventListener("click", function () {
        var open = items.classList.toggle("hidden") === false;
        more.textContent = open ? "▾" : "▸";
        more.setAttribute("aria-expanded", String(open));
        if (open && !items.childElementCount) fillItems(items, c);
      });
      var row = document.createElement("div");
      row.className = "row";
      label.append(box, dot, name, count);
      row.append(label, more);
      li.append(row, items);
      ul.appendChild(li);
    });
  }

  function fillItems(ul, c) {
    byCat[c].slice().sort(function (a, b) { return (a.name || "").localeCompare(b.name || ""); }).forEach(function (m) {
      var li = document.createElement("li");
      var box = document.createElement("input");
      box.type = "checkbox"; box.dataset.item = m.id; box.checked = found.has(m.id);
      box.setAttribute("aria-label", "Found: " + m.name);
      box.addEventListener("change", function () { toggleFound(m); });
      var go = document.createElement("button");
      go.className = "item-name"; go.textContent = m.name || "(no name)";
      go.addEventListener("click", function () { // jump to it on the map
        $("#filters").classList.add("hidden");
        if (hiddenCats.has(c)) { hiddenCats.delete(c); save("hiddenCats", Array.from(hiddenCats)); buildCatList(); redraw(); }
        map.setView([m.y, m.x], Math.max(map.getZoom(), 5));
        openSheet(m);
      });
      li.append(box, go);
      ul.appendChild(li);
    });
  }
  $("#btn-filter").addEventListener("click", function () {
    openGroup = null; buildCatList(); updateCounts();
    $("#filters").classList.remove("hidden");
  });
  $("#filters .back").addEventListener("click", function () { openGroup = null; buildCatList(); updateCounts(); });
  $("#filters .close").addEventListener("click", function () { $("#filters").classList.add("hidden"); });
  Array.prototype.forEach.call(document.querySelectorAll("[data-all]"), function (b) {
    b.addEventListener("click", function () {
      setCats(catsIn(openGroup), b.dataset.all === "1"); // the open group, or everything
    });
  });
  $("#btn-hide").addEventListener("click", function () {
    hideFound = !hideFound; save("hideFound", hideFound); redraw();
  });

  // ---- backup / restore ----
  $("#btn-export").addEventListener("click", function () {
    var json = JSON.stringify({ app: "leonida-checklist", exported: new Date().toISOString(), found: Array.from(found) });
    var name = "leonida-checklist-" + new Date().toISOString().slice(0, 10) + ".json";
    var file = new File([json], name, { type: "application/json" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file] }).catch(function () {});
    } else {
      var a = document.createElement("a");
      a.href = URL.createObjectURL(file); a.download = name; a.click();
    }
  });
  $("#file-import").addEventListener("change", function (e) {
    var f = e.target.files[0]; if (!f) return;
    f.text().then(function (txt) {
      var data = JSON.parse(txt);
      if (!data || !Array.isArray(data.found) || !data.found.every(function (x) { return typeof x === "string"; })) throw new Error("not a Leonida Checklist backup");
      var before = found.size;
      data.found.forEach(function (id) { found.add(id); }); // merge, never wipe what's already checked
      save("found", Array.from(found));
      redraw();
      alert("Restored " + (found.size - before) + " new checkoffs.");
    }).catch(function (err) { showError("Restore failed: " + err.message); });
    e.target.value = "";
  });

  // ---- load markers (built by build_markers.py from LeonidaPedia data) ----
  function showError(msg) { var el = $("#error"); el.textContent = msg; el.classList.remove("hidden"); }
  fetch("markers.json?v=5").then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }).then(function (list) {
    markers = list;
    markers.forEach(function (m) {
      (byCat[m.category] = byCat[m.category] || []).push(m);
      var icon = iconFor(m.category);
      var d = icon
        ? L.marker([m.y, m.x], { keyboard: false, title: m.name, icon: L.divIcon({
            className: "pin", iconSize: [26, 26],
            html: '<span style="background:' + catColor(m.category) + '"><img src="icons/' + icon + '.png" alt=""></span>' }) })
        : L.circleMarker([m.y, m.x], L.extend({ renderer: renderer }, styleFor(m)));
      d.on("click", function (ev) { L.DomEvent.stopPropagation(ev); openSheet(m); });
      dots[m.id] = d;
    });
    buildCatList();
    redraw();
  }).catch(function (e) { showError("Couldn't load markers (" + e.message + "). Your checkoffs are safe."); });
})();
