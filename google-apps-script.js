// =====================================================================
//  Christmas PJ Swap: Google Sheet backend
//
//  1. Change ADMIN_CODE below to your own organizer password.
//  2. Paste this whole file into Extensions > Apps Script in your Google
//     Sheet, then Deploy > New deployment > Web app
//     (Execute as: Me, Who has access: Anyone).
//
//  The draw happens here, inside the script. Matches are kept scrambled in
//  the script's hidden storage, NOT in the sheet, so you won't see them
//  by opening the sheet. Each person sees only their own match, after
//  signing in with their secret shrimp.
// =====================================================================

const ADMIN_CODE = "CHANGE-ME"; // <-- your organizer password

const SHEET_NAME = "People";
const HEADERS = ["Name", "Partner", "Top size", "Bottom size", "Notes",
                 "Joined", "Sizes updated", "Saw match", "Salt", "Auth"];
const C = { name: 0, partner: 1, top: 2, bottom: 3, notes: 4, joined: 5, updated: 6, viewed: 7, salt: 8, auth: 9 };
const NCOLS = HEADERS.length;

// ---------- sheet helpers ----------
function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, NCOLS).setValues([HEADERS]).setFontWeight("bold");
    sh.setFrozenRows(1);
    sh.getRange("A:E").setNumberFormat("@"); // sizes like "10/12" stay text, not dates
    sh.getRange("I:J").setNumberFormat("@");
  }
  return sh;
}
function readRows_(sh) {
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, NCOLS).getValues();
}
const norm_ = (s) => String(s || "").trim().toLowerCase();
function findIdx_(rows, name) {
  const n = norm_(name);
  if (!n) return -1;
  return rows.findIndex((r) => norm_(r[C.name]) === n);
}
function iso_(v) { return !v ? "" : v instanceof Date ? v.toISOString() : String(v); }
function clean_(s, max) { return String(s == null ? "" : s).trim().slice(0, max).replace(/^[=+@]+/, ""); }
function hash_(s) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8);
  return bytes.map((b) => ((b + 256) % 256).toString(16).padStart(2, "0")).join("");
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function setCells_(sh, idx, values) { // values: { colIndex: value }
  Object.keys(values).forEach((c) => sh.getRange(idx + 2, Number(c) + 1).setValue(values[c]));
}
function sizesOf_(r) { return { name: String(r[C.name]), top: String(r[C.top]), bottom: String(r[C.bottom]), notes: String(r[C.notes]) }; }

// ---------- hidden, scrambled draw storage ----------
function xor_(bytes, key) { return bytes.map((b, i) => (b ^ key[i % key.length]) << 24 >> 24); }
function saveDraw_(map) {
  const props = PropertiesService.getScriptProperties();
  if (!map) { props.deleteProperty("draw"); props.deleteProperty("drawKey"); return; }
  const key = Utilities.newBlob(Utilities.getUuid() + Utilities.getUuid()).getBytes();
  const data = Utilities.newBlob(JSON.stringify(map)).getBytes();
  props.setProperty("drawKey", Utilities.base64Encode(key));
  props.setProperty("draw", Utilities.base64Encode(xor_(data, key)));
}
function loadDraw_() {
  const props = PropertiesService.getScriptProperties();
  const d = props.getProperty("draw"), k = props.getProperty("drawKey");
  if (!d || !k) return null;
  const bytes = xor_(Utilities.base64Decode(d), Utilities.base64Decode(k));
  return JSON.parse(Utilities.newBlob(bytes).getDataAsString());
}
function matchFor_(draw, name) {
  if (!draw) return "";
  const n = norm_(name);
  const g = Object.keys(draw).find((k) => norm_(k) === n);
  return g ? draw[g] : "";
}

// ---------- the draw ----------
function shuffle_(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; }
  return a;
}
function drawNames_(names, partners, avoidMutual) { // partners: { name: partnerName }
  const blocked = (g, r) => norm_(partners[g]) === norm_(r) || norm_(partners[r]) === norm_(g);
  const attempt = (noMutual) => {
    for (let t = 0; t < 50000; t++) {
      const r = shuffle_(names.slice());
      const m = {};
      names.forEach((g, i) => (m[g] = r[i]));
      if (names.every((g) => m[g] !== g && !blocked(g, m[g]) && !(noMutual && m[m[g]] === g))) return m;
    }
    return null;
  };
  return (avoidMutual && attempt(true)) || attempt(false);
}

