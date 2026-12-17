// APxxPlug remote protocol v1, controller side: keys, envelope, signatures, links, data checks, MQTT codec, patterns.
// The spec is docs/PROTOCOL.md in the app repository. No DOM here: the page (assets/app.js) and tools/vectors.mjs both load it.
const enc = new TextEncoder(), dec = new TextDecoder("utf-8", { fatal: true });
const subtle = globalThis.crypto.subtle;
export const utf8 = s => enc.encode(s);
export const cat = (...parts) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let i = 0; for (const p of parts) { out.set(p, i); i += p.length; }
  return out;
};
export const random = n => globalThis.crypto.getRandomValues(new Uint8Array(n));

// ---------------------------------------------------------------- base64url without padding
export function b64u(bytes) {
  let s = ""; for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function unb64u(s) {
  if (typeof s !== "string" || !/^[\w-]*$/.test(s) || s.length % 4 === 1) throw new Error("not base64url");
  return Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
}

// ---------------------------------------------------------------- keys (spec: Keys)
export const sha256 = async b => new Uint8Array(await subtle.digest("SHA-256", b));
/** id of a public key, and room of the owner key: b64u(SHA-256(pk)[0..12]). */
export const idOf = async pk => b64u((await sha256(pk)).slice(0, 12));
export async function hkdf(ikm, salt, info, len) {
  const k = await subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info: utf8(info) }, k, len * 8));
}
export const PBKDF2_ROUNDS = 600000;
/** K of a password room. Slow on purpose (600 000 rounds): show a busy state while it runs. */
export async function passwordKey(password, room, rounds = PBKDF2_ROUNDS) {
  const k = await subtle.importKey("raw", utf8(password.normalize("NFC")), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: cat(utf8("apxxplug v1 pw"), room), iterations: rounds }, k, 256));
}
const aesKey = raw => subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
/** EK and the two topics from K. room: the raw 12 bytes. */
export async function roomKeys(K, room) {
  const ekRaw = await hkdf(K, room, "apxxplug v1 seal", 32);
  return {
    ekRaw, ek: await aesKey(ekRaw),
    O: b64u(await hkdf(K, room, "apxxplug v1 topic o", 12)),
    C: b64u(await hkdf(K, room, "apxxplug v1 topic c", 12)),
  };
}
const P256 = { namedCurve: "P-256" };
/** The private key as ECDSA (hello signatures) and as ECDH (pairwise key): one key pair per join, as the spec's table says. */
async function controllerFromJwk(jwk) {
  const { kty, crv, x, y, d } = jwk, base = { kty, crv, x, y, d };
  const pk = cat([4], unb64u(x), unb64u(y));
  return {
    sign: await subtle.importKey("jwk", base, { name: "ECDSA", ...P256 }, false, ["sign"]),
    ecdh: await subtle.importKey("jwk", base, { name: "ECDH", ...P256 }, false, ["deriveBits"]),
    pk, id: await idOf(pk),
  };
}
export async function newController() {
  const kp = await subtle.generateKey({ name: "ECDSA", ...P256 }, true, ["sign", "verify"]);
  return controllerFromJwk(await subtle.exportKey("jwk", kp.privateKey)); // the extractable copy goes out of scope here
}
/** For test vectors: a controller from a raw private scalar and its public key. */
export const controllerFromRaw = (d, pk) => controllerFromJwk({ kty: "EC", crv: "P-256", d: b64u(cat(new Uint8Array(32 - d.length), d)), x: b64u(pk.slice(1, 33)), y: b64u(pk.slice(33, 65)) });
/** PK = HKDF(Z, room || run, "apxxplug v1 pair", 32), Z = ECDH X coordinate of our key and the owner's run key ek. */
export async function pairKey(ecdhPrivate, ekRaw, room, run) {
  const pub = await subtle.importKey("raw", ekRaw, { name: "ECDH", ...P256 }, false, []);
  const z = new Uint8Array(await subtle.deriveBits({ name: "ECDH", public: pub }, ecdhPrivate, 256));
  const raw = await hkdf(z, cat(room, run), "apxxplug v1 pair", 32);
  return { raw, key: await aesKey(raw) };
}

