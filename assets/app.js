// The web controller (app.html): lobby with the public list, joining a room by link or QR code, toy controls and chat.
// Protocol details are in proto.js and docs/PROTOCOL.md of the app repository.
import * as P from "./proto.js";

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const clamp = v => Math.min(1, Math.max(0, v));
const now = () => performance.now(); // monotonic: every timeout of the protocol runs on it

// ---------------------------------------------------------------- text, English and Polish (same words as the app)
const L = {
  en: {
    lobby_title: "Control a toy", lobby_text: "Open the owner's link, scan their QR code, or pick a public toy.",
    your_name: "Your name", random_name: "Random name", scan: "Scan QR code", scan_help: "Point the camera at the QR code",
    scan_none: "This is not an APxxPlug link.", no_camera: "No camera access. Paste the link instead.", close: "Close",
    by_link: "Connect with a link", link: "Link", password: "Password", connect: "Connect",
    link_pw_help: "Only for toys with a password.", bad_link_in: "This is not an APxxPlug link.",
    servers: "MQTT servers", servers_label: "Server addresses, one per line",
    servers_help: "To browse public toys on your own servers. Empty: default servers.", bad_server: "Not a server address (wss://…)", save: "Save",
    public: "Public toys", search: "Search", list_n: { one: "{0} toy on the list", other: "{0} toys on the list" },
    list_empty: "Nobody is on the list right now.", looking: "Looking…", no_results: "No results",
    control: "Control", needs_pw: "Password", toy: "Toy", room: "Owner",
    login_title: "This toy has a password", login_text: "Enter the password from the owner.",
    password_short: { one: "The password needs at least {0} character.", other: "The password needs at least {0} characters." },
    key_busy: "Preparing the key…", enter: "Enter", back: "Back", reenter: "Enter the password again",
    open_app: "Open in app", leave: "Leave", e2e: "End-to-end encrypted",
    online: "Online", offline_chip: "Offline", by: "Controlled by: {0}", you_control: "You control it", intiface_controls: "Intiface controls it", owner_controls: "The owner controls it", cap: "Power limit {0}%",
    someone: "Someone else", off: "Off",
    people: { one: "{0} person controlling", other: "{0} people controlling" },
    pattern: "Pattern", customize: "Customize pattern",
    connecting: "Connecting…", connecting_to: "Connecting to {0}…", retry: "No connection: {0}. Retrying in {1} s",
    waiting_owner: "Waiting for the owner…", joining: "Joining…", bad_link: "Broken link", bad_link_help: "The link is cut or out of date. Ask the owner for a new one.",
    no_wss: "This toy is on servers a web page cannot reach. Open the link in the app.",
    offline: "The owner is offline", offline_or_pw: "The owner is offline, or the password is wrong", owner_left: "The owner stopped sharing. Waiting for them to come back…",
    full: "The room is full, waiting for a free place", update: "This room uses a newer protocol. Reload the page; if that does not help, the page is not updated yet.",
    toy_off: "The owner turned this toy off.",
    modes: ["Horizontal", "Vertical", "Mixed", "Pad"], falls: ["Steady power", "Falling power"], fall_time: "Fall time",
    power: "Power", tempo: "Tempo", xy_help: "Up and down: power. Left and right: tempo.",
    shape: "Shape", period: "Period", low: "Minimum", high: "Maximum", duty: "Duty", steps: "Steps",
    envelope: "Envelope (slow change)", env_period: "Envelope period", env_depth: "Envelope depth", jitter: "Random wobble",
    shapes: ["Constant", "Sine", "Triangle", "Square", "Saw up", "Saw down", "Pulses", "Heartbeat", "Stairs", "Smooth random", "Step random"],
    envs: ["None", "Wave", "Build-up", "Random"],
    https: "This page needs HTTPS.", send: "Send", chat: "Chat", chat_hint: "Message",
    chat_empty: "No messages yet. Nothing is saved: messages are gone when you close the page.", chat_empty_short: "no messages yet", ev_join: "{0} joined", ev_leave: "{0} left",
  },
  pl: {
    lobby_title: "Steruj zabawką", lobby_text: "Otwórz link od właściciela, zeskanuj jego kod QR albo wybierz publiczną zabawkę.",
    your_name: "Twoja nazwa", random_name: "Losowa nazwa", scan: "Skanuj kod QR", scan_help: "Skieruj aparat na kod QR",
    scan_none: "To nie jest link APxxPlug.", no_camera: "Brak dostępu do aparatu. Wklej link.", close: "Zamknij",
    by_link: "Połącz linkiem", link: "Link", password: "Hasło", connect: "Połącz",
    link_pw_help: "Tylko dla zabawek z hasłem.", bad_link_in: "To nie jest link APxxPlug.",
    servers: "Serwery MQTT", servers_label: "Adresy serwerów, jeden w linii",
    servers_help: "Do przeglądania publicznych zabawek na własnych serwerach. Puste: serwery domyślne.", bad_server: "To nie jest adres serwera (wss://…)", save: "Zapisz",
    public: "Publiczne zabawki", search: "Szukaj", list_n: { one: "{0} zabawka na liście", few: "{0} zabawki na liście", many: "{0} zabawek na liście", other: "{0} zabawki na liście" },
    list_empty: "Teraz nikogo nie ma na liście.", looking: "Szukam…", no_results: "Brak wyników",
    control: "Steruj", needs_pw: "Hasło", toy: "Zabawka", room: "Właściciel",
    login_title: "Ta zabawka ma hasło", login_text: "Wpisz hasło od właściciela.",
    password_short: { one: "Hasło musi mieć co najmniej {0} znak.", few: "Hasło musi mieć co najmniej {0} znaki.", many: "Hasło musi mieć co najmniej {0} znaków.", other: "Hasło musi mieć co najmniej {0} znaku." },
    key_busy: "Przygotowuję klucz…", enter: "Wejdź", back: "Wstecz", reenter: "Wpisz hasło ponownie",
    open_app: "Otwórz w apce", leave: "Wyjdź", e2e: "Szyfrowanie end-to-end",
    online: "Online", offline_chip: "Offline", by: "Steruje: {0}", you_control: "Sterujesz Ty", intiface_controls: "Steruje Intiface", owner_controls: "Steruje właściciel", cap: "Limit mocy {0}%",
    someone: "Ktoś inny", off: "Wyłączona",
    people: { one: "Steruje {0} osoba", few: "Steruje {0} osoby", many: "Steruje {0} osób", other: "Steruje {0} osoby" },
    pattern: "Wzorzec", customize: "Dostosuj wzorzec",
    connecting: "Łączenie…", connecting_to: "Łączenie z {0}…", retry: "Brak połączenia: {0}. Ponowna próba za {1} s",
    waiting_owner: "Czekam na właściciela…", joining: "Dołączanie…", bad_link: "Uszkodzony link", bad_link_help: "Link jest ucięty albo nieaktualny. Poproś właściciela o nowy.",
    no_wss: "Ta zabawka jest na serwerach, do których strona nie może się połączyć. Otwórz link w apce.",
    offline: "Właściciel jest offline", offline_or_pw: "Właściciel jest offline albo hasło jest złe", owner_left: "Właściciel zakończył udostępnianie. Czekam, aż wróci…",
    full: "Pokój jest pełny, czekam na wolne miejsce", update: "Ten pokój używa nowszego protokołu. Odśwież stronę; jeśli to nie pomoże, strona nie jest jeszcze zaktualizowana.",
    toy_off: "Właściciel wyłączył tę zabawkę.",
    modes: ["Poziome", "Pionowe", "Mieszane", "Pad"], falls: ["Moc stała", "Moc opadająca"], fall_time: "Czas opadania",
    power: "Moc", tempo: "Tempo", xy_help: "Góra i dół: moc. Lewo i prawo: tempo.",
    shape: "Kształt", period: "Okres", low: "Minimum", high: "Maksimum", duty: "Wypełnienie", steps: "Stopnie",
    envelope: "Obwiednia (powolna zmiana)", env_period: "Okres obwiedni", env_depth: "Głębokość obwiedni", jitter: "Losowe drgania",
    shapes: ["Stały", "Sinus", "Trójkąt", "Prostokąt", "Piła w górę", "Piła w dół", "Impulsy", "Serce", "Schodki", "Losowy płynny", "Losowy skokowy"],
    envs: ["Brak", "Fala", "Narastanie", "Losowa"],
    https: "Ta strona wymaga HTTPS.", send: "Wyślij", chat: "Czat", chat_hint: "Wiadomość",
    chat_empty: "Brak wiadomości. Nic nie jest zapisywane: wiadomości znikają po zamknięciu strony.", chat_empty_short: "brak wiadomości", ev_join: "{0} dołącza", ev_leave: "{0} wychodzi",
  },
};
const { lang: LANG, t } = setupLang(L);
const plural = (k, n) => { const f = L[LANG][k]; return (f[new Intl.PluralRules(LANG).select(n)] ?? f.other).replace("{0}", n); };
$("chatin").placeholder = t("chat_hint"); $("dice").title = t("random_name");
$("dice").setAttribute("aria-label", t("random_name")); $("back").setAttribute("aria-label", t("back"));
$("chatform").querySelector("button").setAttribute("aria-label", t("send"));

