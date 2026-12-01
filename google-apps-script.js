// =====================================================================
//  Christmas PJ Swap: Google Sheet backend
//  Paste this whole file into Extensions > Apps Script in your Google
//  Sheet, then Deploy > New deployment > Web app
//  (Execute as: Me, Who has access: Anyone).
//
//  The sheet only stores names, sizes, and when each link was first
//  opened. It never stores who has whom.
// =====================================================================

const SHEET_NAME = "Sizes";
const HEADERS = ["Name", "Top size", "Bottom size", "Notes", "First opened", "Last updated"];

function getSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange("A:D").setNumberFormat("@"); // keep sizes like "10/12" as text, not dates
  }
  return sh;
}

function iso_(v) {
  if (!v) return "";
  if (v instanceof Date) return v.toISOString();
  return String(v);
}

function clean_(s, max) {
  return String(s == null ? "" : s).trim().slice(0, max).replace(/^[=+@]+/, "");
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  const values = getSheet_().getDataRange().getValues();
  const people = values.slice(1).filter((r) => r[0] !== "").map((r) => ({
    name: String(r[0]),
    top: String(r[1]),
    bottom: String(r[2]),
    notes: String(r[3]),
    opened: iso_(r[4]),
    updated: iso_(r[5]),
  }));
  return json_({ ok: true, people: people });
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const body = JSON.parse(e.postData.contents);
    const name = clean_(body.name, 40);
    if (!name) return json_({ ok: false, error: "missing name" });

    const sh = getSheet_();
    const values = sh.getDataRange().getValues();
    let rowNum = -1;
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][0]).trim().toLowerCase() === name.toLowerCase()) { rowNum = i + 1; break; }
    }
    if (rowNum === -1) {
      sh.appendRow([name, "", "", "", "", ""]);
      rowNum = sh.getLastRow();
    }

    if (body.action === "open") {
      const cell = sh.getRange(rowNum, 5);
      const prev = cell.getValue();
      if (!prev) cell.setValue(new Date());
      return json_({ ok: true, firstOpened: iso_(prev) });
    }

    if (body.action === "sizes") {
      sh.getRange(rowNum, 2, 1, 3).setValues([[
        clean_(body.top, 40),
        clean_(body.bottom, 40),
        clean_(body.notes, 500),
      ]]);
      sh.getRange(rowNum, 6).setValue(new Date());
      return json_({ ok: true });
    }

    return json_({ ok: false, error: "unknown action" });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