// ---------------------------------------------------------------- envelope (spec: Envelope)
export const BUCKETS = [256, 1024, 4096, 16384];
export const WIRE_SIZES = BUCKETS.map(b => 12 + b + 16);
export function pad(body) {
  const bucket = BUCKETS.find(b => 2 + body.length <= b);
  if (!bucket) throw new Error("too big");
  const p = new Uint8Array(bucket);
  p[0] = body.length >> 8; p[1] = body.length & 255; p.set(body, 2);
  return p;
}
export function unpad(p) {
  const len = (p[0] << 8) | p[1];
  return 2 + len <= p.length ? p.slice(2, 2 + len) : null;
}
/** IV || AES-256-GCM(key, IV, AAD = topic, padded body). */
export async function seal(key, topic, body, iv = random(12)) {
  const ct = new Uint8Array(await subtle.encrypt({ name: "AES-GCM", iv, additionalData: utf8(topic) }, key, pad(body)));
  return cat(iv, ct);
}
/** The body, or null for a wrong size, key or topic, or a bad length. */
export async function open(key, topic, payload) {
  if (!WIRE_SIZES.includes(payload.length)) return null;
  try {
    return unpad(new Uint8Array(await subtle.decrypt({ name: "AES-GCM", iv: payload.slice(0, 12), additionalData: utf8(topic) }, key, payload.slice(12))));
  } catch { return null; }
}

// ---------------------------------------------------------------- JSON and signed bodies
const isObj = v => v !== null && typeof v === "object" && !Array.isArray(v);
const depth = v => v !== null && typeof v === "object" ? 1 + Math.max(0, ...Object.values(v).map(depth)) : 0;
/** An object of nesting depth <= 8 from UTF-8 bytes or text, or null. */
export function parseJson(src) {
  try {
    const v = JSON.parse(typeof src === "string" ? src : dec.decode(src));
    return isObj(v) && depth(v) <= 8 ? v : null;
  } catch { return null; }
}
const signedText = (topic, d) => cat(utf8(topic), [0x0a], utf8(d));
/** {"d", "pk", "sig"} as JSON bytes; signature over topic || 0x0A || d. */
export async function signBody(signer, topic, data) {
  const d = JSON.stringify(data);
  const sig = new Uint8Array(await subtle.sign({ name: "ECDSA", hash: "SHA-256" }, signer.sign, signedText(topic, d)));
  return utf8(JSON.stringify({ d, pk: b64u(signer.pk), sig: b64u(sig) }));
}
/** {id: hash of pk, data} of a signed body that checks, else null. Owner messages: the caller compares id with the room. */
export async function verifyBody(topic, body) {
  try {
    if (!body || typeof body.d !== "string") return null;
    const pk = unb64u(body.pk), sig = unb64u(body.sig);
    if (pk.length !== 65 || pk[0] !== 4 || sig.length !== 64) return null;
    const key = await subtle.importKey("raw", pk, { name: "ECDSA", ...P256 }, false, ["verify"]);
    if (!await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, sig, signedText(topic, body.d))) return null;
    const data = parseJson(body.d);
    return data && { id: await idOf(pk), data };
  } catch { return null; }
}

