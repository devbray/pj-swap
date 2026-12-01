// Shared helpers for the PJ swap pages.
(function () {
  const cfg = globalThis.PJ_CONFIG || {};
  const te = new TextEncoder();

  // ---------- base64url ----------
  const enc = (bytes) => {
    let s = "";
    for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  };
  const dec = (str) => {
    str = String(str).replace(/-/g, "+").replace(/_/g, "/");
    str += "=".repeat((4 - (str.length % 4)) % 4);
    return Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
  };

  // ---------- secret shrimp ----------
  const SHRIMP = [
    { id: "ruby", label: "Ruby", hue: -20, bg: "#ffd3d6" },
    { id: "tangerine", label: "Tangerine", hue: 12, bg: "#ffe0c4" },
    { id: "lemon", label: "Lemon", hue: 40, bg: "#fff3b0" },
    { id: "lime", label: "Lime", hue: 75, bg: "#e3f7c2" },
    { id: "mint", label: "Mint", hue: 130, bg: "#ccf3e2" },
    { id: "sky", label: "Sky", hue: 170, bg: "#cdeefc" },
    { id: "blueberry", label: "Blueberry", hue: 205, bg: "#d3dcff" },
    { id: "grape", label: "Grape", hue: 250, bg: "#e6d6ff" },
    { id: "bubblegum", label: "Bubblegum", hue: 300, bg: "#ffd6f0" },
  ];
  // "Sir Pinchington!" -> "sirpinchington"
  const normWord = (s) => String(s || "").normalize("NFKD").toLowerCase().replace(/[^a-z0-9]/g, "");
  const passcode = (shrimpId, shrimpName) => shrimpId + "|" + normWord(shrimpName);

  // ---------- secret shrimp -> sign-in token ----------
  // The secret shrimp itself is never sent anywhere. The phone turns it into a
  // long token, and the sheet only keeps a fingerprint of that token.
  const newSalt = () => enc(crypto.getRandomValues(new Uint8Array(16)));
  async function authFor(pass, saltB64) {
    const base = await crypto.subtle.importKey("raw", te.encode(pass), "PBKDF2", false, ["deriveBits"]);
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: dec(saltB64), iterations: 150000, hash: "SHA-256" }, base, 256);
    return enc(new Uint8Array(bits));
  }

  // ---------- Google Sheet API ----------
  async function get(params) {
    const q = new URLSearchParams({ ...params, t: Date.now() }).toString();
    const r = await fetch(cfg.apiUrl + (cfg.apiUrl.includes("?") ? "&" : "?") + q);
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || "error");
    return j;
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
      return new Date(iso).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
    } catch (e) { return iso; }
  }
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} },
  };

  globalThis.PJ = {
    cfg, SHRIMP, normWord, passcode, newSalt, authFor, get, post, findPerson, hasSizes, fmtDate, store, norm,
  };

  // ---------- floating bubbles ----------
  if (typeof document !== "undefined") {
    document.addEventListener("DOMContentLoaded", () => {
      if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      const box = document.createElement("div");
      box.className = "bubbles";
      box.setAttribute("aria-hidden", "true");
      for (let i = 0; i < 22; i++) {
        const b = document.createElement("span");
        const size = 6 + Math.random() * 16;
        b.style.left = Math.random() * 100 + "%";
        b.style.width = b.style.height = size + "px";
        b.style.animationDuration = 12 + Math.random() * 14 + "s";
        b.style.animationDelay = -Math.random() * 24 + "s";
        box.appendChild(b);
      }
      document.body.prepend(box);
    });
  }
})();
