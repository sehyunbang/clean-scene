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
- Never return internal IDs, stack traces, configuration values, or raw sheet rows to the browser.
- If reservation search is enabled, return only the minimum public fields needed by the page, for example `date`, `time`, `dept`, and optionally `name`.
- Do not return phone numbers to GitHub Pages. A visitor can inspect every field returned by the Apps Script API.

## Search Data Contract

The current public client accepts the original booked-slot map:

```json
{
  "8.27": {
    "09:00 ~ 09:30": true
  }
}
```

For department suggestions and reservation search, the Apps Script Web App can return this expanded shape:

```json
{
  "booked": {
    "8.27": {
      "09:00 ~ 09:30": true
    }
  },
  "departments": ["청렴감찰부"],
  "reservations": [
    {
      "date": "8.27",
      "time": "09:00 ~ 09:30",
      "dept": "청렴감찰부",
      "name": "홍길동"
    }
  ]
}
```

Because this page is public, including `name` makes reserver names public. If that is not acceptable, omit `name` and search only by department, or put search behind an authenticated server endpoint.

## If the Web App URL Leaks

Assume it is already visible to every visitor. If abuse is suspected:

1. Deploy a new Apps Script Web App version.
2. Update `WEB_APP_URL` in `app.js`.
3. Disable or restrict the old deployment.
4. Review the sheet for suspicious rows.

GitHub Pages cannot hide a token from users. Any secret required to protect the sheet must live behind the Apps Script boundary.
