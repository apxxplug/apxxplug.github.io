// Self-check of assets/proto.js: node tools/test.mjs (Node 20+, no dependencies). Plays a small owner against the controller code.
import assert from "node:assert/strict";
import * as P from "../assets/proto.js";

const s = crypto.subtle, P256 = { name: "ECDSA", namedCurve: "P-256" };
const raw = async k => new Uint8Array(await s.exportKey("raw", k));

// Owner: room key pair, room id, K, topics.
const owner = await s.generateKey(P256, true, ["sign", "verify"]);
const ownerSigner = { sign: owner.privateKey, pk: await raw(owner.publicKey) };
const room = (await P.sha256(ownerSigner.pk)).slice(0, 12), r = P.b64u(room);
assert.equal(r, await P.idOf(ownerSigner.pk));
assert.equal(r.length, 16);
const K = P.random(32), keys = await P.roomKeys(K, room);
assert.match(keys.O, /^[\w-]{16}$/); assert.match(keys.C, /^[\w-]{16}$/); assert.notEqual(keys.O, keys.C);
assert.deepEqual((await P.roomKeys(K, room)).ekRaw, keys.ekRaw); // deterministic

// Padding and envelope.
for (const [len, size] of [[0, 284], [254, 284], [255, 1052], [1022, 1052], [1023, 4124], [16382, 16412]]) {
  const body = P.random(len), sealed = await P.seal(keys.ek, keys.O, body);
  assert.equal(sealed.length, size);
  assert.deepEqual(await P.open(keys.ek, keys.O, sealed), body);
  assert.equal(await P.open(keys.ek, keys.C, sealed), null, "AAD binds the topic");
}
assert.throws(() => P.pad(new Uint8Array(16383)));
assert.equal(await P.open(keys.ek, keys.O, new Uint8Array(300)), null, "odd size dropped");
const fixedIv = await P.seal(keys.ek, keys.O, P.utf8("x"), new Uint8Array(12));
assert.deepEqual(fixedIv, await P.seal(keys.ek, keys.O, P.utf8("x"), new Uint8Array(12)));

// Owner message: signed, sealed; the controller checks pk against the room.
const run = P.random(12), runText = P.b64u(run);
const runKey = await s.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const info = { t: "info", run: runText, n: 1, v: 1, caps: ["chat"], name: "Lunar Pixel 73", desc: "", ek: P.b64u(await raw(runKey.publicKey)), max: 4, presets: [],
  toys: [{ id: "apxx", name: "APxx", kind: "ap81", cap: 1, features: [{ i: 0, out: "vibrate", steps: 100, range: [0, 100] }], inputs: [] }] };
const onWire = await P.seal(keys.ek, keys.O, await P.signBody(ownerSigner, keys.O, info));
const v = await P.verifyBody(keys.O, P.parseJson(await P.open(keys.ek, keys.O, onWire)));
assert.equal(v.id, r); assert.deepEqual(v.data, info);
assert.equal(await P.verifyBody(keys.C, P.parseJson(await P.open(keys.ek, keys.O, onWire))), null, "signature binds the topic");
const i = P.readInfo(v.data);
assert.ok(P.readHead(v.data)); assert.equal(i.toys[0].cap, 1); assert.equal(i.ekRaw.length, 65);

// Hello and pairwise key: both sides get the same PK.
const me = await P.newController();
const hello = await P.verifyBody(keys.C, P.parseJson(await P.signBody(me, keys.C, { t: "hello", seq: 1, run: "", want: true, name: "Ola", caps: [] })));
assert.equal(hello.id, me.id);
const mine = await P.pairKey(me.ecdh, i.ekRaw, room, run);
const z = new Uint8Array(await s.deriveBits({ name: "ECDH", public: await s.importKey("raw", me.pk, { name: "ECDH", namedCurve: "P-256" }, false, []) }, runKey.privateKey, 256));
assert.deepEqual(mine.raw, await P.hkdf(z, P.cat(room, run), "apxxplug v1 pair", 32));
assert.notDeepEqual((await P.pairKey(me.ecdh, i.ekRaw, room, P.random(12))).raw, mine.raw, "PK is bound to the run");

