// Shared helpers for the PJ swap pages.
(function () {
  const cfg = globalThis.PJ_CONFIG || {};
  const te = new TextEncoder();
  const td = new TextDecoder();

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
  const cat = (a, b) => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };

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

  // ---------- crypto ----------
  // The passcode unlocks a private key. Matches are locked with each person's
  // public key, so only the person who knows the secret shrimp can read theirs.
  async function derive(pass, salt) {
    const base = await crypto.subtle.importKey("raw", te.encode(pass), "PBKDF2", false, ["deriveBits"]);
    const bits = new Uint8Array(await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt, iterations: 150000, hash: "SHA-256" }, base, 512));
    const wrapKey = await crypto.subtle.importKey("raw", bits.slice(0, 32), "AES-GCM", false, ["encrypt", "decrypt"]);
    return { wrapKey, auth: enc(bits.slice(32)) };
  }
  const RSA = { name: "RSA-OAEP", hash: "SHA-256" };

  async function createAccount(pass) {
    const kp = await crypto.subtle.generateKey(
      { ...RSA, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) }, true, ["encrypt", "decrypt"]);
    const pub = new Uint8Array(await crypto.subtle.exportKey("spki", kp.publicKey));
    const priv = new Uint8Array(await crypto.subtle.exportKey("pkcs8", kp.privateKey));
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const { wrapKey, auth } = await derive(pass, salt);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, wrapKey, priv));
    return { publicKey: enc(pub), salt: enc(salt), locked: enc(cat(iv, ct)), auth, priv: enc(priv) };
  }

  // Throws if the passcode is wrong.
  async function unlock(pass, saltB64, lockedB64) {
    const { wrapKey, auth } = await derive(pass, dec(saltB64));
    const all = dec(lockedB64);
    const priv = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, wrapKey, all.slice(12)));
    return { auth, priv: enc(priv) };
  }

  async function sealMatch(pubB64, obj) {
    const key = await crypto.subtle.importKey("spki", dec(pubB64), RSA, false, ["encrypt"]);
    return enc(new Uint8Array(await crypto.subtle.encrypt(RSA, key, te.encode(JSON.stringify(obj)))));
  }
  async function openMatch(privB64, ctB64) {
    const key = await crypto.subtle.importKey("pkcs8", dec(privB64), RSA, false, ["decrypt"]);
    return JSON.parse(td.decode(await crypto.subtle.decrypt(RSA, key, dec(ctB64))));
  }

  // ---------- the draw ----------
  function randInt(n) {
    const a = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / n) * n;
    let x;
    do { crypto.getRandomValues(a); x = a[0]; } while (x >= limit);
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
    blockedPairs.forEach(([a, b]) => { blocked.add(a + "\u0000" + b); blocked.add(b + "\u0000" + a); });
    const attempt = (noMutual) => {
      for (let t = 0; t < 50000; t++) {
        const r = shuffle(names.slice());
        const m = new Map(names.map((g, i) => [g, r[i]]));
        let ok = true;
        for (const [g, x] of m) {
          if (g === x || blocked.has(g + "\u0000" + x) || (noMutual && m.get(x) === g)) { ok = false; break; }
        }
        if (ok) return m;
      }
      return null;
    };
    return (avoidMutual && attempt(true)) || attempt(false);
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
    cfg, SHRIMP, normWord, passcode, createAccount, unlock, sealMatch, openMatch,
    drawNames, get, post, findPerson, hasSizes, fmtDate, store, norm,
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