// An https page can only open wss://; on http (localhost tests) ws:// works too.
const usable = u => P.okBroker(u) && (location.protocol !== "https:" || u.startsWith("wss://"));
const savedServers = () => { try { const a = JSON.parse(local.get("apxxplug.servers") || "[]"); return Array.isArray(a) ? a.filter(P.okBroker) : []; } catch { return []; } };

// ---------------------------------------------------------------- your name
const ADJ = ("Amber Brave Bright Bold Calm Clever Cosmic Crimson Curious Dancing Dizzy Dreamy Eager Electric Fancy Fierce " +
  "Fluffy Frosty Gentle Golden Happy Hidden Humble Jolly Lazy Lucky Lunar Mellow Merry Misty Moody Naughty " +
  "Neon Nimble Noble Pink Playful Proud Purple Quick Quiet Rapid Restless Royal Rusty Shy Silent Silky " +
  "Silver Sleepy Sly Smooth Sneaky Sparkly Spicy Stormy Sunny Sweet Swift Tender Velvet Wild Witty Zesty").split(" ");
const NOUN = ("Badger Bear Bee Bunny Cat Cherry Cloud Comet Coyote Crow Deer Dolphin Dragon Eagle Falcon Ferret " +
  "Finch Fox Gecko Hawk Hedgehog Heron Koala Lemur Leopard Lion Lynx Mango Meteor Mink Moth Mouse " +
  "Newt Otter Owl Panda Panther Parrot Peach Pebble Penguin Pixel Plum Puma Quokka Rabbit Raven Robin " +
  "Rocket Seal Shark Sparrow Squirrel Star Swan Tiger Toucan Turtle Viper Walrus Wasp Wolf Wombat").split(" ");
const randomName = () => { const b = P.random(3); return `${ADJ[b[0] % ADJ.length]} ${NOUN[b[1] % NOUN.length]} ${10 + b[2] % 90}`; };
let name = P.line(local.get("apxxplug.name"), 32);
if (!name) { name = randomName(); local.set("apxxplug.name", name); }
const myName = () => P.line($("myname").value, 32) || name;
$("myname").value = name;
$("myname").placeholder = name; // the field label floats over it; shown only while the field is empty and focused
$("myname").oninput = () => { const v = P.line($("myname").value, 32); if (v) { name = v; local.set("apxxplug.name", v); } };
$("myname").onblur = () => { if (!P.line($("myname").value, 32)) $("myname").value = name; }; // empty: the last name stays, visibly
$("dice").onclick = () => { $("myname").value = randomName(); $("myname").oninput(); };