// ---------- web app ----------
function doGet(e) {
  const p = (e && e.parameter) || {};
  const rows = readRows_(getSheet_()).filter((r) => r[C.name] !== "");

  if (p.action === "salt") {
    const i = findIdx_(rows, p.name);
    if (i === -1) return json_({ ok: false, error: "not found" });
    return json_({ ok: true, salt: String(rows[i][C.salt]) });
  }

  // Public list: names and progress only. Sizes are shown only to your Secret Santa.
  const people = rows.map((r) => ({
    name: String(r[C.name]),
    partner: String(r[C.partner]),
    joined: !!r[C.auth],
    hasSizes: !!(r[C.top] || r[C.bottom]),
    viewed: iso_(r[C.viewed]),
  }));
  return json_({ ok: true, people: people, drawn: !!PropertiesService.getScriptProperties().getProperty("draw") });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const b = JSON.parse(e.postData.contents);
    const sh = getSheet_();
    const rows = readRows_(sh);
    const a = String(b.action || "");

    // ----- organizer actions -----
    if (a.indexOf("admin_") === 0) {
      if (ADMIN_CODE === "CHANGE-ME") return json_({ ok: false, error: "Set ADMIN_CODE in the Apps Script first." });
      if (String(b.admin || "") !== ADMIN_CODE) return json_({ ok: false, error: "wrong organizer password" });

      if (a === "admin_check") return json_({ ok: true });

      if (a === "admin_people") {
        if (loadDraw_()) return json_({ ok: false, error: "Names were already drawn. Undo the draw first." });
        const list = (b.people || []).map((x) => ({ name: clean_(x.name, 40), partner: clean_(x.partner, 40) })).filter((x) => x.name);
        const out = list.map((x) => {
          const i = findIdx_(rows, x.name);
          const row = i === -1 ? new Array(NCOLS).fill("") : rows[i].slice();
          row[C.name] = x.name;
          row[C.partner] = x.partner;
          return row;
        });
        if (rows.length) sh.getRange(2, 1, rows.length, NCOLS).clearContent();
        if (out.length) sh.getRange(2, 1, out.length, NCOLS).setValues(out);
        return json_({ ok: true });
      }

      if (a === "admin_draw") {
        const named = rows.filter((r) => r[C.name] !== "");
        if (named.length < 3) return json_({ ok: false, error: "Add at least 3 people first." });
        const names = named.map((r) => String(r[C.name]));
        const partners = {};
        named.forEach((r) => (partners[String(r[C.name])] = String(r[C.partner])));
        const m = drawNames_(names, partners, b.avoidMutual !== false);
        if (!m) return json_({ ok: false, error: "There's no way to draw names with these partner rules. Try removing a partner pairing." });
        saveDraw_(m);
        if (rows.length) sh.getRange(2, C.viewed + 1, rows.length, 1).clearContent();
        return json_({ ok: true });
      }

      if (a === "admin_undraw") {
        saveDraw_(null);
        if (rows.length) sh.getRange(2, C.viewed + 1, rows.length, 1).clearContent();
        return json_({ ok: true });
      }

      if (a === "admin_reset") { // forgot secret shrimp: their match stays the same
        const i = findIdx_(rows, b.name);
        if (i === -1) return json_({ ok: false, error: "not found" });
        setCells_(sh, i, { [C.joined]: "", [C.salt]: "", [C.auth]: "" });
        return json_({ ok: true });
      }
      return json_({ ok: false, error: "unknown action" });
    }

    // ----- family actions -----
    const i = findIdx_(rows, b.name);
    if (i === -1) return json_({ ok: false, error: "That name isn't on the list." });
    const r = rows[i];
    const draw = loadDraw_();
    const meResult = (row) => {
      const recv = matchFor_(draw, row[C.name]);
      const j = recv ? findIdx_(rows, recv) : -1;
      return json_({ ok: true, me: sizesOf_(row), match: j === -1 ? null : sizesOf_(rows[j]) });
    };
    const applySizes = (row) => {
      row[C.top] = clean_(b.top, 40);
      row[C.bottom] = clean_(b.bottom, 40);
      row[C.notes] = clean_(b.notes, 500);
      row[C.updated] = new Date();
      setCells_(sh, i, { [C.top]: row[C.top], [C.bottom]: row[C.bottom], [C.notes]: row[C.notes], [C.updated]: row[C.updated] });
    };

    if (a === "signup") {
      if (r[C.auth]) return json_({ ok: false, error: "taken" });
      if (!b.salt || !b.auth) return json_({ ok: false, error: "missing data" });
      setCells_(sh, i, { [C.salt]: String(b.salt).slice(0, 100), [C.auth]: hash_(b.auth), [C.joined]: new Date() });
      applySizes(r);
      return meResult(r);
    }

    if (!r[C.auth] || hash_(b.auth || "") !== String(r[C.auth])) return json_({ ok: false, error: "not signed in" });

    if (a === "me") return meResult(r);
    if (a === "sizes") { applySizes(r); return meResult(r); }
    if (a === "viewed") {
      if (!r[C.viewed]) setCells_(sh, i, { [C.viewed]: new Date() });
      return json_({ ok: true });
    }
    return json_({ ok: false, error: "unknown action" });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
