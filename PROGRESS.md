# Progress

One entry per release. Newest last.

## v9.4 — safety net and instant updates (2026-11-16)
- Shipped: full JSON backup and restore; rollback copy kept before each update; the app now reloads itself once when a new version takes over and shows "Updated to vX"; version shown at the bottom of the Add tab; CSV import now keeps potential ratings (it dropped them before); removed a dead duplicate of the cleanup screen; first test suite.
- Tests: 16 of 16 pass (`tests/run.html`), including backup round trip and the v9.3 -> v9.4 update on 1,000 fake people, and no sideways scroll at 375px.
- Baseline speed (955 fake people, desktop browser): app boot 83 ms; redrawing the Acquaintance list 190 ms per tap.
- Deploy: see below.
- On your phone: this is the last update that may need two opens. From here on a new version loads on the first open.
- Deploy v9.4: commit `1735ad8`. Both production sites served `APP_VERSION 9.4` and cache `field-notes-v23` within about a minute of the push. `tests/` and the `.md` files return 404 there, as intended.

## v9.5 — fast capture and speed (2026-11-16)
- Shipped: one-line capture ("Sam Lee at Geography Club" + Enter); name box focused when Add opens and after every save; follow-up card with one-tap tier and potential; duplicate-name notice with "Add anyway"; the other fields folded under "More details"; home-screen shortcuts "Add someone" and "Log a conversation" (Android long-press) and `?tab=add`, `?tab=log`, `?add=...` links; Log tab lists the people you talk to most so logging needs no typing; rows draw their edit form only when open; long lists draw 150 rows at a time; reminder card no longer covers the Add tab.
- Capture cost: open Add (1 tap), type, Enter. Before: tap the name box, type, scroll past 9 chips and 4 fields, tap Save.
- Tests: 27 of 27 pass.
- Speed (955 fake people, desktop browser): redrawing the Acquaintance list 190 ms -> 28 ms; HTML per redraw about 2 MB -> 84 KB; boot 83 ms -> 36 ms; one capture 7 ms.
- Decisions: see DECISIONS.md 5 and 6.
- Deploy v9.5: commit `792cda3`. Both production sites confirmed on `APP_VERSION 9.5` (the second site took about two minutes to switch over).

## v9.6 — reconnect reasons and recall (2026-11-16)
- Shipped: the reminder card and the Reach count are now Close and Middle only (rated Acquaintance and Networking people sit in a folded "further out" list on the Reach tab and never trigger anything); every card and Reach row says why now ("Last talked 40 days ago · you usually talk every 10 days") plus a line of your notes; an optional "Something I said I would do" on each person, listed on Reach until you tap Done; break prompts from the Penn calendar (Thanksgiving, winter, spring, summer: rated Close/Middle people outside Philadelphia; new semester: rated people added last term with nothing logged), shown only when there is someone to list; `#tags` in notes with a Tag view and Select -> "+ Tag" for tagging many at once; Trends gained Your circle, Talked to this month, Rising, Gone quiet and Groups; discreet mode (tap the Field Notes title) hides tier names and ratings.
- Tests: 39 of 39 pass.
- Speed: unchanged from v9.5 (Acquaintance list redraw about 30 ms, boot about 40 ms).
- Decisions: see DECISIONS.md 7 to 10.
- On your phone: Thanksgiving break prompt appears from Nov 21 if any rated Close/Middle person has a city other than Philadelphia.
- Deploy v9.6: commit `ef34a67`. Both production sites confirmed on `APP_VERSION 9.6`, cache `field-notes-v25`.

## v9.7 — sync hardening (2026-11-16)
- Shipped: `/api/sync` now has a 3 MB size cap and three rate limits (90 requests per address per 5 minutes, 40 writes per sync id per 5 minutes, 6 new sync ids per address per day; addresses stored only as a short hash); turning sync on needs the passphrase typed twice, shows a plain warning that it cannot be recovered, and asks for a final confirm; when both devices edited the same person, the newer copy wins and the other side's notes are appended instead of dropped; a contact added while a sync is in flight is no longer lost (bug B1); "synced 3 min ago" shows under the app title when sync is on, and "sync problem, see Settings" when it is failing; rate-limit and size errors are explained in plain words.
- Tests: 49 of 49 pass. Sync tests run the real `api/sync.js` handler and the real encryption in the browser against an in-memory stand-in for Upstash. That checks the logic. It is not a real round trip.
- BLOCKED, needs you: real Upstash test. Both production sites answer `/api/sync` with 501 because neither Vercel project has an Upstash store. See DECISIONS.md 11 for the two-minute setup, then run `bash tools/sync_smoke.sh <site>`.
- Deploy v9.7: commit `af38a50`. Both production sites confirmed on `APP_VERSION 9.7`, cache `field-notes-v26`. `/api/sync` answers 501 with its JSON hint on both, so the new handler loads without errors.