// ---------------------------------------------------------------- Pad, based on Pad.kt (here the page sinks the ball itself)
// Horizontal (H), vertical (V) or 2D (XY: x = tempo, y = power). The whole area is the hitbox.
// The power axis can sink by itself (fallPerSec > 0). A slider for screen readers and the keyboard too.
const H = 0, V = 1, XY = 2;
const color = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
class Pad {
  constructor(mode, name, label, cls) {
    Object.assign(this, { mode, label, x: 0, y: 0, held: false, falling: false, quiet: 0, rate: 0, onChange: () => {} });
    const c = this.el = el("canvas", "pad " + (cls || ["pad-h", "pad-v", "pad-xy"][mode]));
    c.tabIndex = 0; c.setAttribute("role", "slider"); c.setAttribute("aria-label", name);
    c.setAttribute("aria-valuemin", 0); c.setAttribute("aria-valuemax", 100);
    if (mode !== H) c.setAttribute("aria-orientation", "vertical");
    c.addEventListener("pointerdown", e => { c.setPointerCapture(e.pointerId); this.held = true; this.falling = false; this.move(e); });
    c.addEventListener("pointermove", e => this.held && this.move(e));
    const up = () => {
      if (!this.held) return;
      this.held = false; this.quiet = now() + 700; // remote state lags behind the finger
      if (this.rate > 0) this.startFall();
      this.draw();
    };
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("keydown", e => this.key(e));
    new ResizeObserver(() => this.draw()).observe(c);
  }
  power() { return this.mode === H ? this.x : this.y; }
  // Sink speed of the power axis after release, 0 = the ball stays. Turning it on sinks a resting ball at once.
  get fallPerSec() { return this.rate; }
  set fallPerSec(v) {
    const turnedOn = v > 0 && this.rate === 0;
    this.rate = v;
    if (v === 0) this.falling = false; else if (turnedOn) this.startFall();
  }
  startFall() {
    if (this.held || this.falling || this.power() <= 0 || !this.el.offsetParent) return;
    this.falling = true; this.last = now(); this.next();
  }
  radius() {
    const w = this.el.clientWidth, h = this.el.clientHeight;
    return this.mode === H ? h / 2 : this.mode === V ? w / 2 : 28;
  }
  move(e) {
    const b = this.el.getBoundingClientRect(), r = this.radius();
    const nx = clamp((e.clientX - b.left - r) / (b.width - 2 * r)), ny = clamp(1 - (e.clientY - b.top - r) / (b.height - 2 * r));
    const before = Math.floor(this.power() * 10);
    this.set(this.mode === V ? this.x : nx, this.mode === H ? this.y : ny);
    if (navigator.vibrate && Math.floor(this.power() * 10) !== before) navigator.vibrate(4);
  }
  // Arrows 1 %, Page Up / Down 10 %, Home / End to the ends. On the 2D pad left and right move the tempo. Stops a fall, like the app.
  key(e) {
    const main = this.mode === H ? "x" : "y", d = { ArrowUp: .01, ArrowRight: .01, ArrowDown: -.01, ArrowLeft: -.01, PageUp: .1, PageDown: -.1 }[e.key];
    const axis = this.mode === XY && (e.key === "ArrowLeft" || e.key === "ArrowRight") ? "x" : main;
    const v = e.key === "Home" ? 0 : e.key === "End" ? 1 : d != null ? clamp(Math.round((this[axis] + d) * 100) / 100) : null;
    if (v == null) return;
    e.preventDefault();
    this.falling = false; this.quiet = now() + 700;
    this.set(axis === "x" ? v : this.x, axis === "y" ? v : this.y);
  }
  set(x, y) { this.x = x; this.y = y; this.onChange(x, y); this.draw(); }
  show(x, y) {
    if (this.held || this.falling || now() < this.quiet || (x === this.x && y === this.y)) return;
    this.x = x; this.y = y; this.draw();
  }
  cancelFall() { this.falling = false; this.quiet = 0; }
  // A hidden tab gets no animation frames: keep sinking on a timer there, or the level would stay up.
  next() { document.hidden ? setTimeout(this.fall, 200) : requestAnimationFrame(this.fall); }
  fall = () => {
    if (!this.falling) return;
    const t = now(), p = Math.max(0, this.power() - this.rate * (t - this.last) / 1000);
    this.last = t;
    this.mode === H ? this.set(p, this.y) : this.set(this.x, p);
    if (p > 0) this.next(); else { this.falling = false; this.quiet = t + 700; }
  };
  draw() {
    const c = this.el, w = c.clientWidth, h = c.clientHeight, text = this.label(this.x, this.y);
    c.setAttribute("aria-valuenow", Math.round(this.power() * 100)); c.setAttribute("aria-valuetext", text);
    if (!w) return;
    const dpr = devicePixelRatio || 1;
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    const acc = color("--acc"), r = this.radius(), corner = this.mode === XY ? 22 : Math.min(w, h) / 2;
    g.fillStyle = color("--field"); g.beginPath(); g.roundRect(0, 0, w, h, corner); g.fill();
    const cx = this.mode === V ? w / 2 : r + this.x * (w - 2 * r), cy = this.mode === H ? h / 2 : h - r - this.y * (h - 2 * r);
    g.save(); g.clip(); // fill and glow stay inside the track shape
    g.fillStyle = acc; g.globalAlpha = .3;
    if (this.mode === XY) { g.fillRect(cx - 1, 0, 2, h); g.fillRect(0, cy - 1, w, 2); }
    else if (this.mode === H) g.fillRect(0, 0, cx, h); else g.fillRect(0, cy, w, h - cy);
    if (this.held || this.falling) { g.globalAlpha = .22; g.beginPath(); g.arc(cx, cy, r * 1.6, 0, 7); g.fill(); }
    g.restore();
    g.fillStyle = color("--ink"); g.font = "600 14px system-ui, sans-serif"; g.textBaseline = "middle";
    if (this.mode === V) { g.textAlign = "center"; g.fillText(text, w / 2, (cy > h / 2 ? r : h - r) + 5); } // label sits away from the ball
    else if (this.mode === H) { const left = cx > w / 2; g.textAlign = left ? "left" : "right"; g.fillText(text, left ? 20 : w - 20, h / 2); }
    else { g.textAlign = "left"; g.fillText(text, 16, cy > h / 2 ? 26 : h - 20); }
    g.fillStyle = acc; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill();
  }
}

// ---------------------------------------------------------------- room session
// link: {r, k, pw, b}; K: the room key (from k, or from the password). Only in this tab's sessionStorage, never in the URL.
let link = null, roomRaw = null, keys = null, me = null, BROKERS = [];
const R = new P.Runs(); // runs heard, ours and the left ones (spec: Freshness)
let pk = null; // our pairwise key in R.run
let info = null, state = null, joined = false, ownerGone = false, tooNew = false, stopped = false, wantGap = false;
let seq = 0, heardAt = 0, cur = null; // cur: id of the toy on screen
const SESSION = "apxxplug.room";

const toyInfo = id => info?.toys.find(x => x.id === id);
const toyState = id => state?.toys.find(x => x.id === id);
const isFull = () => !!state && !!info && !joined && state.ctl.length >= info.max;
const ctlName = id => state?.ctl.find(c => c.id === id)?.name;
// Fixed phrases for you, Intiface and the owner; "Controlled by: name" only for people, so a nick like "You" never looks like you.
const whoLine = s => s.src === "local" ? t("owner_controls") : s.src === "intiface" ? t("intiface_controls")
  : s.src === "remote" ? (s.by === me?.id ? t("you_control") : t("by", ctlName(s.by) || t("someone"))) : "";
// Output now, rendered locally: level x pattern at the phase anchor plus elapsed time (the owner streams no samples).
function outNow(s) {
  if (!s || !s.on) return 0;
  if (s.out.length) return Math.max(...s.out.map(Math.abs));
  return s.pattern ? s.level * P.at(s.pattern, s.ph + s.speed * (now() - s.at) / 1000) : s.level;
}
const pctText = s => online() && s?.on ? Math.round(outNow(s) * 100) + "%" : "–";
const online = () => !!state && !ownerGone && now() - heardAt < SILENCE_MS;

// ---------------------------------------------------------------- sending (spec: Controller messages)
// Sends go one after another: sealing is async, and the owner drops a seq lower than one it has seen.
let ws = null, sendChain = Promise.resolve(), byeFrame = null, byeSeq = 0;
function send(type, fields, onSeq) {
  return sendChain = sendChain.then(async () => {
    if (!ws || ws.readyState !== 1 || (type !== "hello" && !pk)) return false;
    const data = { t: type, seq: ++seq, ...fields }, sock = ws;
    onSeq?.(data.seq);
    const body = type === "hello" ? await P.signBody(me, keys.C, data) : P.utf8(JSON.stringify(data));
    const frame = P.mqttPublish(keys.C, await P.seal(type === "hello" ? keys.ek : pk.key, keys.C, body));
    if (sock.readyState !== 1) return false;
    sock.send(frame);
    if (pk) { // a bye sealed ahead, for pagehide (no time to seal then)
      byeSeq = seq + 1;
      byeFrame = P.mqttPublish(keys.C, await P.seal(pk.key, keys.C, P.utf8(JSON.stringify({ t: "bye", seq: byeSeq }))));
    }
    return data.seq;
  }).catch(() => false);
}
// Hello to our run and to the run of the newest info (a restart we have not joined yet); with no info yet run "".
// want: send info and state, until we have both for that run, or after a gap in n.
function hello() {
  for (const r of R.hellos()) send("hello", { run: r, want: r !== R.run || wantGap || state?.run !== R.run, name: myName(), caps: [] });
}

