# Bryt Ma & KP POS: user guide

## Install
1. Download from https://muhumuza684.github.io/BRYT-MA-and-KP-RESTUARANT-POS-offline-/
2. Run the installer. If Windows says "Windows protected your PC", click **More info**, then **Run anyway**.
3. Enter your restaurant name, owner account, menu and staff.

**You do not need to install SQL or any database.** SQLite is inside the app.

## Daily use
- **Sell:** tap items, choose payment, check the receipt, press OK to print.
- **Sizes:** in **Menu**, open an item, press **+ Add size**, then type each name and price.
- **Reports:** choose Day, Week, Month or Custom, then a download format.
- **Language and light or dark:** use the buttons at the top.
- **Calculator:** open **Tools**. Type in the business boxes, then press the button you need. Past results stay in **History**.
- **Welcome:** a message appears once each time the app opens. Press **Start working**.
- **Background:** in **Settings**, under **Background**, tap Stained glass (the default), Plain, Glowing lotus, Solar flower or Zebra. Tick **Show company name** to add your business name.
- **Spend:** add what was bought, then **Save spending**.
- **Analytics:** sales, spending and net money. Net money is sales minus spending, not accounting profit.
- **Close** returns you to Home. **Lock** when you leave the till.

## Stop fake receipts
1. Press **Security** and type the code on the receipt.
2. **Genuine:** give the food, then press **Food given**.
3. **Already served**, **Cancelled** or **Not found:** do not serve.

Receipts made before version 1.2.0 have no code.

## Where records are kept
| What | Where |
|---|---|
| Database | `%APPDATA%\\Bryt Ma & KP POS\\pos.db` |
| Readable backups | `Documents\\Bryt Ma & KP POS\\Backups` |
| Database copies | `Documents\\Bryt Ma & KP POS\\Backups\\Database` |

Records stay on this one computer. The app warns you when free disk space drops below 5 GB, 2 GB and 500 MB. Older records load when you open reports, so a large history can take a few seconds. **Copy the Backups folder to a flash disk every week.** To bring records back, use **Settings, Backup & data, Restore backup** with a .json backup file.

## Update
Close the app, download it again and run the installer. Your records stay.

## Help
muhumuzabright26@gmail.com · peterkirabira209@gmail.com
