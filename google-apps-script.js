// =====================================================================
//  Christmas PJ Swap: Google Sheet backend
//
//  1. Change ADMIN_CODE below to your own organizer password.
//  2. Paste this whole file into Extensions > Apps Script in your Google
//     Sheet, then Deploy > New deployment > Web app
//     (Execute as: Me, Who has access: Anyone).
//
//  The sheet stores names, sizes and locked (scrambled) data. Matches are
//  locked with each person's secret shrimp, so nobody can read them in
//  the sheet, not even the organizer.
// =====================================================================

const ADMIN_CODE = "CHANGE-ME"; // <-- your organizer password

const SHEET_NAME = "People";
const HEADERS = [
  "Name", "Partner", "Top size", "Bottom size", "Notes",
  "Joined", "Sizes updated", "Saw match",
  "Public key", "Locked key", "Salt", "Auth", "Match (locked)",
];
const C = { name: 0, partner: 1, top: 2, bottom: 3, notes: 4, joined: 5, updated: 6, viewed: 7,
            pub: 8, locked: 9, salt: 10, auth: 11, match: 12 };
const NCOLS = HEADERS.length;

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.getRange(1, 1, 1, NCOLS).setValues([HEADERS]).setFontWeight("bold");
    sh.setFrozenRows(1);
    sh.getRange("A:E").setNumberFormat("@"); // sizes like "10/12" stay text, not dates
    sh.getRange("I:M").setNumberFormat("@");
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
  return rows.findIndex((r) => norm_(r[C.name]) === n);
}
function iso_(v) {
  if (!v) return "";
  if (v instanceof Date) return v.toISOString();
  return String(v);
}
function clean_(s, max) {
  return String(s == null ? "" : s).trim().slice(0, max).replace(/^[=+@]+/, "");
}
function hash_(s) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s), Utilities.Charset.UTF_8);
  return bytes.map((b) => ((b + 256) % 256).toString(16).padStart(2, "0")).join("");
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function setCells_(sh, idx, values) { // values: { colIndex: value }
  Object.keys(values).forEach((c) => sh.getRange(idx + 2, Number(c) + 1).setValue(values[c]));
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  const sh = getSheet_();
  const rows = readRows_(sh).filter((r) => r[C.name] !== "");

  if (p.action === "person") {
    const i = findIdx_(rows, p.name);
    if (i === -1) return json_({ ok: false, error: "not found" });
    const r = rows[i];
    return json_({ ok: true, salt: String(r[C.salt]), locked: String(r[C.locked]), match: String(r[C.match]) });
  }

  const people = rows.map((r) => ({
    name: String(r[C.name]),
    partner: String(r[C.partner]),
    top: String(r[C.top]),
    bottom: String(r[C.bottom]),
    notes: String(r[C.notes]),
    joined: iso_(r[C.joined]),
    updated: iso_(r[C.updated]),
    viewed: iso_(r[C.viewed]),
    publicKey: String(r[C.pub]),
    hasMatch: !!r[C.match],
  }));
  return json_({ ok: true, people: people, drawn: people.some((x) => x.hasMatch) });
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
        if (rows.some((r) => r[C.match])) return json_({ ok: false, error: "Names were already drawn. Undo the draw first." });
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
        const m = b.matches || {};
        const named = rows.filter((r) => r[C.name] !== "");
        for (const r of named) {
          if (!r[C.pub]) return json_({ ok: false, error: r[C.name] + " hasn't joined yet." });
          if (!m[String(r[C.name])]) return json_({ ok: false, error: "missing match for " + r[C.name] });
        }
        rows.forEach((r, i) => {
          if (r[C.name] === "") return;
          sh.getRange(i + 2, C.match + 1).setValue(String(m[String(r[C.name])]));
          sh.getRange(i + 2, C.viewed + 1).setValue("");
        });
        return json_({ ok: true });
      }

      if (a === "admin_undraw") {
        if (rows.length) {
          sh.getRange(2, C.match + 1, rows.length, 1).clearContent();
          sh.getRange(2, C.viewed + 1, rows.length, 1).clearContent();
        }
        return json_({ ok: true });
      }

      if (a === "admin_reset") {
        const i = findIdx_(rows, b.name);
        if (i === -1) return json_({ ok: false, error: "not found" });
        const v = {};
        [C.joined, C.viewed, C.pub, C.locked, C.salt, C.auth, C.match].forEach((c) => (v[c] = ""));
        setCells_(sh, i, v);
        return json_({ ok: true });
      }
      return json_({ ok: false, error: "unknown action" });
    }

    // ----- family actions -----
    const i = findIdx_(rows, b.name);
    if (i === -1) return json_({ ok: false, error: "That name isn't on the list." });
    const r = rows[i];
    const sizes = () => ({
      [C.top]: clean_(b.top, 40),
      [C.bottom]: clean_(b.bottom, 40),
      [C.notes]: clean_(b.notes, 500),
      [C.updated]: new Date(),
    });

    if (a === "signup") {
      if (r[C.pub]) return json_({ ok: false, error: "taken" });
      if (!b.publicKey || !b.locked || !b.salt || !b.auth) return json_({ ok: false, error: "missing data" });
      const v = sizes();
      v[C.pub] = String(b.publicKey).slice(0, 2000);
      v[C.locked] = String(b.locked).slice(0, 4000);
      v[C.salt] = String(b.salt).slice(0, 100);
      v[C.auth] = hash_(b.auth);
      v[C.joined] = new Date();
      setCells_(sh, i, v);
      return json_({ ok: true });
    }

    if (!r[C.auth] || hash_(b.auth || "") !== String(r[C.auth])) return json_({ ok: false, error: "not signed in" });

    if (a === "sizes") { setCells_(sh, i, sizes()); return json_({ ok: true }); }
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
