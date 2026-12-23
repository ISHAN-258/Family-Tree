/* =========================================================================
   FAMILY TREE — configure before deploying
   ========================================================================= */

// 1. Deploy apps-script/Code.gs as a Web App (see README) and paste the
//    /exec URL here. This is both where the site reads data FROM and
//    where the inline form POSTs new entries TO.
var APPS_SCRIPT_URL = "";

// 2. The four starting members — the fixed chain everyone else attaches to.
//    Fill NAME (leave blank to hide the name and show only the role) and an
//    optional photo URL.
//    gender: "M" or "F" (used to pick the right Hindi word: Chacha vs Bua).
var SEED_MEMBERS = [
  { id: "S1", name: "RAGHUNATH SHARMA",         role: "Great-Grandfather", img: "", gender: "M" },
  { id: "S2", name: "MAHESH SHARMA",            role: "Grandfather",       img: "", gender: "M" },
  { id: "S3", name: "DINESH SHARMA",            role: "Father",            img: "", gender: "M" },
  { id: "S4", name: "ARJUN SHARMA",             role: "You",               img: "", gender: "M" }
];
// Whose point of view the member popup uses ("Arjun ke Chacha").
var ME_ID = "S4";
// Relation chain between the seed members above (edit if your chain differs):
var SEED_RELS = [
  { fr: "S1", to: "S2", t: "parent" },
  { fr: "S2", to: "S3", t: "parent" },
  { fr: "S3", to: "S4", t: "parent" }
];

// Shown while no Apps Script URL is set: an invented family, nobody's real data.
// People added on the page then stay in this visit only.
var SAMPLE_ROWS = [
  { Name: "Savitri Sharma", RelationshipType: "Spouse", RelatedTo: "Raghunath Sharma", Gender: "F", DOB: "1927-08-02" },
  { Name: "Kamla Sharma", RelationshipType: "Spouse", RelatedTo: "Mahesh Sharma", Gender: "F", DOB: "1949-01-15" },
  { Name: "Suresh Sharma", RelationshipType: "Child", RelatedTo: "Mahesh Sharma", Gender: "M", DOB: "1976-09-30", Bio: "Engineer, Pune" },
  { Name: "Sunita Verma", RelationshipType: "Child", RelatedTo: "Mahesh Sharma", Gender: "F", DOB: "1973-06-09", Bio: "Doctor, Indore" },
  { Name: "Meena Sharma", RelationshipType: "Spouse", RelatedTo: "Dinesh Sharma", Gender: "F", DOB: "1974-01-15" },
  { Name: "Kavita Sharma", RelationshipType: "Spouse", RelatedTo: "Suresh Sharma", Gender: "F", DOB: "1979-12-05" },
  { Name: "Anil Verma", RelationshipType: "Spouse", RelatedTo: "Sunita Verma", Gender: "M", DOB: "1969-04-28" },
  { Name: "Pooja Sharma", RelationshipType: "Child", RelatedTo: "Dinesh Sharma", Gender: "F", DOB: "2001-02-22" },
  { Name: "Kabir Sharma", RelationshipType: "Child", RelatedTo: "Suresh Sharma", Gender: "M", DOB: "2008-08-19" },
  { Name: "Rohan Verma", RelationshipType: "Child", RelatedTo: "Sunita Verma", Gender: "M", DOB: "1999-07-14" },
  { Name: "Neha Sharma", RelationshipType: "Spouse", RelatedTo: "Arjun Sharma", Gender: "F", DOB: "1998-10-07" },
  { Name: "Tara Sharma", RelationshipType: "Child", RelatedTo: "Arjun Sharma", Gender: "F", DOB: "2023-04-03" }
];

/* ========================================================================= */

var DEFAULT_AVT = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='72' height='72' viewBox='0 0 72 72'%3E%3Crect width='72' height='72' fill='%23241808'/%3E%3Ccircle cx='36' cy='28' r='14' fill='%235a3a10'/%3E%3Cellipse cx='36' cy='62' rx='22' ry='16' fill='%235a3a10'/%3E%3C/svg%3E";

var S = { members: {}, rels: [], pending: [] };

function toast(msg, type) {
  var w = document.getElementById("toastWrap");
  var el = document.createElement("div");
  el.className = "toast " + (type || "");
  el.textContent = msg;
  w.appendChild(el);
  setTimeout(function () { el.remove(); }, 3200);
}

function showNotice(msg, isWarn) {
  var n = document.getElementById("noticeBanner");
  n.textContent = msg;
  n.className = "notice" + (isWarn ? " warn" : "");
  n.hidden = false;
}

// Apps Script sheet rows arrive already keyed by our fixed headers
// (Timestamp, Name, RelationshipType, RelatedTo, DOB, Marriage, ImageLink, Bio)
// so no header-guessing needed here — just map field names.
function rowsToSubmissions(rows) {
  return rows.filter(function (r) { return r.Name; }).map(function (r) {
    return {
      name: String(r.Name || "").trim(),
      img: String(r.ImageLink || "").trim(),
      type: normType(r.RelationshipType),
      relTo: String(r.RelatedTo || "").trim(),
      dob: String(r.DOB || "").trim(),
      marriage: String(r.Marriage || "").trim(),
      bio: String(r.Bio || "").trim(),
      gender: normGender(r.Gender, r.RelationshipType)
    };
  });
}

// Gender column if filled; otherwise what the relation type implies.
function normGender(v, type) {
  v = String(v || "").trim().toUpperCase();
  if (v === "M" || v === "MALE") return "M";
  if (v === "F" || v === "FEMALE") return "F";
  var t = String(type || "").toLowerCase();
  if (/uncle|nephew/.test(t)) return "M";
  if (/aunt|niece/.test(t)) return "F";
  return "";
}

