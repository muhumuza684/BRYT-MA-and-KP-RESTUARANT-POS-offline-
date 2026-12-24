<p align="center">
  <img src="docs/icon.png" alt="Bryt Ma & KP POS" width="120">
</p>

<h1 align="center">Bryt Ma & KP POS</h1>

<p align="center">
  A simple point of sale for restaurants, hotels and food shops.<br>
  Works offline. Prints receipts. Keeps your records on your own computer.
</p>

<p align="center">
  <a href="https://github.com/muhumuza684/BRYT-MA-and-KP-RESTUARANT-POS-offline-/releases/latest/download/Bryt-Ma-KP-POS-Setup.exe"><b>Download Bryt Ma & KP POS for Windows</b></a>
  &nbsp;·&nbsp;
  <a href="https://muhumuza684.github.io/BRYT-MA-and-KP-RESTUARANT-POS-offline-/">More information</a>
</p>

<p align="center">
  <sub>Windows 10 or 11, 64-bit. If Windows says "Windows protected your PC", click More info, then Run anyway.</sub>
</p>

---

**[User guide](docs/GUIDE.md)** · [Wireframes](https://muhumuza684.github.io/BRYT-MA-and-KP-RESTUARANT-POS-offline-/wireframes.html) · [Clickable demo](https://muhumuza684.github.io/BRYT-MA-and-KP-RESTUARANT-POS-offline-/demo.html)

## What it does

- **Sell:** one receipt can hold many items. Items can have sizes that you name and price yourself.
- **Sections:** one menu, or separate breakfast, lunch, supper and drinks.
- **Spend, Analytics and Reports:** reports download as PDF, Word (.doc), Excel (.csv) or Markdown.
- **Security:** receipt codes, staff positions and passwords.
- **Languages:** English, Kiswahili, French, German and Chinese. Light and dark mode.
- **Tools:** calculator, plate profit and cash count, plus a built-in guide.
- **Make it yours:** stained glass background by default, plus Plain, Glowing lotus, Solar flower and Zebra, with your business name if you like. A welcome message greets staff.
- **Business calculator:** markup, discount, VAT 18%, bill splitting, change due, cash count and history.
- **Records:** the till opens with the last 90 days and loads older records when needed. Automatic backups and low-space warnings.

Records are stored in SQLite, which is built into the app. Nothing else to install.

## For the developers

| Path | What it is |
|---|---|
| `app/index.html` | The POS itself (one file) |
| `main.js`, `preload.js` | The Windows app wrapper: window, printing, backups |
| `db.js` | SQLite storage, move of old records, database copies |
| `build/` | App icon |
| `docs/` | The landing page (GitHub Pages serves this folder) |
| `.github/workflows/build.yml` | Builds the installer on GitHub |
| `release.ps1` | Publishes a new version |

Publish a new version after making changes:

    powershell -ExecutionPolicy Bypass -File .\release.ps1

Local test: `npm install` then `npm start`.

Contact: muhumuzabright26@gmail.com, peterkirabira209@gmail.com

Built in Uganda by Bright MA and Peter K.
