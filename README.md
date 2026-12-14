# Parivar Vriksh — Family Tree

Static site. No backend, no build step. Family fills the form on the page → it is saved
to a Google Sheet through Apps Script and appears in the tree.

## Setup (do this before sharing the link)

### 1. Check the seed members
Open `js/app.js`, top section `SEED_MEMBERS`. These are the fixed chain
everyone else attaches to. Edit each `name` and optional `img` (photo URL),
and adjust `SEED_RELS` if your chain isn't a straight line.

### 2. Create the Google Sheet + Apps Script
1. Create a Google Sheet (the first tab is used; change `SHEET_NAME` in
   `apps-script/Code.gs` if needed). Headers are created automatically:
   `Timestamp | Name | RelationshipType | RelatedTo | DOB | Marriage | ImageLink | Bio`.
2. In the Sheet: **Extensions → Apps Script**, paste all of `apps-script/Code.gs`.
3. **Deploy → New deployment → Web app** — Execute as: *Me*, Who has access: *Anyone*.
4. Copy the `/exec` URL it gives you.

Uploaded photos are saved to a Drive folder named *Parivar Vriksh Photos*.

### 3. Paste the URL into `js/app.js`
```js
var APPS_SCRIPT_URL = "https://script.google.com/macros/s/XXXX/exec";
```
The site reads the family list FROM this URL and the "add member" form on
the page POSTs new entries TO it. Leave it empty to see a preview with only
the seed members.

### 4. Deploy
Push this folder to GitHub and deploy it (GitHub Pages or Vercel).
Share the resulting URL on WhatsApp — family members add themselves using
the form on the page.

## How matching works
Every submission's **Related To** name is matched, exact and case-insensitive,
against names already in the tree (seed members + earlier submissions). No match → the entry shows up in the **Pending** section on
the page instead of vanishing, so you can fix a typo in the Sheet and hit
Refresh.

## Notes
- Data lives in your Google Sheet — nothing is stored on the page itself.
- Refresh button re-fetches from Apps Script; the page also fetches once on load.
- Works fully responsive down to mobile (this is how most family will open
  it, from the WhatsApp link).