// Basic types map straight onto parent/child/spouse/sibling edges.
// Extended types are derived from the existing graph relative to "Related To" —
// if they can't be resolved unambiguously (e.g. "Related To" has 2+ siblings
// so which one is the Uncle unclear), the submission goes to Pending instead
// of guessing wrong.
var BASIC_TYPES = { parent: 1, child: 1, spouse: 1, sibling: 1 };
function normType(v) {
  v = (v || "").toLowerCase();
  if (v.indexOf("grandchild") !== -1) return "grandchild";
  if (v.indexOf("grandparent") !== -1) return "grandparent";
  if (v.indexOf("nephew") !== -1) return "nephew";
  if (v.indexOf("niece") !== -1) return "niece";
  if (v.indexOf("uncle") !== -1) return "uncle";
  if (v.indexOf("aunt") !== -1) return "aunt";
  if (v.indexOf("cousin") !== -1) return "cousin";
  if (v.indexOf("in-law") !== -1 || v.indexOf("inlaw") !== -1) return "inlaw";
  if (v.indexOf("spouse") !== -1) return "spouse";
  if (v.indexOf("sibling") !== -1) return "sibling";
  if (v.indexOf("parent") !== -1) return "parent";   // "Parent of X" -> submitter is parent
  if (v.indexOf("child") !== -1) return "child";     // "Child of X"  -> submitter is child
  return "child";
}

function parentsOfInGraph(id) {
  var out = [];
  S.rels.forEach(function (r) { if (r.t === "parent" && r.to === id) out.push(r.fr); });
  return out;
}
function childrenOfInGraph(id) {
  var out = [];
  S.rels.forEach(function (r) { if (r.t === "parent" && r.fr === id) out.push(r.to); });
  return out;
}
function siblingsOfInGraph(id) {
  var out = [];
  S.rels.forEach(function (r) {
    if (r.t === "sibling") { if (r.fr === id) out.push(r.to); if (r.to === id) out.push(r.fr); }
  });
  return out;
}
// "Sibling" in the fullest sense: explicit sibling-type edges PLUS anyone
// who shares a recorded parent with id. Two different submissions can end
// up expressing the same siblinghood two different ways (a floating
// "Sibling of" claim vs. both people separately being "Child of" the same
// parent) — this merges both views so downstream relation-resolving
// (uncle/aunt/nephew/niece/cousin) sees the complete picture either way.
function trueSiblingsOf(id) {
  var set = {};
  siblingsOfInGraph(id).forEach(function (s) { set[s] = true; });
  parentsOfInGraph(id).forEach(function (p) {
    childrenOfInGraph(p).forEach(function (c) { if (c !== id) set[c] = true; });
  });
  return Object.keys(set);
}

// Resolve an extended relation type to either:
//  - { anchors: [ids], t: "parent" }       submitter becomes CHILD of every anchor
//  - { anchor: id, t: "parent_of_anchor" }  submitter becomes PARENT of anchor
//  - { anchor: id, t: "sibling" }           floating fallback (no known parent to anchor to yet)
// or null if it can't be resolved unambiguously.
function resolveExtended(type, relToId) {
  if (type === "grandchild") { // child of a child of relToId
    var ch = childrenOfInGraph(relToId);
    if (ch.length === 1) return { anchors: [ch[0]], t: "parent" };
    return null;
  }
  if (type === "grandparent") { // parent of a parent of relToId
    var pa = parentsOfInGraph(relToId);
    if (pa.length === 1) return { anchor: pa[0], t: "parent_of_anchor" };
    return null;
  }
  if (type === "uncle" || type === "aunt") { // sibling of a parent of relToId
    var p1 = parentsOfInGraph(relToId);
    if (p1.length !== 1) return null;
    var gp = parentsOfInGraph(p1[0]); // relToId's grandparent(s), if known
    if (gp.length) return { anchors: gp, t: "parent" }; // real blood anchor: child of the grandparent(s)
    return { anchor: p1[0], t: "sibling" }; // grandparent not in tree yet — floating fallback
  }
  if (type === "nephew" || type === "niece") { // child of a sibling of relToId
    var sib = trueSiblingsOf(relToId);
    if (sib.length === 1) return { anchors: [sib[0]], t: "parent" };
    return null;
  }
  if (type === "cousin") { // child of an aunt/uncle: sibling of relToId's parent
    var p2 = parentsOfInGraph(relToId);
    if (p2.length === 1) {
      var auntsUncles = trueSiblingsOf(p2[0]);
      if (auntsUncles.length === 1) return { anchors: [auntsUncles[0]], t: "parent" };
    }
    return null;
  }
  return null; // in-law: always ambiguous, always pending
}

function findMemberByName(name) {
  var q = name.trim().toLowerCase();
  var ids = Object.keys(S.members);
  for (var i = 0; i < ids.length; i++) {
    if (S.members[ids[i]].name.trim().toLowerCase() === q) return ids[i];
  }
  return null;
}