## v9.8 — polish and update path (2026-11-16)
- Shipped: first-run "Start with one person" card; phone, email and passphrase boxes full height; Call and Email as proper buttons; accessible names on every input and pressed state on chips; backup reminder moved below the capture box and now saves a full backup; fixed the dead "Back to settings" button on Trends; README rewritten; CHANGELOG added.
- Tests: 51 of 51 pass, including new first-run and accessibility checks (every field named, every control at least 40px tall).
- Update path, tested for real with a service worker on a local server and 955 fake people:
  - v9.3 installed -> v9.8 files swapped in -> one reopen: the app reloaded itself, showed "Updated to v9.17", data identical, rollback copy of all 955 kept, old cache removed.
  - v9.7 installed -> v9.8 swapped in -> app resumed without a page load (as an installed app does): same result.
- Never-homework review: nothing new is required anywhere. Capture needs a name only. Promises, tags, tier and potential are optional. Break prompts and the "further out" list appear only when they have someone to show and never raise the reminder card. The only recurring ask left is the 30-day backup reminder, kept on purpose because the data lives on one device (it no longer sits above the capture box).
- Deploy v9.8: commit `a159b91`. Both production sites confirmed on `APP_VERSION 9.8`, cache `field-notes-v27`; every deployed file matches the repo byte for byte.

## v9.9 — Penn and duplicates (2026-11-19)
- Shipped: Penn badge worked out from company, school or upenn.edu email; "From Penn" toggle on the Add card (starts on, remembered, switches on when you type Penn) and on every contact; "Penn only" filter, remembered; robust vCard import with in-file combining, matching of people already here that fills blanks only, and an "Add the Penn people" button; Duplicates screen with merge, merge all and undo; import undo now restores filled fields.
- Tests: 67 of 67 pass. New tests cover Penn detection (12 Penn names, 15 lookalikes), the toggle and its memory, vCard quirks, the same-person rule (siblings on a family number, middle initials, numbered entries), Penn-only import with undo, merging at 1,000 people with 40 planted duplicates, and that no tier is ever lowered.
- Dry run on the real files, on this computer only (counts only; private copies deleted afterwards): 955 people loaded earlier, 653 already show as Penn; 36 people saved twice (37 extra records); the contacts file has 1,926 named cards, 88 repeats combined into 1,838 people; 832 already in the app; 200 new from Penn; 806 new and not Penn. After "Add the Penn people": 1,155 people, 853 from Penn, no new duplicates. Parsing the 30 MB file took 0.36 s on the laptop.
- A first version of the same-person rule would have merged four separate numbered entries and could have merged siblings on a family number. Both are fixed and covered by tests.
- Deploy v9.9: commit `c50ea6e`. Both production sites confirmed on `APP_VERSION 9.9`, cache `field-notes-v28`; live app.js matches the repo byte for byte.

## v9.10 — Penn in School, Family (2026-11-19)
- Shipped: Penn saved as School: Penn (toggle, capture, import, sort queue, Select -> + Penn); one-time move of Penn from name, email, company or mark into an empty School; Penn read from phone names ("Sam Lee Penn"); Penn and Family buttons in the sort queue; Family mark with badge, list, capture button and Select -> + Family; Family in CSV.
- Tests: 74 of 74 pass.
- Synthesized list: built by running the app's own code on the list loaded in August and the phone contacts file, on this computer only; the result went straight to `Desktop/field-notes-synthesized-2026-11-19.csv` and the temporary copies were deleted. 955 app people with 37 duplicate records folded in leaves 918; 832 of the phone's 1,838 people were already among them; 215 new Penn people from the phone (200 by Penn email, the rest by name); 791 new people who show no sign of Penn were left out. 1,133 rows: Close 5, Middle 74, Acquaintance 693, Networking 146, To sort 215. 843 marked Penn. One row is flagged in the check column.
- Deploy v9.10: commit `326a1e3`, both production sites confirmed, live app.js matches the repo. v9.11 follows with a one-line wording fix.
- Placements for people already in the app come from the August list. Tiers you changed on your phone since then are not in this file, and importing it never changes a tier in the app.

