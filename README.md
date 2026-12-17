# Bryt Ma & KP POS

A simple point of sale for restaurants, hotels and food shops. It works without internet,
prints receipts, controls staff access and keeps records on your own computer.
Built in Uganda by Bright MA and Peter K.

**Download for Windows 10 or 11 (64-bit):**
https://muhumuza684.github.io/BRYT-MA-and-KP-RESTUARANT-POS-offline-/

Direct installer link (always the newest version):
https://github.com/muhumuza684/BRYT-MA-and-KP-RESTUARANT-POS-offline-/releases/latest/download/Bryt-Ma-KP-POS-Setup.exe

If Windows says "Windows protected your PC", click More info, then Run anyway.

## For the developers

| Path | What it is |
|---|---|
| `app/index.html` | The POS itself (one file) |
| `main.js`, `preload.js` | The Windows app wrapper: window, printing, backups |
| `build/` | App icon |
| `docs/` | The landing page (GitHub Pages serves this folder) |
| `.github/workflows/build.yml` | Builds the installer on GitHub |
| `release.ps1` | Publishes a new version |

Publish a new version after making changes:

    powershell -ExecutionPolicy Bypass -File .\release.ps1

Local test: `npm install` then `npm start`.

Contact: peterkirabira209@gmail.com, brytma616@gmail.com
