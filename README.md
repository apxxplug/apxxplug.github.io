# apxxplug.github.io

The web controller for [APxxPlug](https://github.com/apxxplug/apxxplug), served at **https://apxxplug.github.io/**.

It is a single static page, `index.html`, with no build step and no dependencies. It lets people without the app:

- download the latest APxxPlug APK,
- browse the public list of shared toys,
- control a toy from a link that the owner shared from the app.

All control traffic is end-to-end encrypted in the browser (Web Crypto, AES-256-GCM) and goes through public MQTT brokers.
The wire format is described in [the app repository](https://github.com/apxxplug/apxxplug/blob/main/docs/PROTOCOL.md).

To try changes locally, serve the folder over HTTP (Web Crypto needs a secure context; `localhost` counts):

```sh
python -m http.server 8080
```

License: [ISC](LICENSE).
