# apxxplug.github.io

The website of [APxxPlug](https://github.com/apxxplug/apxxplug), served at **https://apxxplug.github.io/**.
Static files, no build step and no dependencies:

- `index.html`: landing page with the APK download.
- `app.html` (served as `/app`): the web controller. It browses public toys, joins a room from a link or QR code,
  and controls the shared toys, with chat.
- `assets/`: shared style and script, `jsQR.js` (QR fallback, jsQR 1.4.0, Apache-2.0, loaded only when the browser has no
  BarcodeDetector), and `screens/` with the app screenshots (`<name>-light.png` / `<name>-dark.png`).
- `.well-known/assetlinks.json`: lets `https://apxxplug.github.io/app` links open the Android app.

All control traffic is end-to-end encrypted in the browser (Web Crypto, AES-256-GCM, ECDSA P-256 signatures) and goes
through public MQTT brokers. The wire format is described in [the app repository](https://github.com/apxxplug/apxxplug/blob/main/docs/PROTOCOL.md).

To try changes locally, serve the folder over HTTP (Web Crypto needs a secure context; `localhost` counts):

```sh
python -m http.server 8080
```

License: [ISC](LICENSE).