/* ---------- Build tree from seed + form submissions ---------- */
function buildData(submissions) {
  S.members = {}; S.rels = []; S.pending = [];
  var n = 0;

  SEED_MEMBERS.forEach(function (m) {
    S.members[m.id] = { name: m.name || m.role, role: m.role, img: m.img, gender: m.gender || "", seed: true };
  });
  SEED_RELS.forEach(function (r) { S.rels.push(r); });

  submissions.forEach(function (sub) {
    if (sub.name.trim().toLowerCase() === sub.relTo.trim().toLowerCase()) {
      sub.reason = "can't be related to yourself — check the Related To name";
      S.pending.push(sub); return;
    }
    if (findMemberByName(sub.name)) {
      sub.reason = "yeh naam tree mein pehle se hai (duplicate entry)";
      S.pending.push(sub); return;
    }
    var relToId = findMemberByName(sub.relTo);
    if (!relToId) {
      sub.reason = 'name "' + sub.relTo + '" not found';
      var sugg = closestName(sub.relTo);
      if (sugg) sub.suggestion = sugg;
      S.pending.push(sub); return;
    }

    var edge = null, multiAnchors = null;
    if (BASIC_TYPES[sub.type]) {
      if (sub.type === "parent") edge = { fr: null, to: relToId, t: "parent" };       // submitter is parent
      else if (sub.type === "child") edge = { fr: relToId, to: null, t: "parent" };   // submitter is child
      else if (sub.type === "spouse") edge = { fr: null, to: relToId, t: "spouse" };
      else if (sub.type === "sibling") {
        // Anchor to the SAME recorded parent(s) as relTo, so siblinghood is
        // an actual shared-parent link, not just a floating claim.
        var sibParents = parentsOfInGraph(relToId);
        if (sibParents.length) multiAnchors = sibParents;
        else edge = { fr: null, to: relToId, t: "sibling" }; // relTo has no recorded parent yet — floating fallback
      }
    } else {
      var res = resolveExtended(sub.type, relToId);
      if (!res) { sub.reason = sub.type + " relation could not be worked out yet (add the in-between family member first)"; S.pending.push(sub); return; }
      if (res.t === "parent") multiAnchors = res.anchors;                                   // submitter is child of every anchor
      else if (res.t === "parent_of_anchor") edge = { fr: null, to: res.anchor, t: "parent" }; // submitter is parent of anchor
      else if (res.t === "sibling") edge = { fr: null, to: res.anchor, t: "sibling" };
    }
    if (!edge && !multiAnchors) { S.pending.push(sub); return; }

    n++;
    var id = "F" + n;
    S.members[id] = { name: sub.name, role: "", img: sub.img, dob: sub.dob, marriage: sub.marriage, bio: sub.bio, gender: sub.gender, seed: false };
    if (multiAnchors) {
      multiAnchors.forEach(function (p) { S.rels.push({ fr: p, to: id, t: "parent" }); });
    } else {
      if (edge.fr === null) edge.fr = id; else edge.to = id;
      S.rels.push(edge);
    }
  });
}

/* ---------- Generation layout ---------- */
function calcGens() {
  var ids = Object.keys(S.members);
  var parentOf = {}, childOf = {}, spouseOf = {}, siblingOf = {};
  S.rels.forEach(function (r) {
    if (r.t === "parent") {
      (parentOf[r.fr] = parentOf[r.fr] || []).push(r.to);
      (childOf[r.to] = childOf[r.to] || []).push(r.fr);
    }
    if (r.t === "spouse") { spouseOf[r.fr] = r.to; spouseOf[r.to] = r.fr; }
    if (r.t === "sibling") {
      (siblingOf[r.fr] = siblingOf[r.fr] || []).push(r.to);
      (siblingOf[r.to] = siblingOf[r.to] || []).push(r.fr);
    }
  });
  // A "root" is someone with no recorded parent, AND whose entire
  // spouse/sibling "peer group" also has no recorded parent anywhere in
  // it. Anyone connected (directly or through a chain of spouses/siblings)
  // to someone who DOES have a recorded parent is deferred — they inherit
  // their generation from that peer during the walk below instead of
  // getting wrongly pinned to generation 0.
  var peers = {};
  function addPeer(a, b) { (peers[a] = peers[a] || []).push(b); (peers[b] = peers[b] || []).push(a); }
  Object.keys(spouseOf).forEach(function (id) { addPeer(id, spouseOf[id]); });
  Object.keys(siblingOf).forEach(function (id) { siblingOf[id].forEach(function (o) { addPeer(id, o); }); });

  var compVisited = {}, componentHasParent = {};
  ids.forEach(function (id) {
    if (compVisited[id]) return;
    var stack = [id], comp = [];
    compVisited[id] = true;
    while (stack.length) {
      var cur = stack.pop(); comp.push(cur);
      (peers[cur] || []).forEach(function (p) { if (!compVisited[p]) { compVisited[p] = true; stack.push(p); } });
    }
    var hasParent = comp.some(function (c) { return childOf[c] && childOf[c].length; });
    comp.forEach(function (c) { componentHasParent[c] = hasParent; });
  });

  var roots = ids.filter(function (id) {
    if (childOf[id] && childOf[id].length) return false;
    return !componentHasParent[id];
  });
  if (!roots.length) roots = [ids[0]];

  var gens = {}, queue = [], visited = {};
  roots.forEach(function (r) { gens[r] = 0; queue.push(r); visited[r] = true; });

  var i = 0;
  while (i < queue.length) {
    var cur = queue[i++], g = gens[cur];
    var sp = spouseOf[cur];
    if (sp !== undefined && gens[sp] === undefined) { gens[sp] = g; if (!visited[sp]) { visited[sp] = true; queue.push(sp); } }
    (siblingOf[cur] || []).forEach(function (sib) {
      if (gens[sib] === undefined) { gens[sib] = g; if (!visited[sib]) { visited[sib] = true; queue.push(sib); } }
    });
    (parentOf[cur] || []).forEach(function (ch) {
      if (gens[ch] === undefined) { gens[ch] = g + 1; if (!visited[ch]) { visited[ch] = true; queue.push(ch); } }
    });
  }
  // Safety net: anyone still unassigned inherits a peer's (spouse or
  // sibling) generation, repeating until nothing more can be resolved.
  var changed = true;
  while (changed) {
    changed = false;
    ids.forEach(function (id) {
      if (gens[id] !== undefined) return;
      var sp = spouseOf[id];
      if (sp !== undefined && gens[sp] !== undefined) { gens[id] = gens[sp]; changed = true; return; }
      var sibs = siblingOf[id] || [];
      for (var k = 0; k < sibs.length; k++) {
        if (gens[sibs[k]] !== undefined) { gens[id] = gens[sibs[k]]; changed = true; return; }
      }
    });
  }
  ids.forEach(function (id) { if (gens[id] === undefined) gens[id] = 0; });
  return { gens: gens, spouseOf: spouseOf };
}

function spouseGroups(arr, spMap) {
  var res = [], placed = {};
  arr.forEach(function (id) {
    if (placed[id]) return; placed[id] = true;
    var gr = [id], sp = spMap[id];
    if (sp && arr.indexOf(sp) !== -1 && !placed[sp]) { placed[sp] = true; gr.push(sp); }
    res.push(gr);
  });
  return res;
}