// Pending sets, one per toy: the fields the user wants, merged, re-sent every 1 s with a new seq until a state acks it.
// A set older than 15 s is dropped (spec: Re-sending). dirty: changed since it was last sent.
const pending = new Map(); // toy id -> {fields, born, seq, dirty, sentAt}
let flushTimer = 0, lastFlush = 0;
function want(toy, fields, replace = false) {
  const p = !replace && pending.get(toy), merged = { ...(p ? p.fields : {}), ...fields };
  if ("pattern" in fields) delete merged.preset;
  if ("preset" in fields) delete merged.pattern;
  pending.set(toy, { fields: merged, born: now(), seq: 0, dirty: true, sentAt: 0 });
  // Slider streams: at most one burst per 80 ms, the latest value wins.
  clearTimeout(flushTimer);
  flushTimer = setTimeout(flush, Math.max(0, lastFlush + 80 - now()));
}
function flush(all = false) {
  lastFlush = now();
  for (const [toy, p] of pending) {
    if (now() - p.born > 15000) { pending.delete(toy); continue; }
    if (!p.dirty && !all && now() - p.sentAt < 1000) continue;
    p.dirty = false; p.sentAt = now();
    send("set", { toy, ...p.fields }, s => { if (!p.dirty) p.seq = s; });
  }
}
// Delivered only when ack is the seq of the latest send; a larger ack proves nothing about this set (it is re-sent).
function acked(ack) { for (const [toy, p] of pending) if (p.seq && !p.dirty && p.seq === ack) pending.delete(toy); }

// ---------------------------------------------------------------- owner messages (spec: Owner messages, Freshness)
async function onOwner(payload) {
  const body = await P.open(keys.ek, keys.O, payload);
  const v = body && await P.verifyBody(keys.O, P.parseJson(body));
  if (!v || v.id !== link.r) return; // junk, or not the owner's
  const d = v.data;
  const r = P.readHead(d) && R.take(d);
  if (!r) return; // left run, or replay
  if (r.gap) wantGap = true; // missed something: ask for info and state again
  heardAt = now(); silentTries = 0; quiet();
  const ours = d.run === R.run || (!R.run && (d.run === R.newest || !R.newest)); // shown before any run confirmed us
  if (d.t === "info") {
    const i = P.readInfo(d);
    if (!i) return;
    if (i.v !== 1) { tooNew = stopped = true; ws?.close(); return render(); }
    const fresh = !r.pk || r.info?.ek !== i.ek;
    r.info = { ...i, run: d.run };
    if (fresh) r.pk = await P.pairKey(me.ecdh, i.ekRaw, roomRaw, r.raw);
    R.newest = d.run; pk = R.pk;
    if (d.run === R.run || !R.run) { info = r.info; ownerGone = false; renderInfo(); }
    if (fresh) hello();
  } else if (d.t === "state") {
    const s = P.readState(d);
    if (!s) return;
    const t0 = now();
    s.toys.forEach(x => x.at = t0); // phase anchor on our clock
    const mine = s.ctl.find(c => c.id === me.id), step = R.state(d.run, !!mine);
    if (step === "ignore") return; // another run that has not admitted us
    if (step === "switch") { // the owner restarted and stopped everything
      pk = R.pk; byeFrame = null; joined = false; pending.clear();
      if (r.info) { info = r.info; renderInfo(); }
    }
    state = { ...s, run: d.run }; ownerGone = false;
    if (d.run === R.run) wantGap = false;
    if (joined && !mine) pending.clear(); // dropped (timeout): hello re-admits us under the same id
    joined = !!mine && d.run === R.run;
    if (joined) acked(mine.ack);
    render();
  } else if (d.t === "chat") {
    const c = ours && P.readChat(d);
    if (c) chatAdd({ ...c, mine: c.from === me.id });
  } else if (d.t === "event") {
    const e = ours && P.readEvent(d);
    if (e) chatEvent(t("ev_" + e.e, e.name));
  } else if (d.t === "close" && R.close(d.run)) {
    pk = byeFrame = null; joined = false; ownerGone = true; pending.clear();
    render();
  }
}

// ---------------------------------------------------------------- connection: one broker at a time (spec: Controller state machine)
const hostOf = url => { try { return new URL(url).hostname; } catch { return url; } }; // the broker check lets odd hosts through
const SILENCE_MS = 25000;
let brokerIdx = 0, retry = 0, upSince = 0, silentTries = 0, silenceTimer = 0, statusText = "", joinedAt = 0;
function connect() {
  if (stopped) return;
  let sock;
  const url = BROKERS[brokerIdx % BROKERS.length];
  try { sock = ws = new WebSocket(url, "mqtt"); } catch { ws = null; return reconnect(url); }
  statusText = t("connecting_to", hostOf(url)); render();
  sock.binaryType = "arraybuffer";
  const read = P.mqttReader();
  let chain = Promise.resolve(); // handled one after another: checks are async, order matters (replays)
  const ack = setTimeout(() => sock.close(), 15000); // no answer from the broker
  sock.onopen = () => sock.send(P.mqttConnect(P.clientId()));
  sock.onmessage = ev => { chain = chain.then(async () => {
    for (const m of read(new Uint8Array(ev.data))) {
      if (ws !== sock) return;
      if (m.type === 2) {
        clearTimeout(ack);
        if (m.body[1] !== 0) { sock.close(); return; } // refused
        sock.send(P.mqttSubscribe(1, [keys.O])); upSince = now(); statusText = "";
        hello(); flush(true); quiet(); render();
      }
      if (m.type === 3 && !m.retain && m.topic === keys.O) await onOwner(m.payload);
    }
  }).catch(() => sock.close()); }; // broken stream
  sock.onclose = () => {
    clearTimeout(ack);
    if (ws !== sock) return;
    ws = null; clearTimeout(silenceTimer);
    reconnect(url);
  };
}
function reconnect(url) {
  if (stopped) return render();
  if (upSince && now() - upSince > 30000) retry = 0; // a broker that drops us at once keeps backing off
  upSince = 0;
  if (retry % 2) brokerIdx++; // the same broker twice, then the next one
  const d = Math.min(30000, 1000 * 2 ** Math.min(5, retry++));
  statusText = t("retry", hostOf(url), Math.round(d / 1000)); render();
  setTimeout(connect, d);
}
// Owner silent for 25 s: shown offline, then this broker again, then the next one (the owner may be there).
function quiet() {
  clearTimeout(silenceTimer);
  silenceTimer = setTimeout(() => {
    render();
    if (!ws || BROKERS.length < 2) return; // one broker: stay on it and wait
    silentTries++; retry = 0;
    if (silentTries % 2 === 0) brokerIdx++;
    ws.close();
  }, SILENCE_MS);
}

