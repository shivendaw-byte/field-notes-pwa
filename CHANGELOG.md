# Changelog

## 9.19 — 2026-12-27
- Settings -> Merge notes: "Merge from link" (or choose a backup file) takes only the notes from a Field Notes backup and adds them to the same people here, matched by contact id. Nobody is added or removed, and tiers, numbers, history and settings are not touched.
- A preview says how many contacts will change, with each note now and after, before anything is saved. Undo afterwards.
- Where both notes differ, the one on this device is kept and the missing part is added after it.
- GitHub file links and single-file Gist links work as pasted. Backup files fetched by link are never cached by the app.

## 9.18 — 2026-12-23
- Memory review: go through people one at a time (Close, Dawg and Middle, then Networking, then Penn acquaintances). Each person shows name, tier, school, company and current note, with four optional boxes: how we met, what I remember, what they care about, one follow-up idea.
- Answers are added to that person's notes, below what was there. The old note is never changed. Back takes the last save out again.
- Shows "23 of 171". Skipped people stay skipped until you tap "Review skipped people". Half-typed answers survive the phone closing the app.
- Opens from the card on Tiering or from Settings.
- CSV import: a note with several lines is read as one contact (each line used to become its own row).

## 9.17 — 2026-12-16
- What kind of time: after you log someone, one optional row of Goal / Fun / Real talk (any mix) and 1h / 3h / Day. It opens under the person you just logged on the Log tab, on their card for the day, and on any Past day through "+ Kind". Skip it and logging works exactly as before.
- The open card shows "About 14 hours together · mostly fun", and says so once you pass a mark from Hall's 2018 study (~50h casual friend, ~90h friend, 200h+ close). Hidden in discreet mode.
- Three days of one kind suggest the matching mark: "Pal?" with a dashed outline. You still tap it yourself.
- Reach: "Only goal time so far" lists rated Middle and Close people with 10+ hours of nearly all goal time and no fun or real talk in 60 days.
- Kinds go through backup, CSV (timeSpent column), merging duplicates and sync.
- Tests: fixed a flaky card test whose fake people sometimes had logged days.

## 9.16 — 2026-12-16
- Select bar: + Ally, + Pal, + Companion mark many people at once. They only add (someone already an ally stays one), and Undo puts everyone back exactly.
- The Select bar is now three labelled lines (Move to, Mark as, Or) and stays under half a phone screen.

## 9.15 — 2026-12-16
- Sort queue: Ally, Pal and Companion sit in the same row as Save as Penn and Family, above the tier buttons. They are set per person (they reset for the next one), so tap them before the tier, which saves and moves on. Every tier button is still on screen without scrolling on a 667px-tall phone.

## 9.14 — 2026-12-16 — allies, pals, companions; a shorter card
- From Adam Grant's Vibe (2026): mark anyone as an Ally (goals together), a Pal (fun together) and/or a Companion (you confide in each other). Any mix, independent of tier. Shown as a badge on the row, hidden in discreet mode.
- Tiering has a Vibe view: Allies, Pals, Companions across every tier, everyone who is all three, and the people Middle and closer you have not marked yet.
- Trends has a grid of the three by tier; each column heading opens that list.
- The open contact is now two halves. On top, everything that is one tap: Call, WhatsApp, Email, Talked today, tier, Ally/Pal/Companion with Penn and Family in one row, potential, plus a one-line preview of the notes and any promise. Folded under "Edit details": name, numbers, email, school, company, city, notes, promise, history, delete. At phone width the folded card is about 470px instead of about 1,100px. "Edit details" stays open while you edit that person.
- The card after adding someone has the same one row of marks.
- CSV export and import carry a "bonds" column; merging two people keeps every bond from both.

## 9.13 — 2026-12-04 — Die-hard and Dawg, several numbers, merge
- Two new sections above Close: Die-hard (0°) and Dawg (0.5°). The friendship circles are now 0, 0.5, 1, 2, 3, plus Networking. Both get reminders, with shorter windows than Close.
- Tier badges are coloured again (the colours never applied before).
- A person can keep several numbers: the main one plus others labelled by country (+91 -> India, +44 -> UK) or by type. Each number has Call and WhatsApp buttons, Make main, and remove with undo. "+ Add another number" on any open contact.
- Merging never drops a number: the other copy's numbers are kept as extra numbers.
- Select -> "Merge into one" merges any two or more people you pick, with undo.
- "Sam Lee India" or "Sam Lee WhatsApp" is recognised as Sam Lee (import, Duplicates screen); after merging, the plain name is kept. A trailing number is not treated as a label.
- Contacts-file import keeps every number on a card instead of only the first.
- Sync keeps both devices' extra numbers on a conflict. CSV has an otherPhones column.
- Chips and filters are at least 40px tall.

