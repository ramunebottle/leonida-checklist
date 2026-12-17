(function () {
  "use strict";

  // Noisy layers start hidden on first launch; the category list turns them on.
  function hiddenByDefault(cat) { return /^Shop: /.test(cat) || cat === "ATM" || cat === "Other activity"; }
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
  var hiddenCats = new Set(load("hiddenCats", null) || []);
  var firstLaunch = load("hiddenCats", null) === null;
  var hideFound = load("hideFound", false);
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist();

  // ---- map: LeonidaPedia pause-map tiles, game x/y used directly (from their map.json) ----
  var crs = L.extend({}, L.CRS.Simple, { transformation: new L.Transformation(1 / 96, 14336 / 96, -1 / 96, 13312 / 96) });
  var bounds = L.latLngBounds([[-11264, -14336], [13312, 7168]]);
  var map = L.map("map", {
    crs: crs, minZoom: 0, maxZoom: 8, zoomControl: false, attributionControl: false,
    maxBounds: bounds.pad(0.25), maxBoundsViscosity: 1, preferCanvas: true
  });
  L.tileLayer("tiles/{z}/{x}/{y}.png", {
    minZoom: 0, maxZoom: 8, maxNativeZoom: 6, noWrap: true, bounds: bounds, keepBuffer: 4,
    errorTileUrl: "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
  }).addTo(map);
  var saved = load("view", null);
  if (saved) map.setView([saved[0], saved[1]], saved[2]); else map.fitBounds(bounds);
  map.on("moveend", function () { var c = map.getCenter(); save("view", [c.lat, c.lng, map.getZoom()]); });

  var renderer = L.canvas({ padding: 0.5, tolerance: 10 }); // tolerance = bigger tap target
  var layer = L.layerGroup().addTo(map);

  // ---- categories ----
  function catLabel(cat) { return cat.replace(/([a-z])([A-Z])/g, "$1 $2"); } // "FastFood" -> "Fast Food"
  function catColor(slug) {
    var h = 0;
    for (var i = 0; i < slug.length; i++) h = (h * 31 + slug.charCodeAt(i)) % 360;
    return "hsl(" + h + ",80%,42%)";
  }

  var markers = [], byCat = {}, dots = {};

  function styleFor(m) {
    return found.has(m.id)
      ? { radius: 4, color: "#fff", weight: 1, fillColor: "#8a8a8a", fillOpacity: 0.6 }
      : { radius: 7, color: "#fff", weight: 2, fillColor: catColor(m.category), fillOpacity: 1 };
  }

  function redraw() {
    layer.clearLayers();
    markers.forEach(function (m) {
      if (hiddenCats.has(m.category) || (hideFound && found.has(m.id))) return;
      var d = dots[m.id];
      d.setStyle(styleFor(m));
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
    Object.keys(byCat).forEach(function (c) {
      var el = document.getElementById("count-" + c);
      if (el) el.textContent = byCat[c].filter(function (m) { return found.has(m.id); }).length + "/" + byCat[c].length;
    });
  }

  // ---- marker sheet ----
  var current = null;
  function openSheet(m) {
    current = m;
    var sheet = $("#sheet");
    sheet.querySelector(".cat").textContent = catLabel(m.category);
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
    if (found.has(current.id)) found.delete(current.id); else found.add(current.id);
    save("found", Array.from(found));
    paintFoundBtn();
    redraw();
  });
  $("#sheet .close").addEventListener("click", function () { $("#sheet").classList.add("hidden"); });
  map.on("click", function () { $("#sheet").classList.add("hidden"); });

  // ---- category list ----
  function buildCatList() {
    var ul = $("#cat-list");
    ul.textContent = "";
    Object.keys(byCat).sort(function (a, b) { return catLabel(a).localeCompare(catLabel(b)); }).forEach(function (c) {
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
      name.className = "label"; name.textContent = catLabel(c);
      var count = document.createElement("span");
      count.className = "count"; count.id = "count-" + c;
      label.append(box, dot, name, count);
      li.appendChild(label);
      ul.appendChild(li);
    });
  }
  $("#btn-filter").addEventListener("click", function () { $("#filters").classList.remove("hidden"); });
  $("#filters .close").addEventListener("click", function () { $("#filters").classList.add("hidden"); });
  Array.prototype.forEach.call(document.querySelectorAll("[data-all]"), function (b) {
    b.addEventListener("click", function () {
      hiddenCats = b.dataset.all === "1" ? new Set() : new Set(Object.keys(byCat));
      save("hiddenCats", Array.from(hiddenCats));
      buildCatList(); redraw();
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
  fetch("markers.json").then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }).then(function (list) {
    markers = list;
    markers.forEach(function (m) {
      (byCat[m.category] = byCat[m.category] || []).push(m);
      var d = L.circleMarker([m.y, m.x], L.extend({ renderer: renderer }, styleFor(m)));
      d.on("click", function (ev) { L.DomEvent.stopPropagation(ev); openSheet(m); });
      dots[m.id] = d;
    });
    if (firstLaunch) {
      Object.keys(byCat).filter(hiddenByDefault).forEach(function (c) { hiddenCats.add(c); });
      save("hiddenCats", Array.from(hiddenCats));
    }
    buildCatList();
    redraw();
  }).catch(function (e) { showError("Couldn't load markers (" + e.message + "). Your checkoffs are safe."); });
})();
