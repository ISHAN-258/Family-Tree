# Parivar Vriksh — family tree for Indian families

A family tree the whole family fills in together. Share one link on WhatsApp;
anyone can add themselves from **any relative**, even if the people in between
aren't in the tree yet. Relations are named the Indian way: Chacha or Tau, Bua,
Mama, Mausi, Bhabhi, Jija, Saala, Devar or Jeth, Samdhi, Chachera Bhai…

## What it does

- **A real tree**: generations top to bottom, married couples side by side,
  branches from parents to children. Drag to move around, scroll or pinch to
  zoom. "Poora" shows the whole tree.
- **Join from anywhere**: pick any person and a relation from 50+ Indian
  relations ("Main Rekha ji ka Beta hoon", "Main Ishan ka Mamera Bhai hoon").
  The app works out the path. If there are several possible people on the way
  ("which Chacha?") it asks. If someone in between is missing, it adds a
  **placeholder** (dotted card, e.g. "Ishan ke Mata ke Pita"). Anyone can fill
  in the name later, or say "yeh pehle se tree mein hain" to merge it with an
  existing card.
- **Hindi relation names** between any two people, with the path drawn on the
  tree ("Rishta samjhiye"). Birth years decide Tau vs Chacha and Jeth vs Devar.
- **Admins log in; family doesn't have to.** Creating a tree needs an account
  (email + password). The creator is the admin and their name is shown on the
  tree ("Admin: …"). Anyone with the link can add themselves and fill in
  details without logging in; deleting and merging real people is admin-only.
  The owner can add more admins by email.
- **No duplicates**: if someone picks "Pita" and a father (or an empty card for
  him) is already there, the app asks "kya aap inmein se hain?" and fills the
  empty card instead of making a second father. Adding Mummy after Papa makes
  them husband and wife and her the mother of his children automatically.
- **Older generation**: Dada ke Bhai (Bade/Chhote Dada), Bua Dadi, Nana ke
  Bhai, Papa ke cousin; each shows the right word from every person's view
  (Chacha for Papa, Dada for you).
- Photos (shrunk in the browser), Shri / Smt / Kumari / Master / Late, birth
  and death dates (or just years), age, job, studies, ghar ka naam, paitrik
  gaon, wedding date, a line about themselves. Nothing is compulsory except
  the name.
- **"Aaj" banner** for today's birthdays, wedding anniversaries and
  punyatithi, plus a list of the next 60 days.
- **Linking two separate parts** of the tree, merging duplicate entries.
- Admin tools: rename, merge, delete, JSON backup, and import from the old
  Google Sheet version.
- Phone-first layout, keyboard support, works in Hinglish.

## How the logic works (for the curious)

- Data is a graph: people + `parent` and `spouse` links (`src/model/graph.js`).
  Siblings, cousins, in-laws are all derived, never stored.
- Each relation in `src/model/relations.js` is a path of steps:
  Mama = Mother → Sibling(male); Chachera Bhai = Father → Sibling(male) → Son.
  `resolveJoin` walks that path from the chosen person, reusing people who are
  already there and creating placeholders for anyone missing.
- `relationBetween` finds the shortest path between two people, folds
  "parent → their other child" into "sibling", and maps the pattern to a Hindi
  word, falling back to a chain like "Mama ki Beti ke Pati".
- `src/model/layout.js` groups couples into units, hangs each unit under the
  blood parents (husband's side as the main branch, wife's parents as their own
  branch with a dashed link) and lays it out like a tidy tree with no overlaps.
- Every change goes through `src/model/ops.js` on the server too: no parent
  cycles, at most two parents, size limits, admin-only deletes.

## Deploy (free) on Vercel + MongoDB Atlas

1. Vercel → **Add New → Project** → import this repo (it's detected as Vite).
2. **Settings → Environment Variables**:
   - `MONGODB_URI` — a MongoDB Atlas connection string (the free cluster used
     for other projects works; data goes into a database named `parivar`).
   - `AUTH_SECRET` — any long random text (signs admin logins).
   - optional `MONGODB_DB` to use another database name.
3. Deploy. Open the site, create an account, create the tree, then **Share**.

**Keeping the free database awake:** Atlas pauses free clusters that go
unused for a long time. `vercel.json` has a daily cron that calls
`/api/health?ping=1`, which pings the database, so it always sees activity.
Use Menu → Backup now and then to download a JSON copy too.

Without `MONGODB_URI` the app still runs in **demo mode**: the tree is saved
only in that browser.

### Bringing over the old tree

Open the new tree → Menu → **Purani Google Sheet se laaiye** → Import. It reads
the old Apps Script link, adds the four seed members and everyone from the
sheet, and lists anyone it couldn't place.

## Develop

```bash
npm install
npm run dev     # http://localhost:5173 (demo mode: no database needed)
npm test        # model, layout and server tests
```

The previous version (static page + Google Sheet) is on the `classic-version` branch.