// ---------------------------------------------------------------- links and brokers (spec: Links)
export const DEFAULT_BROKERS = ["wss://broker.hivemq.com:8884/mqtt", "wss://broker.emqx.io:8084/mqtt"];
export const okBroker = u => typeof u === "string" && /^wss?:\/\/[^\s#"<>\\]{1,200}$/.test(u);
const ROOM_RE = /^[\w-]{16}$/, K_RE = /^[\w-]{43}$/;
/** {r, k, pw, b} from any text holding a room link (any scheme and host, or a bare fragment), or null. */
export function readLink(text) {
  const s = String(text ?? "").trim(), h = s.indexOf("#");
  const q = new URLSearchParams(h >= 0 ? s.slice(h + 1) : s);
  const r = q.getAll("r"), k = q.getAll("k"), p = q.getAll("p"), b = q.getAll("b");
  if (r.length !== 1 || !ROOM_RE.test(r[0]) || k.length + p.length !== 1) return null;
  if ((k.length && !K_RE.test(k[0])) || (p.length && p[0] !== "")) return null;
  if (b.length > 8 || !b.every(okBroker)) return null; // one bad b rejects the link
  return { r: r[0], k: k[0] ?? null, pw: p.length === 1, b };
}
export const linkFragment = l => `r=${l.r}${l.k ? "&k=" + l.k : "&p"}${l.b.map(u => "&b=" + encodeURIComponent(u)).join("")}`;

// ---------------------------------------------------------------- owner data, checked (spec: Owner messages)
// Wrong types fall back to defaults, numbers are clamped, text and lists are cut. Missing required fields: null.
const cut = (s, n) => [...s].slice(0, n).join("");
/** One line: control characters and runs of whitespace become one space. */
export const line = (s, n) => typeof s === "string" ? cut(s.replace(/[\s\p{Cc}]+/gu, " ").trim(), n).trim() : "";
const para = (s, n) => typeof s === "string" ? cut(s.replace(/[^\P{Cc}\n]/gu, "").trim(), n) : "";
const num = (v, lo, hi, def) => Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def;
const int = (v, lo, hi, def) => Number.isInteger(v) ? Math.min(hi, Math.max(lo, v)) : def;
const list = (v, n) => Array.isArray(v) ? v.slice(0, n) : [];
const words = (v, n, len) => list(v, n).filter(x => typeof x === "string").map(x => cut(x, len));
export const r3 = x => Math.round(x * 1000) / 1000;

export const SHAPES = ["CONSTANT", "SINE", "TRIANGLE", "SQUARE", "SAW_UP", "SAW_DOWN", "PULSE", "HEARTBEAT", "STAIRS", "RANDOM_SMOOTH", "RANDOM_STEP"];
export const ENVS = ["NONE", "WAVE", "BUILD", "RANDOM"];
/** A pattern with every field in range. An unknown shape or envelope renders as CONSTANT / NONE. */
export function readPattern(p) {
  if (!isObj(p)) return null;
  return {
    name: line(p.name, 32), shape: SHAPES.includes(p.shape) ? p.shape : "CONSTANT",
    period: num(p.period, 0.05, 600, 2), low: num(p.low, 0, 1, 0), high: num(p.high, 0, 1, 1), duty: num(p.duty, 0, 1, 0.5),
    steps: int(p.steps, 1, 32, 4), envelope: ENVS.includes(p.envelope) ? p.envelope : "NONE",
    envelopePeriod: num(p.envelopePeriod, 0.05, 3600, 30), depth: num(p.depth, 0, 1, 0.5), jitter: num(p.jitter, 0, 1, 0),
  };
}
const TOY_ID = /^[A-Za-z0-9._-]{1,32}$/;
const toyList = (v, n) => { const seen = new Set(); return list(v, n).filter(x => isObj(x) && typeof x.id === "string" && TOY_ID.test(x.id) && !seen.has(x.id) && seen.add(x.id)); };
const OUTS = ["vibrate", "rotate", "oscillate", "constrict", "temperature", "led", "position", "hw_position_with_duration", "spray"];

/** Common fields of every owner message: t, run, n. */
export const readHead = d => typeof d.t === "string" && typeof d.run === "string" && ROOM_RE.test(d.run) && Number.isInteger(d.n) && d.n > 0;

export function readInfo(d) {
  if (!Number.isInteger(d.v) || typeof d.ek !== "string" || !Array.isArray(d.toys)) return null;
  let ekRaw; try { ekRaw = unb64u(d.ek); } catch { return null; }
  if (ekRaw.length !== 65 || ekRaw[0] !== 4) return null;
  return {
    v: d.v, caps: words(d.caps, 16, 16), name: line(d.name, 32), desc: para(d.desc, 300), ek: d.ek, ekRaw, max: int(d.max, 1, 32, 32),
    presets: list(d.presets, 32).map(readPattern), // null stays in place: presets are picked by index
    toys: toyList(d.toys, 16).map(x => ({
      id: x.id, name: line(x.name, 32), kind: line(x.kind, 32), cap: num(x.cap, 0, 1, 1),
      features: list(x.features, 16).filter(f => isObj(f) && Number.isInteger(f.i) && f.i >= 0 && f.i <= 255 && OUTS.includes(f.out))
        .map(f => ({ i: f.i, out: f.out, steps: int(f.steps, 1, 10000, 100) })),
    })),
  };
}

export function readState(d) {
  if (!Array.isArray(d.ctl) || !Array.isArray(d.toys)) return null;
  return {
    ctl: list(d.ctl, 32).filter(c => isObj(c) && typeof c.id === "string" && ROOM_RE.test(c.id))
      .map(c => ({ id: c.id, name: line(c.name, 32), ack: int(c.ack, -1, Number.MAX_SAFE_INTEGER, -1) })), // -1: nothing acked yet
    toys: toyList(d.toys, 16).map(x => ({
      id: x.id, on: x.on !== false, src: ["local", "intiface", "remote"].includes(x.src) ? x.src : "",
      by: typeof x.by === "string" ? cut(x.by, 16) : "", level: num(x.level, 0, 1, 0), speed: num(x.speed, 0.1, 10, 1),
      pattern: readPattern(x.pattern), ph: num(x.ph, 0, 1e9, 0),
      out: list(x.out, 16).filter(o => isObj(o) && Number.isFinite(o.v)).map(o => num(o.v, -1, 1, 0)),
    })),
  };
}

export function readChat(d) {
  const text = line(d.text, 300);
  return typeof d.from === "string" && text ? { from: cut(d.from, 16), name: line(d.name, 32), text } : null;
}
export const readEvent = d => (d.e === "join" || d.e === "leave") && typeof d.id === "string" ? { e: d.e, id: cut(d.id, 16), name: line(d.name, 32) } : null;

// ---------------------------------------------------------------- runs (spec: Freshness)
/**
 * A controller's runs. `run`: the one a state confirmed it is in ("" before). Every run heard keeps its own last n,
 * info and pairwise key; `newest` is the run of the newest info. Only a state of another run listing our id moves us,
 * so replays (which cannot list a fresh id) never do. Confirmed runs that end go to `left` and stay dropped.
 */
export class Runs {
  run = ""; newest = ""; all = new Map(); left = new Set();
  /** The record {raw, n, info, pk} of a fresh message, with gap = n skipped in our run; null to drop (left run, replay). */
  take(d) {
    if (this.left.has(d.run)) return null;
    let r = this.all.get(d.run);
    if (!r) {
      this.all.set(d.run, r = { raw: unb64u(d.run), n: 0, info: null, pk: null });
      for (const k of this.all.keys()) if (this.all.size > 8 && k !== this.run && k !== this.newest && k !== d.run) this.all.delete(k);
    }
    if (d.n <= r.n) return null;
    r.gap = d.run === this.run && d.n > r.n + 1;
    r.n = d.n;
    return r;
  }
  /** A state of `run` that lists us or not: "show" (our run, or none confirmed yet), "switch" (now in it), "ignore". */
  state(run, listed) {
    if (run === this.run) return "show";
    if (!listed) return this.run ? "ignore" : "show";
    this.leave(); this.run = run;
    return "switch";
  }
  /** close of `run`: true when it is the shown run (ours, or the newest before any confirmed us). Ours goes to `left`. */
  close(run) {
    const shown = run === (this.run || this.newest);
    this.all.delete(run);
    if (this.newest === run) this.newest = "";
    if (run === this.run) { this.leave(); this.run = ""; }
    return shown;
  }
  leave() {
    if (!this.run) return;
    this.left.add(this.run); this.all.delete(this.run);
    if (this.left.size > 256) this.left.delete(this.left.values().next().value);
  }
  /** Runs to send hello to: ours and the newest info's, those whose PK we have; [""] when none. */
  hellos() { const to = [...new Set([this.run, this.newest])].filter(r => this.all.get(r)?.pk); return to.length ? to : [""]; }
  get pk() { return this.all.get(this.run)?.pk ?? null; }
}

// ---------------------------------------------------------------- public list (spec: Public list)
export const LIST = "pl/1/", ASK = "pl/1/ask", LIST_MAX = 300, LIST_TTL = 300000;
/**
 * A verified list message of `pl/1/<room>`: {room, at, gone} or an entry {room, at, name, desc, k, pw, b}. null when
 * it is not signed by the room's key, is junk, or its `at` is more than 5 min ahead or 15 min behind nowSec.
 */
export async function readListMessage(topic, payload, nowSec) {
  if (!topic.startsWith(LIST) || payload.length > 2048) return null;
  const room = topic.slice(LIST.length);
  if (!ROOM_RE.test(room)) return null;
  const v = await verifyBody(topic, parseJson(payload));
  if (!v || v.id !== room) return null;
  const d = v.data;
  if (!Number.isFinite(d.at) || d.at > nowSec + 300 || d.at < nowSec - 900) return null;
  if (d.t === "gone") return { room, at: d.at, gone: true };
  if (d.t !== "entry") return null;
  const k = d.k ?? null, pw = d.pw === true;
  const b = d.b === undefined ? [] : Array.isArray(d.b) ? d.b : null;
  if (!k === !pw || (k !== null && !(typeof k === "string" && K_RE.test(k))) || !b || b.length > 8 || !b.every(okBroker)) return null;
  return { room, at: d.at, name: line(d.name, 32), desc: para(d.desc, 300), k, pw, b };
}
/**
 * Adds a list message to `seen` (room -> message with `heard`, local ms): the highest `at` per room wins, a tombstone
 * removes an entry with `at` <= its own, at most 300 rooms (expired first, then the oldest `at`).
 */
export function listAdd(seen, m, nowMs) {
  const old = seen.get(m.room);
  if (old && (m.at < old.at || (m.at === old.at && old.gone && !m.gone))) return;
  if (!old && seen.size >= LIST_MAX) {
    for (const [r, x] of seen) if (nowMs - x.heard >= LIST_TTL) seen.delete(r);
    if (seen.size >= LIST_MAX) seen.delete([...seen.values()].reduce((a, x) => x.at < a.at ? x : a).room);
  }
  seen.set(m.room, { ...m, heard: nowMs });
}
/** Entries to show: not removed and heard from in the last 5 min, newest first. */
export const listShown = (seen, nowMs) => [...seen.values()].filter(x => !x.gone && nowMs - x.heard < LIST_TTL).sort((a, b) => b.at - a.at);

// ---------------------------------------------------------------- MQTT 3.1.1, QoS 0 (same as Mqtt.kt)
function packet(header, body) {
  const len = []; let n = body.length;
  do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 0x80; len.push(b); } while (n > 0);
  return cat([header], len, body);
}
const str = s => { const b = utf8(s); return cat([b.length >> 8, b.length & 255], b); };
export const clientId = () => b64u(random(12)); // 16 characters
export const mqttConnect = id => packet(0x10, cat(str("MQTT"), [4, 0x02, 0, 30], str(id)));
export const mqttSubscribe = (pid, topics) => packet(0x82, cat([pid >> 8, pid & 255], ...topics.map(t => cat(str(t), [0]))));
export const mqttPublish = (topic, payload) => packet(0x30, cat(str(topic), payload));
export const PINGREQ = new Uint8Array([0xc0, 0]);
/** Cuts a byte stream into packets, whatever the frame boundaries. Throws on a broken stream (drop the connection). */
export function mqttReader() {
  let buf = new Uint8Array(0);
  return function* (bytes) {
    const all = cat(buf, bytes);
    let i = 0;
    while (true) {
      let j = i + 1, len = 0, mul = 1, b;
      do {
        if (j >= all.length) { buf = all.slice(i); return; }
        b = all[j++]; len += (b & 127) * mul; mul *= 128;
        if (j - i > 5) throw new Error("broken length");
      } while (b & 128);
      if (len > 1000000) throw new Error("too big");
      if (all.length < j + len) { buf = all.slice(i); return; }
      const h = all[i], body = all.subarray(j, j + len); i = j + len;
      if (h >> 4 === 3) {
        const tl = (body[0] << 8) | body[1];
        let p = 2 + tl; if ((h >> 1) & 3) p += 2;
        let topic; try { topic = dec.decode(body.subarray(2, 2 + tl)); } catch { continue; }
        yield { type: 3, topic, retain: !!(h & 1), payload: body.slice(p) };
      } else yield { type: h >> 4, body };
    }
  };
}