/* ---------- Branching tree builder (real parent->child / spouse / sibling lines) ---------- */
function buildRelMaps() {
  var parentOf = {}, childOf = {}, spouseOf = {}, siblingOf = {};
  S.rels.forEach(function (r) {
    if (r.t === "parent") {
      (parentOf[r.fr] = parentOf[r.fr] || []).push(r.to);
      (childOf[r.to] = childOf[r.to] || []).push(r.fr);
    }
    if (r.t === "spouse") { spouseOf[r.fr] = r.to; spouseOf[r.to] = r.fr; }
    if (r.t === "sibling") {
      (siblingOf[r.fr] = siblingOf[r.fr] || []).push(r.to);
      (siblingOf[r.to] = siblingOf[r.to] || []).push(r.fr);
    }
  });
  return { parentOf: parentOf, childOf: childOf, spouseOf: spouseOf, siblingOf: siblingOf };
}

// Top-level "units" — connected clusters (via spouse/sibling links) among
// people with no recorded parent. Someone who married in (no parent of
// their own) but whose spouse DOES have a recorded parent is NOT a root —
// they get attached to their spouse during the recursive walk below
// instead. Only a peer-cluster where NOBODY has a recorded parent anywhere
// becomes an actual top-level unit.
function rootUnits(maps, ids) {
  var peers = {};
  function addPeer(a, b) { (peers[a] = peers[a] || []).push(b); (peers[b] = peers[b] || []).push(a); }
  Object.keys(maps.spouseOf).forEach(function (id) { addPeer(id, maps.spouseOf[id]); });
  Object.keys(maps.siblingOf).forEach(function (id) { maps.siblingOf[id].forEach(function (o) { addPeer(id, o); }); });

  var compVisited = {}, componentHasParent = {};
  ids.forEach(function (id) {
    if (compVisited[id]) return;
    var stack = [id], comp = [];
    compVisited[id] = true;
    while (stack.length) {
      var cur = stack.pop(); comp.push(cur);
      (peers[cur] || []).forEach(function (p) { if (!compVisited[p]) { compVisited[p] = true; stack.push(p); } });
    }
    var hasParent = comp.some(function (c) { return maps.childOf[c] && maps.childOf[c].length; });
    comp.forEach(function (c) { componentHasParent[c] = hasParent; });
  });

  var noParentSet = {};
  ids.forEach(function (id) {
    if ((!maps.childOf[id] || !maps.childOf[id].length) && !componentHasParent[id]) noParentSet[id] = true;
  });

  var visited = {}, units = [];
  Object.keys(noParentSet).forEach(function (id) {
    if (visited[id]) return;
    var stack = [id], comp = [];
    visited[id] = true;
    while (stack.length) {
      var cur = stack.pop(); comp.push(cur);
      (peers[cur] || []).forEach(function (nb) { if (noParentSet[nb] && !visited[nb]) { visited[nb] = true; stack.push(nb); } });
    }
    units.push(comp);
  });
  return units;
}

var renderedIds = null;
function connKind(a, b, maps) { return maps.spouseOf[a] === b ? "spouse" : "sibling"; }

function unitChildren(unit, maps) {
  var seen = {}, order = [];
  unit.forEach(function (id) {
    (maps.parentOf[id] || []).forEach(function (ch) { if (!seen[ch]) { seen[ch] = true; order.push(ch); } });
  });
  return order;
}

function buildUnitLi(unit, maps, usedSpouses) {
  // Bring in floating siblings (no parent recorded) of anyone in this unit,
  // e.g. the brother of someone who married into the family. Without this
  // they were never drawn.
  unit = unit.slice();
  unit.forEach(function (id) { usedSpouses[id] = true; });
  for (var u = 0; u < unit.length; u++) {
    (maps.siblingOf[unit[u]] || []).forEach(function (sib) {
      if (usedSpouses[sib] || (maps.childOf[sib] && maps.childOf[sib].length)) return;
      usedSpouses[sib] = true;
      unit.splice(u + 1, 0, sib);
      var ssp = maps.spouseOf[sib];
      if (ssp !== undefined && !usedSpouses[ssp]) { usedSpouses[ssp] = true; unit.splice(u + 2, 0, ssp); }
    });
  }
  renderedIds = renderedIds || {};
  unit.forEach(function (id) { renderedIds[id] = true; });
  var li = document.createElement("li");
  var row = document.createElement("div"); row.className = "unit-row";
  unit.forEach(function (id, idx) {
    row.appendChild(mkCard(id));
    if (idx < unit.length - 1) {
      var kind = connKind(unit[idx], unit[idx + 1], maps);
      var bar = document.createElement("div"); bar.className = "conn-bar conn-" + kind;
      row.appendChild(bar);
    }
  });
  li.appendChild(row);

  var kids = unitChildren(unit, maps);
  if (kids.length) {
    var ul = document.createElement("ul");
    kids.forEach(function (kid) {
      var kidUnit = [kid];
      var sp = maps.spouseOf[kid];
      if (sp !== undefined && !usedSpouses[sp]) { usedSpouses[sp] = true; kidUnit.push(sp); }
      ul.appendChild(buildUnitLi(kidUnit, maps, usedSpouses));
    });
    li.appendChild(ul);
  }
  return li;
}

/* ---------- Render ---------- */
function renderTree() {
  var root = document.getElementById("treeRoot");
  var empty = document.getElementById("emptyState");
  root.innerHTML = "";
  var ids = Object.keys(S.members);

  document.getElementById("statMembers").textContent = ids.length;
  document.getElementById("statPending").textContent = S.pending.length;

  if (!ids.length) { empty.hidden = false; return; }
  empty.hidden = true;

  var calc = calcGens(), gens = calc.gens; // still used for the Generations stat
  var maxGen = 0;
  ids.forEach(function (id) { if (gens[id] > maxGen) maxGen = gens[id]; });
  document.getElementById("statGens").textContent = maxGen + 1;

  var maps = buildRelMaps();
  var usedSpouses = {};
  var roots = rootUnits(maps, ids);
  roots.forEach(function (u) { u.forEach(function (id) { usedSpouses[id] = true; }); });

  var wrap = document.createElement("ul"); wrap.className = "tree";
  renderedIds = {};
  roots.forEach(function (u) { wrap.appendChild(buildUnitLi(u, maps, usedSpouses)); });
  // Safety net: anyone the walk above could not reach still gets a card
  ids.forEach(function (id) {
    if (!renderedIds[id]) wrap.appendChild(buildUnitLi([id], maps, usedSpouses));
  });
  root.appendChild(wrap);
  // First render on a phone: shrink the tree so the whole family fits
  if (!zoomTouched) {
    var avail = document.getElementById("treeWrap").clientWidth - 24;
    setZoom(1);
    var full = wrap.scrollWidth;
    if (full > avail) setZoom(Math.max(0.5, Math.floor(avail / full * 10) / 10));
  }

  renderPending();
  renderEvents();
  fillNameList();
}