// Owner data is clamped and cut.
const st = P.readState({ t: "state", run: runText, n: 2, ctl: [{ id: me.id, name: "x\u0000\n y".repeat(20), ack: 3 }, { id: "bad" }],
  toys: [{ id: "apxx", level: 7, speed: 0, src: "evil", pattern: { shape: "NOPE", period: -1, steps: 99.5 }, ph: -5 }, { id: "apxx" }, { id: "a/b" }] });
assert.equal(st.ctl.length, 1); assert.ok([...st.ctl[0].name].length <= 32 && !/ $/.test(st.ctl[0].name)); assert.ok(!/[\n\u0000]/.test(st.ctl[0].name));
assert.equal(st.toys.length, 1);
assert.deepEqual([st.toys[0].level, st.toys[0].speed, st.toys[0].src, st.toys[0].ph], [1, 0.1, "", 0]);
assert.deepEqual([st.toys[0].pattern.shape, st.toys[0].pattern.period, st.toys[0].pattern.steps], ["CONSTANT", 0.05, 4]);
assert.equal(P.readInfo({ v: 1, ek: "x", toys: [] }), null);
assert.equal(P.readChat({ from: "", name: "o", text: "  " }), null);
assert.equal(P.parseJson('{"a":' + "[".repeat(8) + "]".repeat(8) + "}"), null, "depth over 8");
assert.ok(P.parseJson('{"a":' + "[".repeat(7) + "]".repeat(7) + "}"));
assert.equal(P.readHead({ t: "x", run: runText, n: 0 }), false);

assert.equal(P.readState({ ctl: [{ id: me.id }], toys: [] }).ctl[0].ack, -1, "no ack yet");

// Runs: only a state of another run that lists us moves the controller; replays and left runs are dropped.
{
  const R = new P.Runs(), A = P.b64u(P.random(12)), B = P.b64u(P.random(12)), Old = P.b64u(P.random(12));
  const rA = R.take({ run: A, n: 1 }); rA.pk = {}; R.newest = A;
  assert.deepEqual(R.hellos(), [A], "hello to the newest info before any run");
  assert.equal(R.state(A, false), "show"); assert.equal(R.run, "");
  assert.equal(R.state(A, true), "switch"); assert.equal(R.run, A);
  assert.equal(R.take({ run: A, n: 1 }), null, "replay of n");
  assert.equal(R.take({ run: A, n: 3 }).gap, true, "gap in our run");
  const rOld = R.take({ run: Old, n: 50 }); rOld.pk = {}; R.newest = Old; // a replayed info of an earlier run
  assert.equal(R.state(Old, false), "ignore", "a replayed state cannot list a fresh id");
  assert.equal(R.run, A); assert.deepEqual(R.hellos(), [A, Old], "hello to ours and to the newest info");
  const rB = R.take({ run: B, n: 1 }); rB.pk = {}; R.newest = B;
  assert.equal(R.take({ run: B, n: 2 }).gap, false, "gaps count only in our run");
  assert.equal(R.state(B, true), "switch"); assert.equal(R.run, B); assert.ok(R.left.has(A));
  assert.equal(R.take({ run: A, n: 99 }), null, "a left run stays dropped");
  assert.equal(R.close(Old), false, "close of another run does not move us");
  assert.equal(R.close(B), true); assert.equal(R.run, ""); assert.ok(R.left.has(B)); assert.equal(R.pk, null);
  for (let i = 0; i < 20; i++) R.take({ run: P.b64u(P.random(12)), n: 1 });
  assert.ok(R.all.size <= 8, "bounded");
}

