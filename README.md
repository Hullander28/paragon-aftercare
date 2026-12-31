# Paragon Aftercare

A zero-dependency, mobile-first static PWA for tattoo aftercare. Live: https://hullander28.github.io/paragon-aftercare/

- Branded welcome and 20-second setup (tattoo name, placement, SecondSkin/Saniderm or traditional wrap, date, artist)
- **Today**: healing day, streak, daily checklist for 4 healing phases, add reminders to calendar (.ics)
- **Timeline**: 6-week phase roadmap, do's and don'ts, "Is This Normal?" guide
- **Journal**: photo check-ins compressed on the phone and saved in IndexedDB, Day 1 vs Latest comparison
- **Care**: countdown to day 42, book / text / call the studio, directions
- **Messages**: optional studio chat; shows a friendly offline state when there is no connection
- **Parlor**: play the bundled Paragon Parlor game from `./parlor/index.html`; the game loads only while the tab is open and keeps its own save
- **Studio QR** (`#shop`): white-label branding, local QR generator, QR PNG share/download, printable counter card

White-label QR links can carry `?shop=&mono=&tag=&accent=&phone=&book=&addr=&hours=&email=`.
All client data stays on the client's phone (localStorage + IndexedDB). The aftercare shell, icons, self-hosted Fraunces and Plus Jakarta Sans fonts, and Parlor tab work offline. Studio Messages needs a network connection.

QR code generation uses qrcode-generator by Kazuhiko Arase (MIT), bundled in `vendor/` and loaded when the Studio QR page opens.

## Offline Parlor bundle

Refresh the local game files with:

```bash
./scripts/bundle-offline.sh
```

The script clones/builds [Hullander28/parlor](https://github.com/Hullander28/parlor), copies the playable build into `parlor/`, recompresses JPG art at quality 78, and checks for missing assets or unexpected external URLs. It leaves out Parlor's own `sw.js` and disables that game's service-worker registration so Aftercare's worker remains the only offline cache for `./parlor/`. It also leaves out Parlor's `mobile-monetization.js` and `mobile-monetization-config.js` and strips those script tags from the bundled `parlor/index.html`, because Aftercare is free with no ads or in-app purchases. The standalone Parlor game is unchanged. Commit the updated `parlor/` folder after running it.

## Native app packaging

`scripts/pack-www.sh` copies the shippable web assets into `www/` for Capacitor iOS and Android builds. It excludes developer files such as `README.md`, `scripts/`, and git metadata so those files do not ship inside the mobile app bundle. It also refuses to pack Parlor monetization scripts or a `parlor/index.html` that still loads them.

```bash
./scripts/pack-www.sh
```