function mkCard(id) {
  var m = S.members[id];
  var card = document.createElement("div"); card.className = "member-card"; card.dataset.id = id;
  var avWrap = document.createElement("div"); avWrap.className = "card-avatar-wrap";
  var img = document.createElement("img"); img.className = "card-avatar";
  img.src = m.img || DEFAULT_AVT; img.alt = ""; img.loading = "lazy";
  img.onerror = function () { this.src = DEFAULT_AVT; };
  avWrap.appendChild(img);
  var nm = document.createElement("div"); nm.className = "card-name"; nm.textContent = m.name;
  card.appendChild(avWrap); card.appendChild(nm);
  if (m.role) { var rl = document.createElement("div"); rl.className = "card-role"; rl.textContent = m.role; card.appendChild(rl); }
  var age = ageOf(m.dob);
  if (age !== null) { var ag = document.createElement("div"); ag.className = "card-age"; ag.textContent = age + " saal"; card.appendChild(ag); }
  card.addEventListener("click", function () { openDetail(id); });
  return card;
}

function renderPending() {
  var sec = document.getElementById("pendingSection");
  var list = document.getElementById("pendingList");
  list.innerHTML = "";
  if (!S.pending.length) { sec.hidden = true; return; }
  sec.hidden = false;
  S.pending.forEach(function (p) {
    var chip = document.createElement("div"); chip.className = "pending-chip";
    chip.textContent = p.name + " \u2014 " + (p.reason || "could not be placed");
    if (p.suggestion) {
      var sg = document.createElement("span"); sg.className = "sugg";
      sg.textContent = " \u00b7 Shayad: " + p.suggestion + "?";
      chip.appendChild(sg);
    }
    list.appendChild(chip);
  });
}