## 9.12 — 2026-11-19 — faster sorting
- Sort queue: "Save as Penn" is a setting that stays on from person to person (and after closing the app) until you turn it off. Each person you save gets School: Penn.
- Sort queue: the tier buttons ("Save as") sit right under the name, next to Save as Penn and Family. One tap saves and shows the next person. Company, school, phone and the rest are folded under "Edit details".
- While people are waiting to be sorted, the sort card is first on the Add tab and the keyboard does not open.
- New ways into the sort queue: "Sort these one by one" on the Just imported list, Select -> "Sort one by one", and "Add the Penn people and sort them one by one" on the import screen. Each has Undo.
- Back in the sort queue also undoes the Penn it saved.
- Open contact: From Penn and Family moved up, right under the tier buttons.

## 9.11 — 2026-11-19
- Clearer Penn line under the From Penn button ("Saved in School as Penn.").

## 9.10 — 2026-11-19 — Penn in School, Family
- Penn is saved in the School field, the way the first 648 were. Turning Penn on writes "Penn" into an empty School; a School that names somewhere else is kept and the person is marked Penn on top. Turning it off clears a plain "Penn".
- On the first open of 9.10, anyone whose name, company or email says Penn, or who was marked Penn, gets "Penn" in an empty School. Nothing else changes, and the copy from before the update is kept.
- Phone names count: "Sam Lee Penn", "Sam Lee Wharton", "Sam Lee - Penn '28". A first name of Penn does not.
- New people from a contacts file who look like Penn are saved with School: Penn.
- The sort queue for imported contacts has From Penn and Family buttons, so both can be set before picking a tier.
- Family: a mark you set yourself, with its own badge, its own list next to the tiers, a Family button when adding someone (it switches Penn off for that person), and Select -> + Family. Never guessed from names.
- Select -> + Penn marks many people at once. Both bulk marks have Undo.
- CSV export and import carry the Family mark.

## 9.9 — 2026-11-19 — Penn and duplicates
- Penn badge on every contact, worked out from the company, school or a upenn.edu email you already have. "University of Pennsylvania" in the company shows as one short Penn badge. Penn State and similar names do not count.
- "From Penn" toggle on the Add card. It starts on, remembers when you turn it off, and switches on by itself when you type Penn, UPenn or Wharton.
- "From Penn" on every contact: one tap overrides, a second tap goes back to automatic.
- "Penn only" button above every list, remembered between opens.
- Contacts file import (vCard from iPhone or iCloud): handles folded lines, several phones and emails, and photos; repeated cards in the file are combined; people already here are matched and get only their empty fields filled in; a new "Add the Penn people" button imports only those.
- Duplicates screen (Settings, Clean up): people saved more than once, merged one group at a time or all at once, keeping the closest tier, every note and every logged conversation. Undo.
- Same-person rule tightened: a shared phone number needs the same first name, and different middle names or numbers keep entries apart.
- Import undo now also puts back fields it filled in.

## 9.8 — 2026-11-16 — polish
- New users see a "Start with one person" card instead of an empty list.
- Phone, email and passphrase boxes are full height (they were 22px tall and unstyled).
- Call and Email links are proper buttons.
- Every input has an accessible name; chips and filters report their pressed state.
- The backup reminder moved below the capture box and now saves a full backup.
- Fixed: "Back to settings" on Trends did nothing.
- README rewritten for the current app.

## 9.7 — 2026-11-16 — sync hardening
- `/api/sync`: 3 MB size cap and rate limits per address, per sync id and on new sync ids.
- Turning sync on needs the passphrase twice, shows that it cannot be recovered, and asks for a confirm.
- When two devices edit the same person, the other device's notes are appended instead of dropped.
- Fixed: a contact added while a sync was running could be lost.
- "synced 3 min ago" under the title when sync is on; clear messages for rate-limit and size errors.

## 9.6 — 2026-11-16 — reconnect and recall
- Reminders (the card on open and the Reach count) are for Close and Middle only.
- Every reminder says why now, with a line from your notes.
- "Something I said I would do" per person, listed on Reach until Done.
- Break and new-semester prompts from the Penn calendar.
- `#tags` in notes, a Tag view, and bulk tagging with undo.
- Trends: your circle, talked to this month, rising, gone quiet, groups.
- Discreet mode: tap the title to hide tier names and ratings.

## 9.5 — 2026-11-16 — fast capture
- One-line capture: `Sam Lee at Geography Club` + Enter.
- The name box is focused when Add opens and after each save.
- Follow-up card to set tier and potential in one tap each.
- Notice when the name is already in the app.
- Home-screen shortcuts and `?tab=` / `?add=` links.
- Log tab lists the people you talk to most.
- Lists are about 7 times faster to redraw: rows draw their form only when open, and long lists draw 150 rows at a time.

## 9.4 — 2026-11-16 — safety net
- Full backup and restore (JSON). CSV import now keeps potential ratings.
- A copy of your data is kept before each update, with a button to go back to it.
- New versions load on the first open and show "Updated to vX".
- Version shown at the bottom of the Add tab.
- First automated test suite.

## 9.3 — 2026-11-15
- One-tap import as Acquaintance, undo for imports and bulk moves, "Just imported" filter, multi-select Move to.
