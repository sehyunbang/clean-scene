# Security Notes

This site is served by GitHub Pages, so every file in this repository is public.

## Public Client Boundary

`app.js` contains the Google Apps Script Web App URL because the browser must call it directly. Treat this URL as public routing information, not as a secret.

Do not put these values in `index.html`, `style.css`, `app.js`, or any other GitHub Pages file:

- Google Sheet IDs
- Google API keys
- Apps Script OAuth tokens
- Service account keys
- Passwords or shared admin codes

## Apps Script Boundary

The Apps Script Web App must enforce the real protection rules. At minimum:

- Store the spreadsheet ID only inside Apps Script properties or server-side script code.
- Accept only the known event dates and generated time slots.
- Reject empty or oversized department, name, and phone values.
- Use a lock around booking writes so two users cannot reserve the same slot at the same time.
- Check the target slot again inside the locked section before writing.
- Return only coarse status values such as `success`, `already_booked`, or `error`.
- Never return sheet rows, internal IDs, stack traces, or configuration values to the browser.

## If the Web App URL Leaks

Assume it is already visible to every visitor. If abuse is suspected:

1. Deploy a new Apps Script Web App version.
2. Update `WEB_APP_URL` in `app.js`.
3. Disable or restrict the old deployment.
4. Review the sheet for suspicious rows.

GitHub Pages cannot hide a token from users. Any secret required to protect the sheet must live behind the Apps Script boundary.
