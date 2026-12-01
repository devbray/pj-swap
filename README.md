# Christmas PJ Swap

A Secret Santa for Christmas pajamas. Each person gets a private link. They enter their sizes, then see who they're getting PJs for, along with that person's sizes.

## How the secret stays secret
- Names are drawn on the organizer's device. Matches are never displayed during setup.
- Each person's match is locked inside **their own link** (the part after `#`). It isn't stored on GitHub or in the Google Sheet, and the `#` part is never sent to any server.
- The Google Sheet only holds names, sizes, and when each link was first opened.
- The organizer holds every link, so they *could* peek by opening one. If they do, the real owner sees a "this link was first opened on…" warning.

## Files
- `index.html`: the page family members see
- `setup.html`: the organizer page (enter names and partners, draw, share links, check progress)
- `config.js`: settings (Google Sheet web-app URL, year, optional note)
- `google-apps-script.js`: paste into the Google Sheet's Apps Script

## Next year
1. Make a new Google Sheet with the same script and put its URL in `config.js`. You can also just delete the rows in the old sheet.
2. Change `year` in `config.js`.
3. Open `setup.html`, draw again, and send the new links.