## v9.12 — faster sorting (2026-11-19)
- Shipped: sticky "Save as Penn" in the sort queue (default on, remembered); tier buttons, Penn and Family at the top of the sort card with details folded; sort card first on the Add tab while anyone is waiting, no keyboard; "Sort these one by one" (Just imported), Select -> "Sort one by one", and "Add the Penn people and sort them one by one" (import), all with undo; Back restores the School it set; Penn and Family moved under the tier buttons in the open row.
- Tests: 80 of 80 pass.

## v9.13 — Die-hard and Dawg, several numbers, merge (2026-12-04)
- Shipped: Die-hard (0) and Dawg (0.5) sections above Close, with reminders; tier badge colours fixed; several numbers per person with country labels, Call and WhatsApp per number, add / make main / remove with undo; merge keeps every number; Select -> Merge into one; "Sam Lee India" / "Sam Lee WhatsApp" matched to Sam Lee; contacts-file import keeps all numbers; sync keeps both devices' numbers; CSV otherPhones column.
- Tests: 89 of 89 pass.
- Calendar: read the main calendar (July 2025 to today, 4,544 events) and the Meals calendar, counted people named in titles or on small invites by separate days. 77 people on 2+ days, 20 on 3+. Saved to `Desktop/field-notes-calendar-people-2026-12-03.csv`, not in the repo.

## v9.14 — allies, pals, companions; a shorter card (2026-12-16)
- Shipped: Ally / Pal / Companion marks (any mix, `c.bonds`), Vibe browse view, Trends grid, the open contact split into one-tap top and folded "Edit details", marks row on the after-add card, CSV `bonds` column, merge keeps all bonds.
- Tests: 94 of 94 pass. New tests cover any-mix marking, order, persistence, discreet mode, CSV and backup round trips, merge union, search, the Vibe view counts and lists, the Trends grid and its links, what sits on top vs inside Edit details, Edit details staying open across a redraw, Talked today on the card, and the card's height at 375px.
- Card height at 375px (one fake person with notes and a promise): about 1,100px before, 470 to 490px now.
- Definitions checked against Kirkus's review and Grant's TED conversation before building.

## v9.15 — Ally / Pal / Companion in the sort queue (2026-12-16)
- Shipped: the three marks in the sort card's top row, per person; hint shortened to one line.
- Tests: 95 of 95 pass. The sort-queue layout checks now test the real goal (the last tier button ends above 667px, a small iPhone, with no scrolling) instead of a fixed 260px offset; it ends at about 555px.

## v9.16 — Ally / Pal / Companion in the Select bar (2026-12-16)
- Shipped: bulk + Ally / + Pal / + Companion with undo; Select bar regrouped into Move to / Mark as / Or.
- Tests: 97 of 97 pass, including a check that the bar stays under half of a 667px screen.

## v9.17 — what kind of time (2026-12-16)
- Shipped: Goal / Fun / Real talk and 1h / 3h / Day on logged days (Log tab, the card, Past); hours line with Hall marks; "Pal?" style suggestions after 3 days of a kind; "Only goal time so far" on Reach.
- Data: `c.spent = { date: { k: [...], m } }` beside `c.interactions`. Merge and import union it; sync lets the newer copy decide a day both devices describe; migrate drops malformed entries.
- Tests: 102 of 102 pass (5 new). Checked at 375px: the strip is one row on the card and in the Log list, even with all three kinds picked. The open card is 410px, 531px on a day you logged them (measured, fake contact with phone and email).

## v9.18 — memory review (2026-12-23)
- Shipped: see CHANGELOG. Data: `c.review = { s: "done" | "skip", at }`; half-typed answers sit under a separate storage key ending in `.review`.
- Tests: 108 of 108 pass (6 new).

## v9.19 — merge notes only (2026-12-27)
- Shipped: Settings -> Merge notes, from a link or a backup file. Matched by contact id, notes only, preview with counts first, Undo after. The service worker skips no-store requests so a linked backup is never cached.
- Tests: 113 of 113 pass (5 new). Not tried on an iPhone before release.

## Where things stand
- Live version: **9.19** on https://field-notes-two-blond.vercel.app and https://field-notes-pwa-gules.vercel.app.
- On your phone: open the app once. It reloads itself and shows "Updated to v9.19". Check the bottom of the Add tab.
- Open: real Upstash sync test (DECISIONS.md 11). Suggested: delete the Vercel project you do not use (DECISIONS.md 1).
