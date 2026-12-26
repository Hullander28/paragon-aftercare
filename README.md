# Paragon Tattoos Aftercare & Heal Tracker

A zero-dependency, mobile-first static PWA for tattoo aftercare. Live: https://hullander28.github.io/paragon-aftercare/

- Branded welcome and 20-second setup (tattoo name, placement, SecondSkin/Saniderm or traditional wrap, date, artist)
- **Today**: healing day, streak, daily checklist for 4 healing phases, add reminders to calendar (.ics)
- **Timeline**: 6-week phase roadmap, do's and don'ts, "Is This Normal?" guide
- **Journal**: photo check-ins compressed on the phone and saved in IndexedDB, Day 1 vs Latest comparison
- **Care**: countdown to day 42, book / text / call the studio, directions
- **Parlor**: play Paragon Parlor (https://hullander28.github.io/parlor/) inside the app; the game loads only while the tab is open and keeps its own save
- **Studio QR** (`#shop`): white-label branding, local QR generator, QR PNG download, printable counter card

White-label QR links can carry `?shop=&mono=&tag=&accent=&phone=&book=&addr=&hours=&email=`.
All client data stays on the client's phone (localStorage + IndexedDB). Works offline after the first visit.

QR code generation uses qrcode-generator by Kazuhiko Arase (MIT), bundled in `vendor/`.