// Leaving: bye, disconnect, forget the keys.
async function leave() {
  stopped = true;
  if (pk) await send("bye", {});
  ws?.send(new Uint8Array([0xe0, 0])); ws?.close(); // DISCONNECT
  session.del(SESSION);
  location.replace(location.pathname);
}

// ---------------------------------------------------------------- controls (one set, for the toy on screen)
let saved = {};
try { saved = JSON.parse(local.get("apxxplug") || "{}"); } catch {}
const prefs = { mode: 0, fall: false, fallSec: 4, ...(saved && typeof saved === "object" ? saved : {}) };
if (![0, 1, 2, 3].includes(prefs.mode)) prefs.mode = 0;
prefs.fallSec = Number.isFinite(prefs.fallSec) ? Math.min(60, Math.max(1, prefs.fallSec)) : 4;
prefs.fall = prefs.fall === true;
const savePrefs = () => local.set("apxxplug", JSON.stringify(prefs));
const tempoOf = f => 0.25 * 16 ** f, tempoFrac = s => clamp(Math.log(s / 0.25) / Math.log(16));
const pct = f => Math.round(f * 100) + "%", spd = f => tempoOf(f).toFixed(2) + "x";
const pads = []; // [pad, xAxis, yAxis]; axis 1 = power, 2 = tempo

function chips(box, labels, selected, pick) {
  box.replaceChildren(...labels.map((l, i) => { const b = el("button", "", l); b.type = "button"; b.onclick = () => { pick(i); render(); }; return b; }));
  box.sync = () => [...box.children].forEach((b, i) => { b.classList.toggle("on", i === selected()); b.setAttribute("aria-pressed", i === selected()); });
  box.sync();
}

function buildControls() {
  const pad = (mode, x, y, name, label, cls) => { const p = new Pad(mode, name, label, cls); pads.push([p, x, y]); return p.el; };
  const box = (cls, ...kids) => { const d = el("div", cls); d.append(...kids); return d; };
  const pw = t("power"), tm = t("tempo");
  const boxes = [
    box("", pad(H, 1, 0, pw, x => `${pw} ${pct(x)}`), pad(H, 2, 0, tm, x => `${tm} ${spd(x)}`)),
    box("vrow", pad(V, 0, 1, pw, (x, y) => `${pw} ${pct(y)}`), pad(V, 0, 2, tm, (x, y) => `${tm} ${spd(y)}`)),
    box("mixed", pad(V, 0, 1, pw, (x, y) => pct(y)), pad(H, 2, 0, tm, x => `${tm} ${spd(x)}`)),
    box("", pad(XY, 2, 1, `${pw} · ${tm}`, (x, y) => `${pw} ${pct(y)} · ${tm} ${spd(x)}`), el("p", "help", t("xy_help"))),
  ];
  $("pads").append(...boxes);
  for (const [p, xa, ya] of pads) p.onChange = (x, y) => {
    const f = {};
    for (const [axis, v] of [[xa, x], [ya, y]]) {
      if (axis === 1) f.level = P.r3(v);
      if (axis === 2) f.speed = P.r3(tempoOf(v));
    }
    if (cur) want(cur, f);
  };
  const showMode = () => { boxes.forEach((b, i) => b.classList.toggle("hidden", i !== prefs.mode)); pads.forEach(([p]) => p.draw()); };
  chips($("modes"), L[LANG].modes, () => prefs.mode, i => { prefs.mode = i; savePrefs(); showMode(); });
  showMode();
  chips($("falls"), L[LANG].falls, () => prefs.fall ? 1 : 0, i => { prefs.fall = i === 1; savePrefs(); });
  fader($("fallbox"), t("fall_time"), 1, 60, true, v => v.toFixed(1) + " s", () => prefs.fallSec, v => { prefs.fallSec = v; savePrefs(); });
  // STOP is {"level": 0}, and replaces whatever else was waiting for this toy.
  $("stop").onclick = () => { pads.forEach(([p]) => p.cancelFall()); if (cur) want(cur, { level: 0 }, true); };
  $("back").onclick = () => openToy(null);
  // Theme switch: canvases take their colors from CSS.
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { pads.forEach(([p]) => p.draw()); faderPads.forEach(p => p.draw()); drawWave(); });
}

const faders = [], faderPads = [];
function fader(parent, name, lo, hi, log, fmt, get, set) {
  const value = f => log ? lo * (hi / lo) ** f : lo + f * (hi - lo);
  const fracOf = v => clamp(log ? Math.log(v / lo) / Math.log(hi / lo) : (v - lo) / (hi - lo));
  const p = new Pad(H, name, x => `${name}: ${fmt(value(x))}`, "fader");
  p.onChange = x => set(value(x));
  parent.append(p.el);
  faderPads.push(p);
  faders.push(() => { const v = get(); if (v != null) p.show(fracOf(v), 0); });
}

// Pattern editor: every change sends the whole tweaked pattern, which keeps playing (same shape, same phase), marked with "*".
function buildEditor() {
  const ed = $("editor");
  const pat = () => toyState(cur)?.pattern;
  const tweak = (k, v) => {
    const s = toyState(cur);
    if (!s) return;
    const base = s.pattern ?? P.readPattern({});
    s.pattern = { ...base, [k]: typeof v === "number" ? P.r3(v) : v, name: P.line(base.name.replace(/\*$/, "").slice(0, 31) + "*", 32) };
    drawWave();
    want(cur, { pattern: s.pattern });
  };
  const sub = t => ed.append(el("p", "help", t));
  sub(t("shape")); const shapes = el("div", "pills"); ed.append(shapes);
  chips(shapes, L[LANG].shapes, () => P.SHAPES.indexOf(pat()?.shape), i => tweak("shape", P.SHAPES[i]));
  const pct100 = v => Math.round(v * 100) + "%";
  fader(ed, t("period"), 0.1, 30, true, v => v.toFixed(2) + " s", () => pat()?.period, v => tweak("period", v));
  fader(ed, t("low"), 0, 1, false, pct100, () => pat()?.low, v => tweak("low", v));
  fader(ed, t("high"), 0, 1, false, pct100, () => pat()?.high, v => tweak("high", v));
  fader(ed, t("duty"), 0.02, 0.98, false, pct100, () => pat()?.duty, v => tweak("duty", v));
  fader(ed, t("steps"), 1, 12, false, v => Math.round(v), () => pat()?.steps, v => tweak("steps", Math.round(v)));
  sub(t("envelope")); const envs = el("div", "pills"); ed.append(envs);
  chips(envs, L[LANG].envs, () => P.ENVS.indexOf(pat()?.envelope), i => tweak("envelope", P.ENVS[i]));
  fader(ed, t("env_period"), 2, 300, true, v => Math.round(v) + " s", () => pat()?.envelopePeriod, v => tweak("envelopePeriod", v));
  fader(ed, t("env_depth"), 0, 1, false, pct100, () => pat()?.depth, v => tweak("depth", v));
  fader(ed, t("jitter"), 0, 1, false, pct100, () => pat()?.jitter, v => tweak("jitter", v));
  ed.syncAll = () => { shapes.sync(); envs.sync(); };
}

