# Christmas PJ Swap 🦐🌈

A Secret Santa for Christmas pajamas, with a rainbow shrimp theme.

1. The organizer enters everyone's names and partners, then draws names.
2. Everyone gets the same link. Each person taps their name, adds their sizes, and makes a **secret shrimp** (pick 1 of 9 rainbow shrimp and give it a name). That's their password.
3. They see their match right away, along with that person's sizes. If those sizes aren't in yet, it tells them to check back.

## How the secret stays secret
- The Google Apps Script does the draw. It keeps the matches scrambled in the script's hidden storage, not in the sheet. The organizer never sees them on the organizer page or in the sheet. The only way to find them would be to dig into the script on purpose.
- People only see their own match, after signing in with their secret shrimp. Sizes are shown only to that person's Secret Santa.
- If someone forgets their shrimp, the organizer taps **Reset**. That person makes a new shrimp and keeps the same match.

## Files
- `index.html`: the page family members see
- `setup.html`: the organizer page (names and partners, draw, share link, who's joined)
- `config.js`: settings (Google Apps Script URL, year, optional note)
- `google-apps-script.js`: paste into the Google Sheet's Apps Script (set `ADMIN_CODE` first)

## Next year
On the organizer page, undo the draw and edit the list. Then change `year` in `config.js` and draw again.