// ---------------------------------------------------------------- patterns, JS copy of Patterns.kt (PatternSpec.at)
const frac = x => x - Math.floor(x);
const gauss = (x, m, s) => Math.exp(-(((x - m) / s) ** 2));
export function noise(step) {
  let x = Math.imul(step, 0x9E3779B1 | 0);
  x ^= x >>> 15; x = Math.imul(x, 0x85EBCA6B | 0); x ^= x >>> 13;
  return ((x >>> 8) & 0xFFFF) / 65535;
}
export function smoothNoise(t) { const i = Math.floor(t), f = t - i, w = 0.5 - 0.5 * Math.cos(Math.PI * f); return noise(i) * (1 - w) + noise(i + 1) * w; }
const clamp01 = v => Math.min(1, Math.max(0, v));
/** 0..1 at pattern time t seconds. */
export function at(s, t) {
  const per = s.period, p = per <= 0 ? 0 : frac(t / per), st = Math.max(1, s.steps);
  const base = clamp01({
    CONSTANT: 1, SINE: 0.5 - 0.5 * Math.cos(2 * Math.PI * p), TRIANGLE: 1 - Math.abs(2 * p - 1),
    SQUARE: p < s.duty ? 1 : 0, SAW_UP: p, SAW_DOWN: 1 - p, PULSE: p < s.duty * 0.5 ? 1 : 0,
    HEARTBEAT: gauss(p, 0.12, 0.05) + 0.7 * gauss(p, 0.36, 0.05), STAIRS: (Math.floor(p * st) + 1) / st,
    RANDOM_SMOOTH: smoothNoise(t / Math.max(per, 0.05)), RANDOM_STEP: noise(Math.floor(t / Math.max(per, 0.05))),
  }[s.shape] ?? 1);
  const ep = s.envelopePeriod;
  const e = ep <= 0 ? 1 : {
    NONE: 1, WAVE: 1 - s.depth * (0.5 + 0.5 * Math.cos(2 * Math.PI * frac(t / ep))),
    BUILD: 1 - s.depth * (1 - frac(t / ep)), RANDOM: 1 - s.depth * (1 - smoothNoise(t / ep * 4 + 1000)),
  }[s.envelope] ?? 1;
  let v = (s.low + (s.high - s.low) * base) * e;
  if (s.jitter > 0) v += s.jitter * 0.3 * (smoothNoise(t * 7 + 500) - 0.5) * 2;
  return clamp01(v);
}