// Links.
const k43 = P.b64u(K);
assert.deepEqual(P.readLink(`https://apxxplug.github.io/app#r=${r}&k=${k43}`), { r, k: k43, pw: false, b: [] });
assert.deepEqual(P.readLink(`apxxplug://join#r=${r}&p&b=${encodeURIComponent("wss://x.example:8884/mqtt")}`), { r, k: null, pw: true, b: ["wss://x.example:8884/mqtt"] });
for (const bad of [`#r=${r}`, `#r=${r}&k=${k43}&p`, `#r=${r}&p=1`, `#r=${r}x&k=${k43}`, `#r=${r}&k=${k43}&b=ftp%3A%2F%2Fx`,
  `#r=${r}&k=${k43}` + "&b=wss%3A%2F%2Fa".repeat(9), `#r=${r}&r=${r}&k=${k43}`]) assert.equal(P.readLink(bad), null, bad);
const pwLink = P.readLink(`#r=${r}&p&b=${encodeURIComponent("wss://a/b?c=1&d")}`);
assert.deepEqual(P.readLink(P.linkFragment(pwLink)), pwLink, "fragment round trip");
assert.equal(P.linkFragment(pwLink).split("&")[1], "p");

// Password key: salt bound to the room, NFC.
assert.deepEqual(await P.passwordKey("café 1234", room, 1000), await P.passwordKey("café 1234", room, 1000));
assert.notDeepEqual(await P.passwordKey("abcdefgh", room, 1000), await P.passwordKey("abcdefgh", P.random(12), 1000));

// Public list: signature, room from the topic, clocks, highest at, tombstones, cap.
const now = 1765000000, topic = P.LIST + r;
const entry = d => P.signBody(ownerSigner, topic, d);
const e1 = await P.readListMessage(topic, await entry({ t: "entry", name: "A", desc: "d", at: now, k: k43 }), now);
assert.deepEqual([e1.room, e1.k, e1.pw, e1.b], [r, k43, false, []]);
assert.equal(await P.readListMessage(topic, await entry({ t: "entry", at: now + 301, k: k43 }), now), null, "future at");
assert.equal(await P.readListMessage(topic, await entry({ t: "entry", at: now - 901, k: k43 }), now), null, "old at");
assert.equal(await P.readListMessage(topic, await entry({ t: "entry", at: now, k: k43, pw: true }), now), null, "k and pw");
assert.equal(await P.readListMessage(P.LIST + "AAAAAAAAAAAAAAAA", await entry({ t: "entry", at: now, pw: true }), now), null, "other room");
const seen = new Map();
P.listAdd(seen, e1, 0);
P.listAdd(seen, { ...e1, at: now - 5, name: "older" }, 1);
assert.equal(seen.get(r).name, "A");
P.listAdd(seen, await P.readListMessage(topic, await entry({ t: "gone", at: now }), now), 2);
assert.equal(P.listShown(seen, 3).length, 0, "tombstone with the same at removes");
P.listAdd(seen, e1, 4);
assert.equal(P.listShown(seen, 5).length, 0, "the entry does not come back");
P.listAdd(seen, { ...e1, at: now + 1 }, 6);
assert.equal(P.listShown(seen, 7).length, 1, "a newer entry does");
assert.equal(P.listShown(seen, 6 + P.LIST_TTL).length, 0, "hidden after 5 min");
const big = new Map();
for (let n = 0; n < 301; n++) P.listAdd(big, { room: "r" + n, at: 1000 - n, name: "" }, 0);
assert.equal(big.size, 300);
assert.ok(big.has("r0") && !big.has("r299"), "the oldest at goes first");

// MQTT reader: split frames, retain flag.
const pub = P.mqttPublish("a/b", P.utf8("hi")); pub[0] |= 1;
const read = P.mqttReader();
assert.deepEqual([...read(pub.slice(0, 3))], []);
const [m] = [...read(pub.slice(3))];
assert.deepEqual([m.topic, m.retain, new TextDecoder().decode(m.payload)], ["a/b", true, "hi"]);
assert.equal(P.clientId().length, 16);

// Patterns: known values.
const pat = P.readPattern({ shape: "SINE", period: 4, low: 0.2 });
assert.equal(P.at(pat, 0), 0.2); assert.ok(Math.abs(P.at(pat, 2) - 1) < 1e-12);
assert.equal(P.noise(0), 0); assert.ok(P.noise(1) >= 0 && P.noise(1) <= 1);
console.log("proto.js: all checks pass");
