// Byte-exact agreement of assets/proto.js with the app's test vectors.
//   node tools/vectors.mjs [path]   (default: ../apxxplug/docs/protocol-vectors.json, the app repository next to this one)
// Bytes are base64url unless a field name ends in _hex. Expected groups (each a list of cases, all optional):
//   room_keys: {K, room, ek, O, C}                       HKDF seal key and topics
//   password:  {password, room, K, rounds?}               PBKDF2 (rounds default 600000)
//   pair:      {d, pk, ek, room, run, PK}                 controller private scalar d + public pk, owner run key ek
//   seal:      {key, topic, iv, body | body_hex, payload}   payload = IV || GCM(padded body)
//   signed:    {topic, body, id}                          a signed body (JSON text) that must verify to signer id
//   links:     {text, link | null}                        link = {r, k, pw, b}
//   patterns:  {pattern, t, v}                            PatternSpec.at, |diff| < 1e-9
// Unknown groups are reported, not failed, so the file can grow ahead of this script.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as P from "../assets/proto.js";

const file = process.argv[2] ?? fileURLToPath(new URL("../../apxxplug/docs/protocol-vectors.json", import.meta.url));
let v;
try { v = JSON.parse(readFileSync(file, "utf8")); } catch (e) { console.error(`no vectors: ${file} (${e.code ?? e.message})`); process.exit(2); }

const hex = s => Uint8Array.from(s.match(/../g) ?? [], h => parseInt(h, 16));
const bytes = (c, k) => c[k + "_hex"] != null ? hex(c[k + "_hex"]) : P.unb64u(c[k]);
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const aes = raw => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
let pass = 0, fail = 0;
const check = (group, i, ok, what) => { if (ok) pass++; else { fail++; console.log(`FAIL ${group}[${i}]: ${what}`); } };

const groups = {
  async room_keys(c) {
    const k = await P.roomKeys(bytes(c, "K"), P.unb64u(c.room));
    return [[same(k.ekRaw, bytes(c, "ek")), "ek"], [k.O === c.O, `O ${k.O}`], [k.C === c.C, `C ${k.C}`]];
  },
  async password(c) {
    return [[same(await P.passwordKey(c.password, P.unb64u(c.room), c.rounds ?? P.PBKDF2_ROUNDS), bytes(c, "K")), "K"]];
  },
  async pair(c) {
    const me = await P.controllerFromRaw(bytes(c, "d"), bytes(c, "pk"));
    const pk = await P.pairKey(me.ecdh, bytes(c, "ek"), P.unb64u(c.room), P.unb64u(c.run));
    return [[same(pk.raw, bytes(c, "PK")), "PK"], ...(c.id ? [[me.id === c.id, `id ${me.id}`]] : [])];
  },
  async seal(c) {
    const key = await aes(bytes(c, "key")), body = c.body_hex != null ? hex(c.body_hex) : P.utf8(c.body);
    const out = await P.seal(key, c.topic, body, bytes(c, "iv")), opened = await P.open(key, c.topic, bytes(c, "payload"));
    return [[same(out, bytes(c, "payload")), "payload"], [opened && same(opened, body), "open"]];
  },
  async signed(c) {
    const r = await P.verifyBody(c.topic, P.parseJson(c.body));
    return [[r?.id === c.id, `verify (${r?.id})`]];
  },
  async links(c) {
    const got = P.readLink(c.text);
    return [[JSON.stringify(got) === JSON.stringify(c.link && { r: c.link.r, k: c.link.k ?? null, pw: !!c.link.pw, b: c.link.b ?? [] }), `${c.text} -> ${JSON.stringify(got)}`]];
  },
  async patterns(c) {
    const got = P.at(P.readPattern(c.pattern), c.t);
    return [[Math.abs(got - c.v) < 1e-9, `at(${c.t}) = ${got}, want ${c.v}`]];
  },
};

for (const [name, cases] of Object.entries(v)) {
  if (!groups[name]) { if (Array.isArray(cases)) console.log(`skip ${name}: not checked by this script`); continue; }
  for (const [i, c] of cases.entries()) {
    try { for (const [ok, what] of await groups[name](c)) check(name, i, ok, what); }
    catch (e) { check(name, i, false, e.message); }
  }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail || !pass ? 1 : 0);