// ---------------------------------------------------------------- room view
const TOY_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c3 3 4.5 6 4.5 9a4.5 4.5 0 0 1-9 0c0-3 1.5-6 4.5-9zM12 16.5V21M8.5 21h7"/></svg>'; // static markup, no remote data
const cards = new Map(); // toy id -> card button
function chip(text, cls = "") { return el("span", "chip " + cls, text); }

function renderInfo() {
  $("title").textContent = info.name || t("room");
  document.title = (info.name || t("room")) + " · APxxPlug";
  $("desc").textContent = info.desc;
  const presets = info.presets.map((p, i) => [p, i]).filter(([p]) => p); // a broken preset keeps its index free
  chips($("presets"), presets.map(([p]) => p.name || "–"), () => presets.findIndex(([p]) => p.name && p.name === toyState(cur)?.pattern?.name),
    i => cur && want(cur, { preset: presets[i][1] }));
  cards.clear();
  $("toys").replaceChildren(...info.toys.map(x => {
    const b = el("button", "card toycard"); b.type = "button";
    const icon = el("span", "toyicon"); icon.innerHTML = TOY_ICON;
    const text = el("div"); text.append(el("b", "", x.name || t("toy")), el("span"));
    b.append(icon, text, el("span", "chev", "›"));
    b.onclick = () => openToy(x.id);
    cards.set(x.id, b);
    return b;
  }));
  if (cur && !toyInfo(cur)) cur = null;
  if (!cur && info.toys.length === 1) cur = info.toys[0].id; // one toy: straight to its controls
  render();
}

function openToy(id) {
  cur = id;
  pads.forEach(([p]) => p.cancelFall());
  render();
  scrollTo(0, 0);
}

function roomStatus() {
  if (tooNew) return t("update");
  if (ownerGone) return t("owner_left");
  if (statusText) return statusText;
  if (!heardAt) return now() - joinedAt > 15000 ? t(link.pw ? "offline_or_pw" : "offline") : t("waiting_owner");
  if (!online()) return t("offline");
  if (isFull()) return t("full");
  if (!joined) return t("joining");
  return "";
}

function render() {
  if (!link || !keys) return;
  $("falls").sync?.(); $("modes").sync?.(); $("presets").sync?.(); $("editor").syncAll?.();
  $("fallbox").classList.toggle("hidden", !prefs.fall);
  faders.forEach(f => f());
  const on = online(), full = isFull(), status = roomStatus();
  $("status").textContent = status;
  $("repw").classList.toggle("hidden", !(link.pw && !heardAt && status === t("offline_or_pw")));
  $("roomchips").replaceChildren(...(state ? [
    chip(on ? t("online") : t("offline_chip"), "dot " + (on ? "ok" : "bad")),
    ...(on ? [chip(plural("people", state.ctl.length))] : []),
  ] : []));

  const ti = toyInfo(cur);
  $("toys").classList.toggle("hidden", !!ti);
  $("toy").classList.toggle("hidden", !ti);
  keepAwake(!!ti);
  tick();
  if (chatOn) renderChat();
  if (!ti) return;
  const s = toyState(cur);
  $("back").classList.toggle("hidden", info.toys.length < 2);
  $("toyname").textContent = ti.name || t("toy");
  const who = s && s.on && on ? whoLine(s) : "";
  $("toychips").replaceChildren(...[
    ...(who ? [chip(who, s.src === "remote" && s.by === me.id ? "acc" : "")] : []),
    ...(ti.cap < 1 ? [chip(t("cap", Math.round(ti.cap * 100)))] : []),
  ]);
  const off = !!s && !s.on;
  $("why").textContent = on && joined && off ? t("toy_off") : "";
  const blocked = !s || !on || !joined || off || !pk;
  document.querySelectorAll(".ctl").forEach(e => { e.classList.toggle("locked", blocked); e.inert = blocked; });
  $("stop").disabled = blocked;
  if (!s) return;
  const power = s.level, tempo = tempoFrac(s.speed);
  for (const [p, xa, ya] of pads) {
    const v = a => a === 1 ? power : a === 2 ? tempo : 0;
    p.fallPerSec = prefs.fall && !blocked && (xa === 1 || ya === 1) ? 1 / prefs.fallSec : 0;
    p.show(v(xa), v(ya));
  }
  drawWave();
}

// Live output, rendered here from the pattern: the big number and the card lines, 10 times a second while visible.
function tick() {
  for (const [id, card] of cards) {
    const s = toyState(id);
    card.classList.toggle("off", !!s && !s.on);
    card.children[1].lastChild.textContent = !s ? "" : !s.on ? t("off") : [online() ? whoLine(s) : "", pctText(s)].filter(Boolean).join(" · ");
  }
  $("out").textContent = pctText(toyState(cur));
}
setInterval(() => { if (link && keys && !document.hidden) tick(); }, 100);

function drawWave() {
  const c = $("wave"), g = c.getContext("2d"), p = toyState(cur)?.pattern;
  g.clearRect(0, 0, c.width, c.height);
  if (!p) return;
  const span = Math.max(4, Math.min(60, p.period * 3, p.envelope !== "NONE" ? p.envelopePeriod : 1e9));
  g.strokeStyle = color("--acc"); g.lineWidth = 3; g.lineJoin = "round"; g.beginPath();
  for (let x = 0; x <= c.width; x += 2) {
    const y = c.height - 6 - P.at(p, x / c.width * span) * (c.height - 12);
    x ? g.lineTo(x, y) : g.moveTo(x, y);
  }
  g.stroke();
}

// Keep the screen on while a toy is open (released by the browser when the tab hides: asked again on return).
let wake = null, waking = false;
async function keepAwake(on) {
  if (on && !wake && !waking && navigator.wakeLock && !document.hidden) {
    waking = true;
    try { wake = await navigator.wakeLock.request("screen"); wake.onrelease = () => { wake = null; }; } catch {}
    waking = false;
    if (!toyInfo(cur)) keepAwake(false); // closed while asking
  } else if (!on && wake) { wake.release().catch(() => {}); wake = null; }
}

