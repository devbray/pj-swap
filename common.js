// Shared helpers for the PJ swap pages.
(function () {
  const cfg = globalThis.PJ_CONFIG || {};

  // ---------- base64url ----------
  const enc = (bytes) => {
    let s = "";
    bytes.forEach((b) => (s += String.fromCharCode(b)));
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const dec = (str) => {
    str = str.replace(/-/g, "+").replace(/_/g, "/");
    str += "=".repeat((4 - (str.length % 4)) % 4);
    return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
  };

  // ---------- personal link tokens ----------
  // Each link carries its own random key, so a match is never stored anywhere
  // except inside that one person's link. The part after "#" is never sent to
  // any server (not GitHub, not Google, not text-message previews).
  async function sealToken(obj) {
    const key = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const k = await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]);
    const ct = new Uint8Array(
      await crypto.subtle.encrypt({ name: "AES-GCM", iv }, k, new TextEncoder().encode(JSON.stringify(obj)))
    );
    const all = new Uint8Array(28 + ct.length);
    all.set(key, 0);
    all.set(iv, 16);
    all.set(ct, 28);
    return enc(all);
  }

  async function openToken(token) {
    const all = dec(decodeURIComponent(token).trim());
    if (all.length < 29) throw new Error("short");
    const k = await crypto.subtle.importKey("raw", all.slice(0, 16), "AES-GCM", false, ["decrypt"]);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(16, 28) }, k, all.slice(28));
    const o = JSON.parse(new TextDecoder().decode(pt));
    if (!o.g || !o.r) throw new Error("bad");
    return o; // { g: giver, r: receiver, y: year }
  }

  // ---------- the draw ----------
  function randInt(n) {
    const a = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    let x;
    do {
      crypto.getRandomValues(a);
      x = a[0];
    } while (x >= limit);
    return x % n;
  }
  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = randInt(i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  // names: ["Ann", ...]; blockedPairs: [["Ann","Bob"], ...] (blocked both ways)
  // Returns Map giver -> receiver, or null if impossible.
  function drawNames(names, blockedPairs, avoidMutual) {
    const blocked = new Set();
    blockedPairs.forEach(([a, b]) => {
      blocked.add(a + "\u0000" + b);
      blocked.add(b + "\u0000" + a);
    });
    const attempt = (noMutual) => {
      for (let t = 0; t < 50000; t++) {
        const r = shuffle(names.slice());
        const m = new Map(names.map((g, i) => [g, r[i]]));
        let ok = true;
        for (const [g, x] of m) {
          if (g === x || blocked.has(g + "\u0000" + x) || (noMutual && m.get(x) === g)) {
            ok = false;
            break;
          }
        }
        if (ok) return m;
      }
      return null;
    };
    return (avoidMutual && attempt(true)) || attempt(false);
  }

  // ---------- Google Sheet API ----------
  async function list() {
    const url = cfg.apiUrl + (cfg.apiUrl.includes("?") ? "&" : "?") + "action=list&t=" + Date.now();
    const r = await fetch(url);
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || "error");
    return j.people || [];
  }
  async function post(body) {
    const r = await fetch(cfg.apiUrl, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
    });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || "error");
    return j;
  }

  // ---------- small utils ----------
  const norm = (s) => String(s || "").trim().toLowerCase();
  const findPerson = (people, name) => people.find((p) => norm(p.name) === norm(name));
  const hasSizes = (p) => !!(p && (p.top || p.bottom));
  function fmtDate(iso) {
    try {
      return new Date(iso).toLocaleString([], {
        weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
      });
    } catch (e) {
      return iso;
    }
  }
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  };

  globalThis.PJ = { cfg, sealToken, openToken, drawNames, list, post, findPerson, hasSizes, fmtDate, store, norm };

  // ---------- gentle snow ----------
  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", () => {
      if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const snow = document.createElement("div");
      snow.className = "snow";
      snow.setAttribute("aria-hidden", "true");
      for (let i = 0; i < 28; i++) {
        const f = document.createElement("span");
        const size = 3 + Math.random() * 5;
        f.style.left = Math.random() * 100 + "%";
        f.style.width = f.style.height = size + "px";
        f.style.animationDuration = 9 + Math.random() * 10 + "s";
        f.style.animationDelay = -Math.random() * 18 + "s";
        f.style.opacity = 0.35 + Math.random() * 0.5;
        snow.appendChild(f);
      }
      document.body.prepend(snow);
    });
  }
})();
