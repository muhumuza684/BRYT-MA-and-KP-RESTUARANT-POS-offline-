# Bryt Ma & KP POS

Offline restaurant POS for Windows. Built in Uganda by Bright MA and Peter K.
No server, no internet needed. Data stays on the PC it is installed on.

## Publish a download button (GitHub)
1. Create a GitHub repo and push this folder.
2. Tag a release: `git tag v1.0.0 && git push origin v1.0.0`
3. GitHub Actions builds `Bryt-Ma-KP-POS-Setup.exe` and attaches it to the Release.
4. Link your website/button to: `https://github.com/<you>/<repo>/releases/latest`

## Build on your own PC instead
Install Node.js 20, then: `npm install` and `npm run dist`. The installer appears in `dist/`.

## Update the POS
Replace `app/index.html`, then in `package.json` bump `version`, and push a new tag (v1.0.1).
Print hook: `app/index.html` calls `window.brytmaPrint(...)` (one small edit from the web version).

## For the client
- Install, open "Bryt Ma & KP POS" from the desktop shortcut.
- Printing menu: pick the printer, or turn pop-ups on/off.
- Records folder: `Documents\Bryt Ma & KP POS` (menu: Records > Open records folder).
  - `Backups` : automatic copy of all data every 5 minutes and on exit, one file per day, last 30 kept.
  - `Exports` : every CSV / backup the POS downloads is saved here automatically.
- If the data is ever lost, the app offers to restore the latest backup on start.
- Live data is also kept in `%APPDATA%\Bryt Ma & KP POS`. Uninstalling keeps both.
- Windows may show "Windows protected your PC" (unsigned app): More info > Run anyway.

## Landing page and direct download
Landing page: `docs/index.html` (served by GitHub Pages from the `/docs` folder).
Direct download of the newest installer, always:
`https://github.com/muhumuza684/BRYT-MA-and-KP-RESTUARANT-POS-offline-/releases/latest/download/Bryt-Ma-KP-POS-Setup.exe`