// ---------------------------------------------------------------- chat
// The owner relays every line on O, so only those count. Kept in this page only: nothing is saved.
const NAME_COLORS = ["#42a5f5", "#66bb6a", "#ffa726", "#ab47bc", "#26c6da", "#d4b106"]; // same person, same color
const colorOf = id => { // Kotlin's String.hashCode, floorMod
  const h = [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 0);
  return NAME_COLORS[((h % NAME_COLORS.length) + NAME_COLORS.length) % NAME_COLORS.length];
};
let chatOn = false, chatOpen = false, chatTotal = 0, chatSeen = 0, lastLine = "";
function chatAppend(node) {
  const box = $("chatlines"), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
  box.querySelector(".help")?.remove();
  box.append(node);
  if (box.children.length > 200) box.firstChild.remove();
  if (atEnd || node.classList.contains("mine")) box.scrollTop = box.scrollHeight;
  renderChat();
}
function chatAdd(line) {
  chatTotal++;
  lastLine = line.mine ? line.text : `${line.name}: ${line.text}`; // own lines without a prefix
  const m = el("div", "msg" + (line.mine ? " mine" : ""));
  if (!line.mine) { const n = el("b", "", line.name); n.style.color = line.from ? colorOf(line.from) : "var(--acc-text)"; m.append(n); }
  m.append(line.text);
  chatAppend(m);
}
// Join/leave: a muted line, not unread. The bar shows whichever came last.
function chatEvent(text) { lastLine = text; chatAppend(el("div", "sys", text)); }
function renderChat() {
  if (chatOpen) chatSeen = chatTotal;
  const unread = chatTotal - chatSeen;
  $("chatbadge").textContent = unread; $("chatbadge").classList.toggle("hidden", !unread);
  $("chatlast").textContent = lastLine || t("chat_empty_short");
  $("chatbody").classList.toggle("hidden", !chatOpen); $("chat").classList.toggle("open", chatOpen);
  $("chathead").setAttribute("aria-expanded", chatOpen);
  const can = !!(ws && ws.readyState === 1 && pk && joined && online());
  $("chatin").disabled = $("chatform").querySelector("button").disabled = !can;
  $("chatin").placeholder = can ? t("chat_hint") : $("status").textContent || t("chat_hint");
}
function chatStart() {
  chatOn = true;
  $("chat").classList.remove("hidden");
  // Room content scrolls clear of the bar, open or closed.
  new ResizeObserver(() => document.documentElement.style.setProperty("--chat-h", $("chat").offsetHeight + "px")).observe($("chat"));
  $("chatlines").replaceChildren(el("p", "help", t("chat_empty")));
  $("chathead").onclick = () => { chatOpen = !chatOpen; renderChat(); if (chatOpen) $("chatlines").scrollTop = 1e9; };
  $("chatform").onsubmit = e => {
    e.preventDefault();
    const text = P.line($("chatin").value, 300);
    if (!text || $("chatin").disabled) return;
    send("chat", { text }); $("chatin").value = "";
  };
  renderChat();
}

// ---------------------------------------------------------------- entering a room
function saveLink(l, K) { session.set(SESSION, JSON.stringify({ f: P.linkFragment(l), K: K ? P.b64u(K) : undefined })); }
function loadLink() {
  try {
    const s = JSON.parse(session.get(SESSION));
    const l = P.readLink(s.f), K = typeof s.K === "string" && /^[\w-]{43}$/.test(s.K) ? P.unb64u(s.K) : null;
    return l && { link: l, K };
  } catch { return null; }
}

function showOnly(id) { for (const s of ["lobby", "login", "room"]) $(s).classList.toggle("hidden", s !== id); }

async function enterRoom(l, K) {
  link = l;
  showOnly("room");
  $("title").textContent = t("connecting");
  if (/Android/i.test(navigator.userAgent)) { $("openapp").href = "apxxplug://join#" + P.linkFragment(l); $("openapp").classList.remove("hidden"); }
  BROKERS = l.b.length ? l.b.filter(usable) : P.DEFAULT_BROKERS;
  if (!BROKERS.length) { $("title").textContent = "APxxPlug"; $("status").textContent = t("no_wss"); return; }
  roomRaw = P.unb64u(l.r);
  K ??= l.k && P.unb64u(l.k);
  if (!K) return showLogin();
  keys = await P.roomKeys(K, roomRaw);
  me = await P.newController();
  showOnly("room");
  buildControls(); buildEditor(); chatStart();
  joinedAt = now();
  render();
  connect();
  // Hello every 5 s, also while waiting: the owner drops controllers silent for 15 s.
  setInterval(() => { if (ws?.readyState === 1) hello(); render(); }, 5000);
  setInterval(() => { if (ws?.readyState === 1) flush(); }, 1000);
  setInterval(() => ws?.readyState === 1 && ws.send(P.PINGREQ), 20000);
  // Background tabs get slow timers: say hello as soon as we are visible again.
  document.addEventListener("visibilitychange", () => { if (!document.hidden && ws?.readyState === 1) hello(); render(); });
  // Best effort: a bye sealed in advance (no time to seal in pagehide). Browsers may drop a frame sent while the page
  // goes away; then the owner times us out after 15 s, as it would anyway.
  addEventListener("pagehide", () => { if (byeFrame && ws?.readyState === 1) { ws.send(byeFrame); seq = Math.max(seq, byeSeq); } });
}

// Password rooms: the key takes 600 000 PBKDF2 rounds. The tab keeps the key, never the password.
function showLogin() {
  showOnly("login");
  $("pw").focus();
  $("loginform").onsubmit = async e => {
    e.preventDefault();
    const pw = $("pw").value;
    if ([...pw].length < 8) { $("loginerr").textContent = plural("password_short", 8); return; }
    const busy = on => { $("loginform").querySelectorAll("button, input").forEach(x => x.disabled = on); $("loginerr").textContent = ""; $("loginbusy").textContent = on ? t("key_busy") : ""; };
    busy(true);
    try {
      await new Promise(r => setTimeout(r, 30)); // let the busy state paint first
      const K = await P.passwordKey(pw, roomRaw);
      $("pw").value = "";
      saveLink(link, K);
      enterRoom(link, K);
    } catch { busy(false); }
  };
}

// ---------------------------------------------------------------- lobby: link, QR, servers, public list
let stopLobby = () => {};
function join(l) {
  stopLobby();
  saveLink(l);
  enterRoom(l);
}
$("linkform").onsubmit = async e => {
  e.preventDefault();
  const l = P.readLink($("link").value);
  $("linkerr").textContent = l ? "" : t("bad_link_in");
  if (!l) return;
  const pw = $("linkpw").value;
  if (l.pw && pw) { // password given here: derive now, with the busy state on this form
    const btns = $("linkform").querySelectorAll("button, input");
    btns.forEach(x => x.disabled = true); $("linkerr").textContent = t("key_busy");
    roomRaw = P.unb64u(l.r);
    const K = await P.passwordKey(pw, roomRaw).catch(() => null);
    btns.forEach(x => x.disabled = false); $("linkerr").textContent = "";
    if (!K) return;
    stopLobby(); saveLink(l, K); link = l; return enterRoom(l, K);
  }
  join(l);
};