function openDetail(id) {
  var m = S.members[id];
  var parents = [], children = [], spouses = [], siblings = [];
  S.rels.forEach(function (r) {
    if (r.t === "parent" && r.fr === id) children.push(r.to);
    if (r.t === "parent" && r.to === id) parents.push(r.fr);
    if (r.t === "spouse") { var o = r.fr === id ? r.to : (r.to === id ? r.fr : null); if (o) spouses.push(o); }
  });
  siblings = trueSiblingsOf(id);
  var relToMe = "";
  if (S.members[ME_ID] && id !== ME_ID) {
    var d = describeRelation(ME_ID, id);
    if (d) relToMe = '<div class="dp-rel">' + escapeHtml(S.members[ME_ID].name.split(" ")[0]) + ' ke <b>' + escapeHtml(d.word) + "</b></div>";
  }
  var age = ageOf(m.dob);
  function chips(list) {
    if (!list.length) return '<span style="color:var(--text3);font-size:.75rem">Koi nahi</span>';
    return list.map(function (rid) {
      var rm = S.members[rid]; if (!rm) return "";
      return '<span class="rel-chip">' + escapeHtml(rm.name) + "</span>";
    }).join("");
  }
  var avSrc = (m.img && /^https?:\/\//i.test(m.img)) ? escapeHtml(m.img) : DEFAULT_AVT;
  var inner = document.getElementById("detailInner");
  inner.innerHTML =
    '<img class="dp-avatar" src="' + avSrc + '" onerror="this.src=\'' + DEFAULT_AVT + '\'" alt="">' +
    '<div class="dp-name">' + escapeHtml(m.name) + "</div>" +
    (m.role ? '<div class="dp-role">' + escapeHtml(m.role) + "</div>" : "") +
    relToMe +
    (m.dob ? '<div class="dp-bio">Janam: ' + escapeHtml(m.dob) + (age !== null ? " (" + age + " saal)" : "") + "</div>" : "") +
    (m.marriage ? '<div class="dp-bio">Vivah: ' + escapeHtml(m.marriage) + "</div>" : "") +
    (m.bio ? '<div class="dp-bio">' + escapeHtml(m.bio) + "</div>" : "") +
    '<div class="dp-sec"><h4>Mata-Pita</h4>' + chips(parents) + "</div>" +
    '<div class="dp-sec"><h4>Jeevan Saathi</h4>' + chips(spouses) + "</div>" +
    '<div class="dp-sec"><h4>Santaan</h4>' + chips(children) + "</div>" +
    '<div class="dp-sec"><h4>Bhai-Behen</h4>' + chips(siblings) + "</div>";
  document.getElementById("memberOverlay").hidden = false;
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

/* ---------- Relationship engine (Hindi kinship words) ---------- */
// Walks the graph from A to B and names what B is to A, e.g. "Chacha",
// "Bua", "Mama", "Bhabhi". Steps: U = to a parent, D = to a child,
// S = to spouse, B = to sibling. Gender matters in Hindi, so it uses the
// Gender column (or what the relation type implies) and shows both forms
// when gender is unknown.
function relNeighbours(id) {
  var out = [];
  S.rels.forEach(function (r) {
    if (r.t === "parent") {
      if (r.to === id) out.push({ id: r.fr, s: "U" });
      if (r.fr === id) out.push({ id: r.to, s: "D" });
    } else if (r.t === "spouse") {
      if (r.fr === id) out.push({ id: r.to, s: "S" });
      if (r.to === id) out.push({ id: r.fr, s: "S" });
    } else if (r.t === "sibling") {
      if (r.fr === id) out.push({ id: r.to, s: "B" });
      if (r.to === id) out.push({ id: r.fr, s: "B" });
    }
  });
  return out;
}

function relPath(a, b) {
  if (a === b) return [];
  var prev = {}, q = [a]; prev[a] = null;
  while (q.length) {
    var cur = q.shift();
    var nb = relNeighbours(cur);
    for (var i = 0; i < nb.length; i++) {
      var n = nb[i];
      if (prev[n.id] !== undefined) continue;
      prev[n.id] = { from: cur, s: n.s };
      if (n.id === b) {
        var path = [], x = b;
        while (prev[x]) { path.unshift({ s: prev[x].s, id: x }); x = prev[x].from; }
        return path;
      }
      q.push(n.id);
    }
  }
  return null;
}

// Collapse equivalent hops: parent->child = sibling, parent->spouse = parent,
// spouse->child = child.
function normalisePath(path) {
  var out = path.slice(), changed = true;
  while (changed) {
    changed = false;
    for (var i = 0; i < out.length - 1; i++) {
      var p = out[i].s + out[i + 1].s;
      if (p === "UD") { out.splice(i, 2, { s: "B", id: out[i + 1].id }); changed = true; break; }
      if (p === "US") { out.splice(i, 2, { s: "U", id: out[i + 1].id }); changed = true; break; }
      if (p === "SD") { out.splice(i, 2, { s: "D", id: out[i + 1].id }); changed = true; break; }
    }
  }
  return out;
}

function g(id) { return (S.members[id] && S.members[id].gender) || ""; }
function pick(gender, m, f) { return gender === "M" ? m : gender === "F" ? f : m + "/" + f; }

function relationWord(aId, path) {
  var key = path.map(function (p) { return p.s; }).join("");
  var last = path.length ? path[path.length - 1].id : aId;
  var gl = g(last), g0 = path[0] ? g(path[0].id) : "", ga = g(aId);
  switch (key) {
    case "U": return pick(gl, "Pita", "Mata");
    case "D": return pick(gl, "Beta", "Beti");
    case "S": return pick(gl, "Pati", "Patni");
    case "B": return pick(gl, "Bhai", "Behen");
    case "UU": return g0 === "F" ? pick(gl, "Nana", "Nani") : g0 === "M" ? pick(gl, "Dada", "Dadi") : pick(gl, "Dada/Nana", "Dadi/Nani");
    case "UUU": return g0 === "F" ? pick(gl, "Parnana", "Parnani") : pick(gl, "Pardada", "Pardadi");
    case "DD": return g0 === "F" ? pick(gl, "Nati", "Natin") : g0 === "M" ? pick(gl, "Pota", "Poti") : pick(gl, "Pota/Nati", "Poti/Natin");
    case "DDD": return pick(gl, "Parpota", "Parpoti");
    case "UB": return g0 === "F" ? pick(gl, "Mama", "Mausi") : g0 === "M" ? pick(gl, "Chacha/Tau", "Bua") : pick(gl, "Chacha/Mama", "Bua/Mausi");
    case "UBS": var gs = g(path[1].id);
      if (g0 === "M") return gs === "M" ? "Chachi/Tai" : gs === "F" ? "Fufa" : pick(gl, "Fufa", "Chachi/Tai");
      if (g0 === "F") return gs === "M" ? "Mami" : gs === "F" ? "Mausa" : pick(gl, "Mausa", "Mami");
      return pick(gl, "Fufa/Mausa", "Chachi/Mami");
    case "UBD": return "Cousin " + pick(gl, "Bhai", "Behen");
    case "UUB": return "Dada/Nana ke " + pick(gl, "Bhai", "Behen");
    case "BD": var gb = g(path[0].id);
      return gb === "F" ? pick(gl, "Bhanja", "Bhanji") : gb === "M" ? pick(gl, "Bhatija", "Bhatiji") : pick(gl, "Bhatija/Bhanja", "Bhatiji/Bhanji");
    case "BS": var gb2 = g(path[0].id);
      return gb2 === "M" ? "Bhabhi" : gb2 === "F" ? "Jija" : pick(gl, "Jija", "Bhabhi");
    case "SBD": var gsb = g(path[1].id);
      return gsb === "F" ? pick(gl, "Bhanja", "Bhanji") : gsb === "M" ? pick(gl, "Bhatija", "Bhatiji") : pick(gl, "Bhatija/Bhanja", "Bhatiji/Bhanji");
    case "SU": return pick(gl, "Sasur", "Saas");
    case "DS": return pick(gl, "Damad", "Bahu");
    case "SB":
      if (ga === "M") return pick(gl, "Saala", "Saali");
      if (ga === "F") return pick(gl, "Devar/Jeth", "Nanad");
      return pick(gl, "Saala/Devar", "Saali/Nanad");
    case "BSB": return "Bhai/Behen ke " + pick(gl, "Saale", "Saali");
    case "DSU": return "Samdhi" + (gl === "F" ? "n" : "");
  }
  return null;
}

var STEP_WORD = { U: "Mata-Pita", D: "Santaan", S: "Jeevan Saathi", B: "Bhai-Behen" };
function describeRelation(aId, bId) {
  if (aId === bId) return { word: "Same vyakti", path: [] };
  var raw = relPath(aId, bId);
  if (!raw) return null;
  var path = normalisePath(raw);
  var word = relationWord(aId, path);
  var chain = path.map(function (p) {
    var m = S.members[p.id];
    return STEP_WORD[p.s] + " (" + (m ? m.name : "?") + ")";
  }).join(" → ");
  return { word: word || "door ke rishtedaar", chain: chain, path: path };
}

/* ---------- Upcoming birthdays / anniversaries ---------- */
function parseYMD(s) {
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
  return m ? { y: +m[1], mo: +m[2] - 1, d: +m[3] } : null;
}
function daysUntil(p) {
  var now = new Date(); now.setHours(0, 0, 0, 0);
  var next = new Date(now.getFullYear(), p.mo, p.d);
  if (next < now) next = new Date(now.getFullYear() + 1, p.mo, p.d);
  return { days: Math.round((next - now) / 86400000), year: next.getFullYear() };
}
function ageOf(dob) {
  var p = parseYMD(dob); if (!p) return null;
  var now = new Date(), a = now.getFullYear() - p.y;
  if (now.getMonth() < p.mo || (now.getMonth() === p.mo && now.getDate() < p.d)) a--;
  return a >= 0 && a < 130 ? a : null;
}
function renderEvents() {
  var sec = document.getElementById("eventsSection"), list = document.getElementById("eventsList");
  list.innerHTML = "";
  var items = [], seenAnniv = {};
  Object.keys(S.members).forEach(function (id) {
    var m = S.members[id];
    var b = parseYMD(m.dob);
    if (b) { var u = daysUntil(b); if (u.days <= 30) items.push({ id: id, days: u.days, label: "\u{1F382} " , text: m.name, extra: (u.year - b.y) + " saal" }); }
    var mr = parseYMD(m.marriage);
    if (mr) {
      var sp = null; S.rels.forEach(function (r) { if (r.t === "spouse" && (r.fr === id || r.to === id)) sp = r.fr === id ? r.to : r.fr; });
      var key = [id, sp].sort().join("|") + m.marriage;
      if (seenAnniv[key]) return; seenAnniv[key] = true;
      var u2 = daysUntil(mr);
      if (u2.days <= 30) items.push({ id: id, days: u2.days, label: "\u{1F48D} ", text: m.name + (sp && S.members[sp] ? " & " + S.members[sp].name : ""), extra: (u2.year - mr.y) + "vi saalgirah" });
    }
  });
  items.sort(function (a, b) { return a.days - b.days; });
  if (!items.length) { sec.hidden = true; return; }
  sec.hidden = false;
  items.slice(0, 12).forEach(function (it) {
    var chip = document.createElement("button"); chip.type = "button";
    chip.className = "event-chip" + (it.days === 0 ? " today" : "");
    var when = it.days === 0 ? "Aaj!" : it.days === 1 ? "Kal" : it.days + " din mein";
    chip.innerHTML = it.label + "<b></b> <span class=\"ex\"></span> <span class=\"when\"></span>";
    chip.querySelector("b").textContent = it.text;
    chip.querySelector(".ex").textContent = "· " + it.extra;
    chip.querySelector(".when").textContent = when;
    chip.addEventListener("click", function () { focusMember(it.id); });
    list.appendChild(chip);
  });
}

/* ---------- Search, suggestions, zoom ---------- */
function editDistance(a, b) {
  a = a.toLowerCase(); b = b.toLowerCase();
  var dp = []; for (var i = 0; i <= a.length; i++) { dp[i] = [i]; }
  for (var j = 1; j <= b.length; j++) dp[0][j] = j;
  for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++)
    dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}
function closestName(q) {
  var best = null, bestD = 1e9;
  Object.keys(S.members).forEach(function (id) {
    var n = S.members[id].name, d = editDistance(q.trim(), n.trim());
    // also match on first name alone ("Rangeshwar" vs full name)
    if (n.toLowerCase().indexOf(q.trim().toLowerCase()) === 0) d = Math.min(d, 1);
    if (d < bestD) { bestD = d; best = n; }
  });
  return bestD <= Math.max(2, Math.floor(q.length / 3)) ? best : null;
}
function fillNameList() {
  var dl = document.getElementById("memberNames"); dl.innerHTML = "";
  Object.keys(S.members).map(function (id) { return S.members[id].name; }).sort().forEach(function (n) {
    var o = document.createElement("option"); o.value = n; dl.appendChild(o);
  });
}
function focusMember(id) {
  var card = document.querySelector('.member-card[data-id="' + id + '"]');
  if (!card) return;
  document.querySelectorAll(".member-card.hit").forEach(function (c) { c.classList.remove("hit"); });
  card.classList.add("hit");
  card.scrollIntoView({ behavior: "smooth", block: "center", inline: "center" });
}
function searchMember(q) {
  q = (q || "").trim().toLowerCase(); if (!q) return;
  var ids = Object.keys(S.members), hit = null;
  for (var i = 0; i < ids.length && !hit; i++) if (S.members[ids[i]].name.toLowerCase() === q) hit = ids[i];
  for (i = 0; i < ids.length && !hit; i++) if (S.members[ids[i]].name.toLowerCase().indexOf(q) !== -1) hit = ids[i];
  if (hit) focusMember(hit); else toast("\"" + q + "\" tree mein nahi mila", "error");
}
var zoom = 1, zoomTouched = false;
function setZoom(z) {
  zoom = Math.min(1.6, Math.max(0.4, Math.round(z * 10) / 10));
  document.getElementById("treeRoot").style.setProperty("--zoom", zoom);
  document.getElementById("zoomReset").textContent = Math.round(zoom * 100) + "%";
}

/* ---------- Load data ---------- */
function loadData() {
  if (!APPS_SCRIPT_URL) {
    buildData(rowsToSubmissions(SAMPLE_ROWS));
    renderTree();
    showNotice("Demo: yeh ek kalpanik parivar hai. Naye log jod kar dekhiye, woh sirf aapke is visit mein rahenge.");
    return;
  }
  fetch(APPS_SCRIPT_URL + "?t=" + Date.now())
    .then(function (res) { if (!res.ok) throw new Error("fetch failed"); return res.json(); })
    .then(function (data) {
      if (!data.ok) throw new Error(data.error || "bad response");
      var submissions = rowsToSubmissions(data.rows || []);
      buildData(submissions);
      renderTree();
      document.getElementById("noticeBanner").hidden = true;
    })
    .catch(function (err) {
      buildData([]);
      renderTree();
      showNotice("Data load nahi ho payi: " + err.message + " (README dekho).", true);
    });
}

/* ---------- Submit the inline form ---------- */
// Resize+compress the chosen photo in-browser (max 900px side, JPEG ~80%)
// before sending, so a phone photo doesn't balloon the request.
function fileToCompressedBase64(file, maxDim, quality) {
  return new Promise(function (resolve, reject) {
    var reader = new FileReader();
    reader.onerror = reject;
    reader.onload = function (e) {
      var img = new Image();
      img.onerror = reject;
      img.onload = function () {
        var w = img.width, h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) { h = Math.round(h * maxDim / w); w = maxDim; }
          else { w = Math.round(w * maxDim / h); h = maxDim; }
        }
        var canvas = document.createElement("canvas");
        canvas.width = w; canvas.height = h;
        canvas.getContext("2d").drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", quality).split(",")[1]);
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
}

function submitForm(e) {
  e.preventDefault();
  var f = e.target;
  var base = {
    name: f.fName.value.trim(),
    relationshipType: f.fType.value,
    relatedTo: f.fRelTo.value.trim(),
    dob: f.fDob.value,
    marriage: f.fMarriage.value,
    bio: f.fBio.value.trim(),
    gender: f.fGender.value
  };
  if (!base.name || !base.relationshipType || !base.relatedTo) {
    toast("Naam, Relationship Type, aur Related To zaroori hain", "error");
    return;
  }
  if (!findMemberByName(base.relatedTo)) {
    var sugg = closestName(base.relatedTo);
    if (sugg && !f.dataset.warned) {
      f.dataset.warned = "1";
      f.fRelTo.value = sugg;
      toast('"' + base.relatedTo + '" nahi mila \u2014 kya aapka matlab "' + sugg + '" tha? Theek ho to dobara Jama karein.', "error");
      return;
    }
  }
  delete f.dataset.warned;
  if (!APPS_SCRIPT_URL) {                                  // demo: keep it in memory
    SAMPLE_ROWS.push({ Name: base.name, RelationshipType: base.relationshipType, RelatedTo: base.relatedTo, DOB: base.dob, Marriage: base.marriage, Bio: base.bio, Gender: base.gender });
    f.reset(); loadData(); toast("Jud gaye! (Demo: refresh par hat jayega.)", "success");
    return;
  }
  var btn = document.getElementById("submitBtn");
  var file = f.fImg.files && f.fImg.files[0];

  function send(imgBase64, imgMime) {
    btn.disabled = true; btn.textContent = "Jama ho raha hai\u2026";
    var payload = base;
    payload.imgBase64 = imgBase64 || "";
    payload.imgMime = imgMime || "";
    fetch(APPS_SCRIPT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" }, // avoids CORS preflight on Apps Script
      body: JSON.stringify(payload)
    })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (!data.ok) throw new Error(data.error || "failed");
        toast("Jud gaye! Tree mein dikhega thodi der mein.", "success");
        if (data.photoWarning) toast("Photo save nahi hui: " + data.photoWarning, "error");
        f.reset();
        delete f.dataset.warned;
        loadData();
      })
      .catch(function () {
        toast("Submit nahi ho paya. Apps Script URL/deployment check karo.", "error");
      })
      .finally(function () {
        btn.disabled = false; btn.textContent = "Jama Karein";
      });
  }

  if (file) {
    btn.disabled = true; btn.textContent = "Photo taiyar ho raha hai\u2026";
    fileToCompressedBase64(file, 900, 0.8)
      .then(function (b64) { send(b64, "image/jpeg"); })
      .catch(function () {
        toast("Photo process nahi ho payi \u2014 bina photo ke jama kar rahe hain", "error");
        send(null, null);
      });
  } else {
    send(null, null);
  }
}

