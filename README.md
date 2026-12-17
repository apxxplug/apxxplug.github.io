# apxxplug.github.io

The website of [APxxPlug](https://github.com/apxxplug/apxxplug), served at **https://apxxplug.github.io/**.
Static files, no build step and no dependencies:

- `index.html`: landing page with the APK download. The English text is in the HTML; `assets/index.js` switches to Polish.
- `app.html` (served as `/app`): the web controller. It browses public toys, joins a room from a link or QR code,
  and controls the shared toys, with chat. The code is `assets/app.js` (page) and `assets/proto.js` (protocol: keys,
  envelope, signatures, links, data checks, MQTT, patterns; no DOM).
- `assets/`: shared style and script (`site.css`, `site.js`), icons, `jsQR.js` (QR fallback, jsQR 1.4.0, Apache-2.0, loaded
  only when the browser has no BarcodeDetector), and `screens/` with the app screenshots,
  `<name>-<lang>-<theme>.webp` / `.png` (lang `en` or `pl`, theme `light` or `dark`).
- `tools/`: `test.mjs` checks `proto.js` against a small owner written in the test; `vectors.mjs` checks it byte for byte
  against the app's `docs/protocol-vectors.json`.
- `.well-known/assetlinks.json`: lets `https://apxxplug.github.io/app` links open the Android app.

All room traffic is end-to-end encrypted in the browser (Web Crypto: AES-256-GCM, ECDSA and ECDH P-256, HKDF, PBKDF2)
and goes through public MQTT brokers. The protocol is described in [the app repository](https://github.com/apxxplug/apxxplug/blob/main/docs/PROTOCOL.md).

To try changes locally, serve the folder over HTTP (Web Crypto needs a secure context; `localhost` counts) and open
`/app.html` (GitHub Pages serves it as `/app`, a plain local server does not):

```sh
python -m http.server 8080
node tools/test.mjs
node tools/vectors.mjs
```

New English screenshots: add `assets/screens/<name>-en-<theme>.{png,webp}`, point `index.html` at them and delete the
`SHOT_LANG` line in `assets/site.js`.

License: [ISC](LICENSE).