// QR: BarcodeDetector where the browser has it, else jsQR (loaded only now).
let scanStream = null, scanning = false, jsqrLoad = null;
async function scan() {
  if (scanning) return;
  scanning = true; $("scanerr").textContent = "";
  $("scanner").classList.remove("hidden"); $("scanmsg").textContent = t("scan_help");
  let detect, stream;
  try {
    if ("BarcodeDetector" in window && (await BarcodeDetector.getSupportedFormats()).includes("qr_code")) {
      const d = new BarcodeDetector({ formats: ["qr_code"] });
      detect = async v => (await d.detect(v))[0]?.rawValue;
    } else {
      await (jsqrLoad ??= new Promise((ok, fail) => { const s = el("script"); s.src = "assets/jsQR.js"; s.onload = ok; s.onerror = fail; document.head.append(s); })
        .catch(e => { jsqrLoad = null; throw e; }));
      const c = el("canvas"), g = c.getContext("2d", { willReadFrequently: true });
      detect = async v => {
        c.width = v.videoWidth; c.height = v.videoHeight; if (!c.width) return null;
        g.drawImage(v, 0, 0);
        return jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: "dontInvert" })?.data;
      };
    }
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
  } catch { if (scanning) { stopScan(); $("scanerr").textContent = t("no_camera"); } return; }
  if (!scanning) return stream.getTracks().forEach(x => x.stop()); // closed while the camera was starting
  scanStream = stream;
  const v = $("video"); v.srcObject = stream; await v.play().catch(() => {});
  while (scanStream === stream) {
    const text = v.readyState >= 2 ? await detect(v).catch(() => null) : null;
    if (text) {
      const l = P.readLink(text);
      if (l) { stopScan(); return join(l); }
      $("scanmsg").textContent = t("scan_none");
    }
    await new Promise(r => setTimeout(r, 250));
  }
}
function stopScan() { scanning = false; scanStream?.getTracks().forEach(x => x.stop()); scanStream = null; $("scanner").classList.add("hidden"); }
$("scan").onclick = scan; $("scanclose").onclick = stopScan;

$("servers").value = savedServers().join("\n");
$("savesrv").onclick = () => {
  const list = $("servers").value.split(/\s+/).filter(Boolean);
  const bad = list.find(u => !usable(u)) || (list.length > 8 && list[8]);
  $("serverr").textContent = bad ? `${t("bad_server")}: ${bad.slice(0, 80)}` : "";
  if (bad) return;
  local.set("apxxplug.servers", JSON.stringify(list));
  location.reload();
};

// Public list: signed entries on pl/1/<room>, one ask on connect. Text goes in as textContent only.
function lobby() {
  showOnly("lobby");
  const custom = savedServers().filter(usable), servers = custom.length ? custom : P.DEFAULT_BROKERS;
  const seen = new Map();
  let idx = 0, tries = 0, sock = null, chain = Promise.resolve(), upAt = 0, lookingUntil = 0, closed = false;
  $("search").oninput = () => draw();
  const draw = () => {
    if (!sock || sock.readyState !== 1) return;
    const all = P.listShown(seen, Date.now());
    const q = $("search").value.trim().toLocaleLowerCase();
    const rows = q ? all.filter(e => (e.name + "\n" + e.desc).toLocaleLowerCase().includes(q)) : all;
    $("lstatus").textContent = all.length ? plural("list_n", rows.length) : "";
    const empty = !all.length ? t(now() < lookingUntil ? "looking" : "list_empty") : !rows.length ? t("no_results") : "";
    $("list").replaceChildren(...(empty ? [el("p", "empty", empty)] : rows.map(e => {
      const c = el("div", "card entry"), text = el("div");
      text.append(el("h3", "", e.name || t("room")));
      if (e.desc) text.append(el("p", "", e.desc));
      const b = el("button", "btn " + (e.k ? "primary" : "outline"), e.k ? t("control") : "🔒 " + t("needs_pw"));
      b.type = "button";
      // The entry names the room's servers; without them the room is where we found the entry.
      b.onclick = () => join({ r: e.room, k: e.k, pw: e.pw, b: e.b.length ? e.b : custom });
      c.append(text, b);
      return c;
    })));
  };
  const again = () => {
    if (closed) return;
    idx++;
    if (upAt && now() - upAt > 30000) tries = 0;
    upAt = 0;
    const d = Math.min(30000, 1000 * 2 ** Math.min(5, tries++));
    $("lstatus").textContent = t("retry", hostOf(servers[(idx - 1) % servers.length]), Math.round(d / 1000));
    setTimeout(go, d);
  };
  const go = () => {
    if (closed) return;
    let s;
    try {
      const url = servers[idx % servers.length];
      $("lstatus").textContent = t("connecting_to", hostOf(url));
      s = sock = new WebSocket(url, "mqtt");
    } catch { sock = null; return again(); }
    s.binaryType = "arraybuffer";
    const read = P.mqttReader();
    const ack = setTimeout(() => s.close(), 15000); // no answer from the broker
    s.onopen = () => s.send(P.mqttConnect(P.clientId()));
    // Checked one after another, so an entry and its removal keep their order.
    s.onmessage = ev => { chain = chain.then(async () => {
      for (const m of read(new Uint8Array(ev.data))) {
        if (m.type === 2) {
          clearTimeout(ack);
          if (m.body[1] !== 0) { s.close(); return; }
          s.send(P.mqttSubscribe(1, [P.LIST + "+"])); s.send(P.mqttPublish(P.ASK, new Uint8Array(0))); // listed owners answer
          upAt = now(); lookingUntil = now() + 3000; setTimeout(draw, 3100);
        }
        if (m.type !== 3 || m.retain) continue;
        const e = await P.readListMessage(m.topic, m.payload, Date.now() / 1000);
        if (!e || (e.b?.length && !e.b.some(usable))) continue; // junk, or servers out of reach for a web page
        P.listAdd(seen, e, Date.now());
      }
      draw();
    }).catch(() => s.close()); }; // broken stream
    s.onclose = () => { clearTimeout(ack); if (sock === s) sock = null; again(); };
  };
  go();
  const timers = [setInterval(draw, 30000), setInterval(() => sock?.readyState === 1 && sock.send(P.PINGREQ), 20000)];
  stopLobby = () => { closed = true; timers.forEach(clearInterval); sock?.close(); sock = null; };
}

// ---------------------------------------------------------------- start
// The link comes in the fragment: read it, then take it out of the address bar and history at once (spec: Links).
function start() {
  if (!globalThis.crypto?.subtle) { document.body.prepend(el("p", "err", t("https"))); return; }
  const hash = location.hash;
  if (hash) history.replaceState(null, "", location.pathname + location.search);
  const fromHash = hash && P.readLink(hash);
  if (fromHash) { saveLink(fromHash); return enterRoom(fromHash); }
  if (/[#&]r=/.test(hash)) { // a room link, but cut or mangled
    showOnly("room"); $("title").textContent = "APxxPlug"; $("status").textContent = t("bad_link") + ". " + t("bad_link_help");
    return;
  }
  const s = loadLink();
  if (s) return enterRoom(s.link, s.K);
  lobby();
}
$("leave").onclick = $("leave2").onclick = leave;
$("loginback").onclick = () => { session.del(SESSION); location.replace(location.pathname); };
$("repw").onclick = () => { saveLink(link); location.reload(); }; // the same link without the key: asks for the password again
addEventListener("hashchange", () => location.reload()); // a link pasted into the address bar
start();