/* ---------- Wire up ---------- */
document.addEventListener("DOMContentLoaded", function () {
  document.getElementById("memberForm").addEventListener("submit", submitForm);
  document.getElementById("btnRefresh").addEventListener("click", function () { loadData(); toast("Refresh ho raha hai\u2026"); });
  document.getElementById("btnTheme").addEventListener("click", function () {
    document.body.classList.toggle("light");
    try { localStorage.setItem("ftTheme", document.body.classList.contains("light") ? "light" : "dark"); } catch (e) {}
  });
  document.getElementById("detailClose").addEventListener("click", function () { document.getElementById("memberOverlay").hidden = true; });
  document.getElementById("memberOverlay").addEventListener("click", function (e) { if (e.target === this) this.hidden = true; });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") document.getElementById("memberOverlay").hidden = true; });

  document.getElementById("btnShare").addEventListener("click", function () {
    var url = location.href.split("#")[0];
    var text = "Hamare parivar ka family tree \u{1F33F} \u2014 apna naam jodiye aur dekhiye sab kaise jude hain: " + url;
    if (navigator.share) { navigator.share({ title: document.title, text: text, url: url }).catch(function () {}); }
    else window.open("https://wa.me/?text=" + encodeURIComponent(text), "_blank", "noopener");
  });
  var si = document.getElementById("searchInput");
  si.addEventListener("change", function () { searchMember(si.value); });
  si.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); searchMember(si.value); } });
  document.getElementById("zoomIn").addEventListener("click", function () { zoomTouched = true; setZoom(zoom + 0.1); });
  document.getElementById("zoomOut").addEventListener("click", function () { zoomTouched = true; setZoom(zoom - 0.1); });
  document.getElementById("zoomReset").addEventListener("click", function () { zoomTouched = true; setZoom(1); });
  document.getElementById("relFind").addEventListener("click", function () {
    var out = document.getElementById("relResult");
    var a = findMemberByName(document.getElementById("relA").value || "");
    var b = findMemberByName(document.getElementById("relB").value || "");
    out.hidden = false;
    if (!a || !b) { out.textContent = "Dono naam tree mein se chunein (suggestion list se)."; return; }
    var d = describeRelation(a, b);
    if (!d) { out.textContent = "In dono ke beech abhi tree mein koi rishta nahi juda hai."; return; }
    out.innerHTML = "";
    var line = document.createElement("div");
    line.appendChild(document.createTextNode(S.members[b].name + " \u2014 " + S.members[a].name + " ke "));
    var w = document.createElement("span"); w.className = "rel-word"; w.textContent = d.word; line.appendChild(w);
    var path = document.createElement("div"); path.className = "rel-path"; path.textContent = S.members[a].name + " \u2192 " + d.chain;
    out.appendChild(line); out.appendChild(path);
  });

  try { if (localStorage.getItem("ftTheme") === "light") document.body.classList.add("light"); } catch (e) {}

  loadData();
});
