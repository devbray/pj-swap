# Christmas PJ Swap 🦐🌈

A Secret Santa for Christmas pajamas, with a rainbow shrimp theme. Everyone gets the same link. Each person taps their name, adds sizes, and makes a **secret shrimp** (pick 1 of 9 rainbow shrimp and give it a name). That's their password. Once everyone has joined, the organizer draws names, and each person unlocks their match plus that person's sizes.

## How the secret stays secret
- When someone joins, their phone creates a lock and key. The key is protected by their secret shrimp.
- The organizer's draw locks each match so that only that giver's secret shrimp can open it. Then it saves the locked match to the Google Sheet.
- The sheet only ever holds scrambled matches. Nobody, including the organizer, can see who got whom by looking at the sheet.
- If someone forgets their shrimp, the organizer can **Reset** them. If names were already drawn, the organizer then has to draw again.

## Files
- `index.html`: the page family members see
- `setup.html`: the organizer page (names and partners, share link, who's joined, draw)
- `config.js`: settings (Google Apps Script URL, year, optional note)
- `google-apps-script.js`: paste into the Google Sheet's Apps Script (set `ADMIN_CODE` first)

## Next year
Clear the rows in the sheet (or make a new sheet with the same script), change `year` in `config.js`, and start again.
