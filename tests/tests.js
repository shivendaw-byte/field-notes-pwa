/* Field Notes test suite. Open tests/run.html on a local server.
   Every test boots the real app with fake people (see fake.js). */
(function () {
  "use strict";
  var T = FNT, test = T.test, assert = T.assert, eq = T.eq, boot = T.boot, ev = T.ev, wait = T.wait;

  function tiersById(contacts) {
    var m = {};
    contacts.forEach(function (c) { m[c.id] = c.tier; });
    return m;
  }
  function csvFile(win, textContent, name) {
    var dt = new win.DataTransfer();
    dt.items.add(new win.File([textContent], name || "t.csv", { type: "text/plain" }));
    return dt.files;
  }
  async function importFile(textContent, name) {
    T.click('[data-act="opensettings"]');
    var fi = T.$("#fileIn");
    fi.files = csvFile(T.app(), textContent, name);
    fi.dispatchEvent(new (T.app().Event)("change"));
    await wait(120);
  }

  /* ================= safety net ================= */

  test("test mode uses its own storage key", async function () {
    await boot(null);
    eq(ev("KEY"), "field-notes-TEST");
    assert(ev("TEST") === true);
  });

  test("first run: a new user is pointed at Add, and one tap gets them typing", async function () {
    await boot(null);
    assert(/Start with one person/.test(T.text()));
    T.click('[data-act="gotoadd"]');
    eq(T.app().document.activeElement.id, "qLine");
    T.type("#qLine", "First Person"); T.key("#qLine", "Enter");
    T.click('.tab[data-tab="tiering"]');
    assert(!/Start with one person/.test(T.text()), "welcome card should go once someone exists");
    T.click('[data-act="filter"][data-val="Acquaintance"]');
    eq(T.$$(".row").length, 1);
  });

  test("accessibility: every field has a name; controls are at least 40px tall", async function () {
    var s = FNFake.makeState(40, 7);
    s.contacts[0].tier = "Close"; s.contacts[0].phone = "215-555-0100"; s.contacts[0].email = "a@example.com";
    await boot(s, { ver: "x" });
    var bad = [];
    function scan(label) {
      T.$$("#view input, #view textarea").forEach(function (e) {
        if (e.type !== "file" && !e.getAttribute("aria-label")) bad.push(label + ": unnamed " + (e.id || e.dataset.act));
      });
      T.$$("#view button, #view a, #view input, #view textarea, #view summary").forEach(function (e) {
        var r = e.getBoundingClientRect();
        if (r.height && r.height < 39.5 && e.type !== "file") bad.push(label + ": " + Math.round(r.height) + "px " + (e.className || e.tagName) + " " + (e.dataset.act || e.id || ""));
      });
    }
    scan("tiering"); T.click(".row-head"); scan("open row");
    ["log", "reconnect", "add"].forEach(function (t) { T.click('.tab[data-tab="' + t + '"]'); scan(t); });
    T.$("#qMore").open = true; scan("add details");
    T.click('[data-act="opensettings"]'); scan("settings");
    T.click('[data-act="opentrends"]'); scan("trends");
    eq(bad.filter(function (x, i, a) { return a.indexOf(x) === i; }), []);
  });

  test("first run: empty state renders with no errors", async function () {
    await boot(null);
    eq(ev("state.contacts.length"), 0);
    assert(/0 contacts/.test(T.text()), "count line missing");
    ["tiering", "log", "reconnect", "add"].forEach(function (t) { T.click('.tab[data-tab="' + t + '"]'); });
    T.click('[data-act="opensettings"]');
  });

  test("1,000 people: every tab renders with no errors", async function () {
    await boot(FNFake.makeState(1000, 7), { ver: ev("APP_VERSION") });
    eq(ev("state.contacts.length"), 1000);
    ["tiering", "log", "reconnect", "add"].forEach(function (t) { T.click('.tab[data-tab="' + t + '"]'); });
    T.click('[data-act="opensettings"]');
    T.click('.tab[data-tab="tiering"]');
    FNFake.TIERS.forEach(function (t) { T.click('[data-act="filter"][data-val="' + t + '"]'); });
  });

  test("full backup: export then restore changes nothing (1,000 people)", async function () {
    var s = FNFake.makeState(1000, 11);
    await boot(s, { ver: "x" });
    var before = ev("JSON.stringify(state)");
    var backup = ev("backupString()");
    ev("applyRestored(parseBackup(" + JSON.stringify(backup) + "))");
    eq(ev("JSON.stringify(state)"), before, "state changed after restore");
    eq(JSON.stringify(T.stored()), before, "stored copy changed after restore");
  });

  test("full backup: restore through the file picker, with a rollback copy", async function () {
    await boot(FNFake.makeState(40, 3), { ver: "x" });
    var backup = ev("backupString()");
    var before = ev("JSON.stringify(state.contacts)");
    ev("state.contacts.splice(0, 30); commit()");
    eq(ev("state.contacts.length"), 10);
    await importFile(backup, "field-notes-backup.json");
    eq(ev("JSON.stringify(state.contacts)"), before, "restore did not bring everyone back");
    var prev = JSON.parse(localStorage.getItem(T.KEY + ".prev"));
    eq(JSON.parse(prev.raw).contacts.length, 10, "rollback copy should hold the pre-restore data");
  });

  test("restore rejects a file that is not a backup", async function () {
    await boot(FNFake.makeState(5, 3), { ver: "x" });
    await importFile('{"hello": "world"}', "x.json");
    eq(ev("state.contacts.length"), 5);
    assert(/not a Field Notes backup/.test(T.text()));
  });

  test("CSV: export then import keeps every tier and all history", async function () {
    var s = FNFake.makeState(300, 5);
    await boot(s, { ver: "x" });
    var csv = ev("csvString()");
    var rows = ev("JSON.stringify(parseCSV(" + JSON.stringify(csv) + ").map(function (c) { return [c.name, c.tier, c.potential, c.interactions.join(';')]; }))");
    var want = JSON.stringify(s.contacts.map(function (c) { return [c.name, c.tier, c.potential, c.interactions.join(";")]; }));
    eq(rows, want);
  });

  test("CSV: re-importing your own export adds nobody and changes no tier", async function () {
    var s = FNFake.makeState(200, 9);
    await boot(s, { ver: "x" });
    var before = tiersById(ev("state.contacts"));
    await importFile(ev("csvString()"));
    assert(/200 already here/.test(T.text()), "preview should report 200 duplicates: " + T.text().slice(0, 300));
    assert(!T.$('[data-act="pvquick"]'), "nothing new, so no add button");
    T.click('[data-act="pvcancel"]');
    eq(tiersById(ev("state.contacts")), before);
  });

  test("375px: no screen scrolls sideways (1,000 people)", async function () {
    await boot(FNFake.makeState(1000, 7), { ver: ev("APP_VERSION") });
    var doc = T.app().document.documentElement, wide = [];
    function check(label) { if (doc.scrollWidth > doc.clientWidth + 1) wide.push(label + " " + doc.scrollWidth); }
    eq(doc.clientWidth <= 375, true, "frame should be phone width");
    ["tiering", "log", "reconnect", "add"].forEach(function (t) { T.click('.tab[data-tab="' + t + '"]'); check(t); });
    T.click('[data-act="opensettings"]'); check("settings");
    T.click('[data-act="opentrends"]'); check("trends");
    T.click('.tab[data-tab="tiering"]');
    T.click('[data-act="filter"][data-val="Middle"]');
    T.click(".row-head"); check("open row");
    T.click('[data-act="selmode"]'); T.click('[data-act="selpick"]'); check("select mode");
    eq(wide, []);
  });

  /* ================= updates and migration ================= */

  test("update from v9.3: 1,000 people intact, rollback copy kept, toast shown", async function () {
    var s = FNFake.makeState(1000, 21);
    var raw = JSON.stringify(s);
    await boot(raw);                               // no version marker = pre-9.4 install
    eq(ev("state.contacts.length"), 1000);
    eq(tiersById(ev("state.contacts")), tiersById(s.contacts), "a tier changed during update");
    eq(ev("state.contacts.map(function (c) { return c.id + c.potential + c.tierSince + c.interactions.join(); }).join('|')"),
       s.contacts.map(function (c) { return c.id + c.potential + c.tierSince + c.interactions.join(); }).join("|"));
    var prev = JSON.parse(localStorage.getItem(T.KEY + ".prev"));
    eq(prev.raw, raw, "rollback copy is not the untouched original");
    assert(new RegExp("Updated to v" + ev("APP_VERSION").replace(".", "\\.")).test(T.$("#toast").innerText), "no update toast");
    eq(localStorage.getItem(T.KEY + ".ver"), ev("APP_VERSION"));
  });

  test("same version reopening: no toast, rollback copy untouched", async function () {
    var s = FNFake.makeState(20, 2);
    await boot(s);
    var prev = localStorage.getItem(T.KEY + ".prev");
    await boot(null, { keep: true });
    eq(localStorage.getItem(T.KEY + ".prev"), prev);
    assert(!T.$("#toast").classList.contains("show"), "toast shown on a normal reopen");
  });

  test("rollback: 'Go back to that copy' restores the pre-update data, and can be undone", async function () {
    var s = FNFake.makeState(50, 4);
    await boot(JSON.stringify(s));
    var original = ev("JSON.stringify(state.contacts.map(function (c) { return c.id + c.tier; }))");
    ev("state.contacts.forEach(function (c) { c.tier = 'Networking'; }); state.contacts.pop(); commit()");
    T.click('[data-act="opensettings"]');
    T.click('[data-act="rollback"]');
    eq(ev("JSON.stringify(state.contacts.map(function (c) { return c.id + c.tier; }))"), original);
    T.click('[data-act="opensettings"]');
    T.click('[data-act="rollback"]');
    eq(ev("state.contacts.length"), 49, "second press should undo the rollback");
  });

  test("migration: very old shape (roles, prevContact, touches) keeps what was typed", async function () {
    var old = { contacts: [
      { name: "Old Shape One", tier: "Close", roles: ["Mentor"], roleOther: "Coach", purpose: "Advice",
        notes: "hello", prevContact: "2026-01-02", lastContact: "2026-03-04", touches: 2, added: "2025-12-01" },
      { name: "Old Shape Two", tier: "Middle" }
    ] };
    await boot(old);
    var c = ev("state.contacts[0]");
    eq(c.tier, "Close");
    eq(c.interactions, ["2026-01-02", "2026-03-04"]);
    assert(/hello/.test(c.notes) && /Mentor/.test(c.notes) && /Coach/.test(c.notes) && /Advice/.test(c.notes), "notes lost carried text: " + c.notes);
    assert(c.id && ev("state.contacts[1].id"), "ids not assigned");
  });

  test("version is shown at the bottom of the Add tab", async function () {
    await boot(FNFake.makeState(3, 1), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    assert(T.text().indexOf("Field Notes v" + ev("APP_VERSION")) !== -1);
  });

  /* ================= capture (v9.5) ================= */

  test("parseCapture: splits a name from where you met", async function () {
    await boot(null);
    var cases = [
      ["Sam Lee at Geography Club", "Sam Lee", "Met at Geography Club"],
      ["met Sam Lee at the GBM, loves maps", "Sam Lee", "Met at the GBM, loves maps"],
      ["Sam Lee", "Sam Lee", ""],
      ["sam lee", "Sam Lee", ""],
      ["Kat in MATH 1400", "Kat", "Met in MATH 1400"],
      ["Jo from my hall", "Jo", "Met from my hall"],
      ["Priya @ Class Board", "Priya", "Met at Class Board"],
      ["Dana, roommate's friend", "Dana", "roommate's friend"],
      ["Lee - NSO group", "Lee", "NSO group"],
      ["Avery Stone #geoclub", "Avery Stone", "#geoclub"],
      ["Mary-Kate O'Neil at Hillel", "Mary-Kate O'Neil", "Met at Hillel"],
      ["  ", "", ""],
      ["Sam at", "Sam at", ""]
    ];
    cases.forEach(function (c) {
      var p = ev("parseCapture(" + JSON.stringify(c[0]) + ")");
      eq([p.name, p.context], [c[1], c[2]], "parse of '" + c[0] + "'");
    });
  });

  test("capture: one line and Enter is a complete entry; box stays ready for the next person", async function () {
    await boot(FNFake.makeState(50, 8), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    eq(T.app().document.activeElement.id, "qLine", "name box should be focused when Add opens");
    T.type("#qLine", "Sam Lee at Geography Club");
    T.key("#qLine", "Enter");
    var c = ev("state.contacts[0]");
    eq([c.name, c.notes, c.tier, c.pending, c.added, c.tierSince], ["Sam Lee", "Met at Geography Club", "Acquaintance", false, ev("today()"), ev("today()")]);
    eq(ev("state.contacts.length"), 51);
    eq(T.$("#qLine").value, "");
    eq(T.app().document.activeElement.id, "qLine", "focus should return to the box");
    // second person straight away, name only
    T.type("#qLine", "jo park");
    T.key("#qLine", "Enter");
    eq(ev("state.contacts[0].name"), "Jo Park");
    eq(ev("state.contacts.length"), 52);
  });

  test("capture: the follow-up card sets tier and potential in one tap each, and can remove", async function () {
    await boot(FNFake.makeState(5, 8), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    T.type("#qLine", "Robin Vale, hall");
    T.click('[data-act="quickadd"]');
    assert(T.$(".justadded"), "no follow-up card");
    T.click('.justadded [data-act="settier"][data-val="Middle"]');
    T.click('.justadded [data-act="setpot"][data-val="Strong"]');
    var c = ev("state.contacts[0]");
    eq([c.tier, c.potential, c.notes], ["Middle", "Strong", "hall"]);
    T.click('.justadded [data-act="delete"]');
    eq(ev("state.contacts.length"), 5);
    T.click('[data-act="undodelete"]');
    eq(ev("state.contacts.length"), 6);
  });

  test("capture: a name already in the app is flagged once, then 'Add anyway' works", async function () {
    var s = FNFake.makeState(3, 8); s.contacts[0].name = "Sam Lee"; s.contacts[0].tier = "Close";
    await boot(s, { ver: "x" });
    T.click('.tab[data-tab="add"]');
    T.type("#qLine", "sam lee at the gym");
    T.key("#qLine", "Enter");
    eq(ev("state.contacts.length"), 3, "duplicate was added without asking");
    assert(/already here \(Close\)/.test(T.$("#toast").innerText), "no duplicate notice");
    T.click('#toast [data-act="addanyway"]');
    eq(ev("state.contacts.length"), 4);
    eq(ev("state.contacts[0].notes"), "Met at the gym");
  });

  test("capture: optional details are used when filled in", async function () {
    await boot(FNFake.makeState(2, 8), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    T.$("#qMore").open = true;
    T.click('#qTier [data-val="Close"]');
    T.click('#qPot [data-val="Rare"]');
    T.$("#qCo").value = "Acme"; T.$("#qSc").value = "Penn"; T.$("#qLoc").value = "Boston"; T.$("#qNotes").value = "plays squash";
    T.type("#qLine", "Dev Marsh at orientation");
    T.click('[data-act="quickadd"]');
    var c = ev("state.contacts[0]");
    eq([c.name, c.tier, c.potential, c.company, c.school, c.location, c.notes],
       ["Dev Marsh", "Close", "Rare", "Acme", "Penn", "Boston", "Met at orientation. plays squash"]);
  });

  test("capture: the reminder card never covers the Add tab", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 5)[0], { tier: "Close", potential: "Rare", interactions: [], lastContact: "", tierSince: "2026-01-01" }));
    await boot(s, { ver: "x" });
    assert(!T.$("#nudge").hidden, "expected a reminder card on open");
    T.click('.tab[data-tab="add"]');
    assert(T.$("#nudge").hidden, "reminder card is covering the Add tab");
    T.click('.tab[data-tab="tiering"]');
    assert(!T.$("#nudge").hidden, "reminder card should come back");
  });

  test("capture: an empty line adds nobody", async function () {
    await boot(FNFake.makeState(2, 8), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    T.click('[data-act="quickadd"]');
    eq(ev("state.contacts.length"), 2);
  });

  test("links: ?tab=add opens Add focused; ?add= fills the line; the address is cleaned", async function () {
    await boot(FNFake.makeState(5, 8), { ver: "x", query: "&tab=add" });
    eq(ev("tab"), "add");
    eq(T.app().document.activeElement.id, "qLine");
    assert(!/tab=/.test(T.app().location.search), "tab left in the address");
    assert(/fntest=1/.test(T.app().location.search), "test flag was dropped");
    await boot(FNFake.makeState(5, 8), { ver: "x", query: "&add=Sam%20Lee%20at%20GBM" });
    eq(T.$("#qLine").value, "Sam Lee at GBM");
    eq(ev("state.contacts.length"), 5, "a link must never save by itself");
    await boot(FNFake.makeState(5, 8), { ver: "x", query: "&tab=log" });
    eq(ev("tab"), "log");
    var m = await (await fetch("../manifest.json?t=" + Date.now(), { cache: "no-store" })).json();
    eq(m.shortcuts.map(function (x) { return x.url; }), ["./?tab=add", "./?tab=log"]);
  });

  /* ================= speed (v9.5) ================= */

  test("rows: only the open row carries its form; editing still saves", async function () {
    await boot(FNFake.makeState(200, 7), { ver: "x" });
    T.click('[data-act="filter"][data-val="Acquaintance"]');
    eq(T.$$(".row-body").length, 0, "collapsed rows should have no form");
    var first = T.$(".row-head");
    var id = first.dataset.id;
    T.click(first);
    eq(T.$$(".row-body").length, 1);
    T.type('.row-body [data-act="setname"]', "Renamed Person");
    T.type('.row-body [data-act="setnotes"]', "new note #hall");
    T.click('.row-body [data-act="setpot"][data-val="Strong"]');
    var c = ev("byId('" + id + "')");
    eq([c.name, c.notes, c.potential], ["Renamed Person", "new note #hall", "Strong"]);
    eq(T.stored().contacts.filter(function (x) { return x.id === id; })[0].name, "Renamed Person");
  });

  test("long lists draw 150 rows, then more on request; search still covers everyone", async function () {
    var s = FNFake.makeState(1000, 7);
    s.contacts[990].name = "Zed Lastperson"; s.contacts[990].tier = "Acquaintance"; s.contacts[990].potential = "";
    await boot(s, { ver: "x" });
    T.click('[data-act="filter"][data-val="Acquaintance"]');
    eq(T.$$(".row").length, 150);
    T.click('[data-act="showmore"]');
    eq(T.$$(".row").length, 300);
    T.type("#tierSearch", "Lastperson");
    await wait(200);
    eq(T.$$(".row").length, 1, "search should find someone beyond the drawn rows");
  });

  test("log: people you talk to most are one tap, no typing", async function () {
    var s = FNFake.makeState(300, 7);
    await boot(s, { ver: "x" });
    T.click('.tab[data-tab="log"]');
    var rows = T.$$('.logrow [data-act="marktouch"]');
    assert(rows.length > 0 && rows.length <= 8, "expected 1-8 suggestions, got " + rows.length);
    var id = rows[0].dataset.id;
    T.click(rows[0]);
    eq(ev("byId('" + id + "').lastContact"), ev("today()"));
    assert(T.$$('.logrow.donetoday').length === 1, "should now appear under Logged today");
  });

  /* ================= reconnect (v9.6) ================= */

  function person(over) {
    return Object.assign(FNFake.makeContacts(1, Math.floor(Math.random() * 1e6))[0],
      { potential: "Rare", interactions: [], lastContact: "", tierSince: "2025-01-01", notes: "", location: "", added: "" }, over);
  }

  test("reminders are for Close and Middle only: Acquaintance and Networking never reach the card or the count", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(person({ id: "acq", name: "Acq Rare", tier: "Acquaintance" }));
    s.contacts.push(person({ id: "net", name: "Net Rare", tier: "Networking" }));
    await boot(s, { ver: "x" });
    eq(ev("nudgeCandidate()"), null, "an Acquaintance or Networking contact produced a reminder");
    assert(T.$("#nudge").hidden, "card shown");
    assert(T.$("#coldPill").hidden, "Reach count shown");
    T.click('.tab[data-tab="reconnect"]');
    assert(/All current|further out/.test(T.text()), "Reach tab should say nobody is due");
    eq(T.$$("details.more .logrow").length, 2, "they should only be in the folded 'further out' list");
    eq(T.$("details.more").open, false);
    // now a Middle person: exactly one card, for them
    ev("state.contacts.push(blankContact({ id: 'mid', name: 'Mid Strong', tier: 'Middle', potential: 'Strong', tierSince: '2025-01-01' })); nudgeFor = (nudgeCandidate() || {}).id; commit()");
    eq(ev("nudgeCandidate().id"), "mid");
    eq(T.$("#coldPill").textContent, "1");
  });

  test("one card at a time; Later snoozes and does not queue the next person", async function () {
    var s = FNFake.makeState(0, 1);
    for (var i = 0; i < 5; i++) s.contacts.push(person({ id: "c" + i, name: "Close " + i, tier: "Close" }));
    await boot(s, { ver: "x" });
    eq(T.$$("#nudge strong").length, 1);
    T.click('[data-act="nudgesnooze"]');
    assert(T.$("#nudge").hidden, "another card appeared mid-session");
    eq(ev("state.contacts.filter(function (c) { return c.snoozedUntil; }).length"), 1);
  });

  test("why now: each reason is a plain fact", async function () {
    await boot(null);
    var iso = FNFake.iso;
    var a = ev("whyNow(" + JSON.stringify(person({ tier: "Close", interactions: [iso(40)], lastContact: iso(40) })) + ")");
    eq(a, "Last talked 40 days ago");
    var b = ev("whyNow(" + JSON.stringify(person({ tier: "Close", interactions: [iso(70), iso(60), iso(50), iso(40)], lastContact: iso(40) })) + ")");
    eq(b, "Last talked 40 days ago \u00b7 you usually talk every 10 days");
    var c = ev("whyNow(" + JSON.stringify(person({ tier: "Middle", tierSince: "2026-09-03" })) + ")");
    assert(/^In Middle since Sep 3, nothing logged yet$/.test(c), c);
  });

  test("the card and Reach rows show the reason and context", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(person({ id: "p1", name: "Pat Reason", tier: "Close", interactions: [FNFake.iso(50)], lastContact: FNFake.iso(50), notes: "Met at Geography Club" }));
    await boot(s, { ver: "x" });
    assert(/Last talked 50 days ago/.test(T.$("#nudge").innerText), T.$("#nudge").innerText);
    assert(/Met at Geography Club/.test(T.$("#nudge").innerText));
    T.click('.tab[data-tab="reconnect"]');
    assert(/Last talked 50 days ago/.test(T.$(".logrow.reach").innerText));
    T.click('.logrow.reach [data-act="marktouch"]');
    eq(T.$$(".logrow.reach").length, 0, "logging should clear them");
  });

  test("promises: a follow-up shows on Reach until Done, with undo, for any tier", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(person({ id: "p1", name: "Promise Person", tier: "Acquaintance", potential: "" }));
    await boot(s, { ver: "x" });
    T.click('[data-act="filter"][data-val="Acquaintance"]');
    T.click(".row-head");
    T.type('[data-act="setfollow"]', "send the article");
    eq(ev("byId('p1').followUp"), "send the article");
    assert(T.$("#nudge").hidden, "a promise must not create a reminder card");
    T.click('.tab[data-tab="reconnect"]');
    assert(/you said you would/i.test(T.text()) && /send the article/.test(T.text()), "promise not listed");
    T.click('[data-act="followdone"]');
    eq(ev("byId('p1').followUp"), "");
    T.click('[data-act="undofollow"]');
    eq(ev("byId('p1').followUp"), "send the article");
  });

  test("Penn calendar: windows for 2026-27 match the published dates", async function () {
    await boot(null);
    function at(d) { var s = ev("seasonNow('" + d + "')"); return s ? s.key + ":" + s.startsIn : null; }
    eq(at("2026-11-16"), null, "ten days out is too early");
    eq(at("2026-11-21"), "thanksgiving:4");
    eq(at("2026-11-26"), "thanksgiving:0");
    eq(at("2026-11-30"), null);
    eq(at("2026-12-25"), "winter:0");
    eq(at("2027-01-10"), "winter:0");
    eq(at("2027-01-19"), "winter:0");
    eq(at("2027-01-20"), "term-spring:0");
    eq(at("2027-03-06"), "spring:0");
    eq(at("2027-03-14"), "spring:0");
    eq(at("2027-03-16"), null);
    eq(at("2027-07-04"), "summer:0");
    eq(at("2027-08-26"), "term-fall:0");
    eq(at("2027-10-10"), null);
  });

  test("break prompt: lists rated Close/Middle people outside Philadelphia, at most 5, and hides when empty", async function () {
    var s = FNFake.makeState(0, 1);
    for (var i = 0; i < 7; i++) s.contacts.push(person({ id: "h" + i, name: "Home " + i, tier: "Middle", location: "Chicago", tierSince: FNFake.iso(1) }));
    s.contacts.push(person({ id: "ph", name: "Philly Person", tier: "Close", location: "Philadelphia", tierSince: FNFake.iso(1) }));
    s.contacts.push(person({ id: "aq", name: "Acq Away", tier: "Acquaintance", location: "Boston" }));
    s.contacts.push(person({ id: "rc", name: "Recent Away", tier: "Close", location: "Austin", interactions: [FNFake.iso(2)], lastContact: FNFake.iso(2) }));
    await boot(s, { ver: "x" });
    var names = ev("seasonPeople({ kind: 'break' }).map(function (c) { return c.name; })");
    eq(names.length, 5);
    assert(names.every(function (n) { return /^Home/.test(n); }), names.join());
    eq(ev("(function () { state.contacts.forEach(function (c) { c.location = ''; }); return seasonPeople({ kind: 'break' }).length; })()"), 0);
  });

  /* ================= recall (v9.6) ================= */

  test("tags: #words in notes group people; Tag view lists them; bulk tag has undo", async function () {
    var s = FNFake.makeState(0, 1);
    for (var i = 0; i < 6; i++) s.contacts.push(person({ id: "t" + i, name: "Tag " + i, tier: "Acquaintance", potential: "", notes: i < 2 ? "likes maps #GeoClub" : "" }));
    await boot(s, { ver: "x" });
    eq(ev("tagValues()"), [{ key: "#geoclub", n: 2 }]);
    T.click('[data-act="browseby"][data-val="tag"]');
    T.click('[data-act="group"][data-val="#geoclub"]');
    eq(T.$$(".row").length, 2);
    // bulk tag three more
    T.click('[data-act="browseby"][data-val="tier"]');
    T.click('[data-act="filter"][data-val="Acquaintance"]');
    T.click('[data-act="selmode"]');
    ["t3", "t4", "t5"].forEach(function (id) { T.click('[data-act="selpick"][data-id="' + id + '"]'); });
    T.app().prompt = function () { return "  Hall Floor 3 "; };
    T.click('[data-act="seltag"]');
    eq(ev("tagValues()"), [{ key: "#hallfloor3", n: 3 }, { key: "#geoclub", n: 2 }]);
    eq(ev("byId('t3').notes"), "#hallfloor3");
    T.click('[data-act="undotag"]');
    eq(ev("tagValues()"), [{ key: "#geoclub", n: 2 }]);
    eq(ev("byId('t3').notes"), "");
  });

  test("capture with a #tag lands in that group", async function () {
    await boot(FNFake.makeState(0, 1), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    T.type("#qLine", "Sam Lee at the GBM #geoclub");
    T.key("#qLine", "Enter");
    eq(ev("tagsOf(state.contacts[0])"), ["#geoclub"]);
    eq(ev("state.contacts[0].name"), "Sam Lee");
  });

  test("trends: circle, this month, rising and gone quiet render from history", async function () {
    var iso = FNFake.iso, s = FNFake.makeState(0, 1);
    s.contacts.push(person({ id: "r", name: "Rising One", tier: "Middle", interactions: [iso(20), iso(10), iso(1)], lastContact: iso(1) }));
    s.contacts.push(person({ id: "f", name: "Quiet One", tier: "Close", interactions: [iso(100), iso(80), iso(60)], lastContact: iso(60) }));
    s.contacts.push(person({ id: "n", name: "Never One", tier: "Acquaintance", potential: "" }));
    await boot(s, { ver: "x" });
    var m = ev("momentum()");
    eq([m.rising.map(function (x) { return x.c.id; }), m.fading.map(function (x) { return x.c.id; })], [["r"], ["f"]]);
    T.click('[data-act="opensettings"]');
    T.click('[data-act="opentrends"]');
    var t = T.text();
    assert(/your circle/i.test(t) && /rising/i.test(t) && /gone quiet/i.test(t) && /Rising One/.test(t) && /Quiet One/.test(t), t.slice(-400));
  });

  test("discreet: tapping the title hides tier names and ratings, and tapping again restores them", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(person({ id: "d", name: "Discreet One", tier: "Close", tierSince: FNFake.iso(1) }));
    await boot(s, { ver: "x" });
    assert(/Close/.test(T.$(".filters").innerText));
    T.click(".brand");
    assert(!/Close|Middle|Acquaintance|Networking/.test(T.$(".filters").innerText), "tier names still visible: " + T.$(".filters").innerText);
    eq(T.app().getComputedStyle(T.$(".row .pot")).display, "none");
    eq(ev("state.settings.discreet"), true);
    T.click(".brand");
    assert(/Close/.test(T.$(".filters").innerText));
  });

  test("CSV carries the follow-up promise", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(person({ id: "p", name: "Csv Promise", followUp: "lend the book, soon" }));
    await boot(s, { ver: "x" });
    eq(ev("parseCSV(csvString())[0].followUp"), "lend the book, soon");
  });

  /* ================= sync (v9.7) ================= */

  /* Runs the real api/sync.js handler in the page against an in-memory stand-in
     for Upstash. This checks the handler's logic; it is not a real round trip. */
  async function makeServer(env) {
    var code = await (await fetch("../api/sync.js?t=" + Date.now(), { cache: "no-store" })).text();
    var store = new Map(), ttl = {};
    function fakeFetch(url, opts) {
      var cmd = JSON.parse(opts.body), op = String(cmd[0]).toUpperCase(), result = null;
      if (op === "GET") result = store.has(cmd[1]) ? store.get(cmd[1]) : null;
      else if (op === "SET") { store.set(cmd[1], cmd[2]); result = "OK"; }
      else if (op === "DEL") result = store.delete(cmd[1]) ? 1 : 0;
      else if (op === "INCR") { var n = (Number(store.get(cmd[1])) || 0) + 1; store.set(cmd[1], String(n)); result = n; }
      else if (op === "EXPIRE") { ttl[cmd[1]] = Number(cmd[2]); result = 1; }
      return Promise.resolve({ ok: true, json: function () { return Promise.resolve({ result: result }); } });
    }
    var module = { exports: null };
    new Function("module", "process", "fetch", code)(module, { env: env === undefined ? { KV_REST_API_URL: "https://fake.example", KV_REST_API_TOKEN: "t" } : env }, fakeFetch);
    function call(method, o) {
      o = o || {};
      return new Promise(function (resolve) {
        var out = { status: 200, headers: {} };
        var res = {
          setHeader: function (k, v) { out.headers[k] = v; },
          status: function (s) { out.status = s; return res; },
          json: function (b) { out.body = b; resolve(out); return res; }
        };
        module.exports({ method: method, query: o.query || {}, body: o.body, headers: { "x-forwarded-for": o.ip || "203.0.113.5" } }, res);
      });
    }
    return { call: call, store: store, ttl: ttl };
  }
  var ID_A = "11111111-1111-4111-8111-111111111111";
  function uuid(n) { return ("00000000" + n.toString(16)).slice(-8) + "-0000-4000-8000-000000000000"; }

  test("api: not configured returns 501; bad ids and empty blobs are refused", async function () {
    var off = await makeServer({});
    eq((await off.call("GET", { query: { id: ID_A } })).status, 501);
    var s = await makeServer();
    eq((await s.call("GET", { query: { id: "nope" } })).status, 400);
    eq((await s.call("PUT", { body: { id: ID_A, blob: "" } })).status, 400);
    eq((await s.call("GET", { query: { id: ID_A } })).status, 404);
    eq((await s.call("PATCH", {})).status, 405);
  });

  test("api: write, read back, and a stale write gets 409 with the current copy", async function () {
    var s = await makeServer();
    var w1 = await s.call("PUT", { body: JSON.stringify({ id: ID_A, blob: "cipher-1", baseRev: 0 }) });
    eq([w1.status, w1.body.rev], [200, 1]);
    var r = await s.call("GET", { query: { id: ID_A } });
    eq([r.status, r.body.blob, r.body.rev], [200, "cipher-1", 1]);
    var w2 = await s.call("PUT", { body: { id: ID_A, blob: "cipher-2", baseRev: 1 } });
    eq(w2.body.rev, 2);
    var stale = await s.call("PUT", { body: { id: ID_A, blob: "cipher-old", baseRev: 1 } });
    eq([stale.status, stale.body.blob], [409, "cipher-2"]);
    eq((await s.call("GET", { query: { id: ID_A } })).body.blob, "cipher-2", "a stale write must not overwrite");
  });

  test("api: size cap is 3 MB", async function () {
    var s = await makeServer();
    var big = new Array(3 * 1024 * 1024 + 2).join("x");
    eq((await s.call("PUT", { body: { id: ID_A, blob: big, baseRev: 0 } })).status, 413);
    eq(s.store.has("fn:" + ID_A), false);
    var ok = new Array(1024 * 1024).join("x");
    eq((await s.call("PUT", { body: { id: ID_A, blob: ok, baseRev: 0 } })).status, 200);
  });

  test("api: rate limits per address, per sync id, and on creating new ids", async function () {
    var s = await makeServer(), i, r;
    // per address: 90 requests per window
    for (i = 0; i < 90; i++) r = await s.call("GET", { query: { id: ID_A }, ip: "198.51.100.1" });
    eq(r.status, 404);
    r = await s.call("GET", { query: { id: ID_A }, ip: "198.51.100.1" });
    eq([r.status, r.headers["Retry-After"]], [429, "300"]);
    eq((await s.call("GET", { query: { id: ID_A }, ip: "198.51.100.2" })).status, 404, "another address is unaffected");
    // per id: 40 writes per window, spread over addresses so only the id limit applies
    var rev = 0;
    for (i = 0; i < 40; i++) { r = await s.call("PUT", { body: { id: ID_A, blob: "b" + i, baseRev: rev }, ip: "10.0.0." + i }); rev = r.body.rev; }
    eq(r.status, 200);
    eq((await s.call("PUT", { body: { id: ID_A, blob: "b", baseRev: rev }, ip: "10.0.1.1" })).status, 429);
    // new ids: 6 per address per day
    for (i = 0; i < 6; i++) r = await s.call("PUT", { body: { id: uuid(i + 1), blob: "n", baseRev: 0 }, ip: "192.0.2.9" });
    eq(r.status, 200);
    eq((await s.call("PUT", { body: { id: uuid(99), blob: "n", baseRev: 0 }, ip: "192.0.2.9" })).status, 429);
    eq(s.store.has("fn:" + uuid(99)), false);
    assert(![].concat(Array.from(s.store.keys())).some(function (k) { return /198\.51|192\.0\.2|10\.0\./.test(k); }), "raw addresses were stored");
    eq(s.ttl[Object.keys(s.ttl).filter(function (k) { return /rl:new/.test(k); })[0]], 86400);
  });

  test("merge: both devices edited the same person, so neither side's notes are dropped", async function () {
    await boot(null);
    var base = { id: "x", name: "Sam", tier: "Middle", notes: "base", interactions: ["2026-10-01"], tierLog: [], updatedAt: "2026-11-01T00:00:00Z" };
    var phone = Object.assign({}, base, { notes: "phone wrote this", interactions: ["2026-10-01", "2026-11-10"], updatedAt: "2026-11-10T10:00:00Z" });
    var laptop = Object.assign({}, base, { notes: "laptop wrote this", followUp: "send link", school: "Penn", updatedAt: "2026-11-09T10:00:00Z" });
    function m(l, r, last) {
      return ev("FNSync.merge(" + JSON.stringify({ contacts: [l], deleted: [], updatedAt: l.updatedAt }) + "," +
        JSON.stringify({ contacts: [r], deleted: [], updatedAt: r.updatedAt }) + "," + JSON.stringify(last) + ").contacts[0]");
    }
    var out = m(phone, laptop, "2026-11-05T00:00:00Z");
    eq(out.notes, "phone wrote this | other device: laptop wrote this");
    eq([out.followUp, out.school, out.interactions], ["send link", "Penn", ["2026-10-01", "2026-11-10"]]);
    // merging the result again adds nothing more
    eq(m(out, laptop, "2026-11-05T00:00:00Z").notes, out.notes);
    eq(m(laptop, out, "2026-11-05T00:00:00Z").notes, out.notes);
    // only one side changed since the last sync: plain newer-wins, no appended text
    eq(m(phone, base, "2026-11-05T00:00:00Z").notes, "phone wrote this");
    eq(m(base, phone, "2026-11-05T00:00:00Z").notes, "phone wrote this");
  });

  test("merge: a delete on one device is not undone by the other; a later edit beats an earlier delete", async function () {
    await boot(null);
    var c = { id: "x", name: "Sam", tier: "Close", notes: "", interactions: [], tierLog: [], updatedAt: "2026-11-01T00:00:00Z" };
    var now = new Date().toISOString();
    var gone = ev("FNSync.merge(" + JSON.stringify({ contacts: [], deleted: [{ id: "x", at: now }], updatedAt: now }) + "," +
      JSON.stringify({ contacts: [c], deleted: [], updatedAt: c.updatedAt }) + ", null).contacts.length");
    eq(gone, 0);
    var later = Object.assign({}, c, { updatedAt: new Date(Date.now() + 60000).toISOString() });
    var kept = ev("FNSync.merge(" + JSON.stringify({ contacts: [], deleted: [{ id: "x", at: now }], updatedAt: now }) + "," +
      JSON.stringify({ contacts: [later], deleted: [], updatedAt: later.updatedAt }) + ", null).contacts.length");
    eq(kept, 1);
  });

  function route(server, ip) {
    var win = T.app();
    win.fetch = function (url, opts) {
      opts = opts || {};
      var u = new URL(url, win.location.href), q = {};
      u.searchParams.forEach(function (v, k) { q[k] = v; });
      return server.call((opts.method || "GET").toUpperCase(), { query: q, body: opts.body, ip: ip }).then(function (r) {
        return { status: r.status, ok: r.status >= 200 && r.status < 300, json: function () { return Promise.resolve(r.body); } };
      });
    };
  }
  async function settle() {
    for (var i = 0; i < 200; i++) { if (!ev("syncBusy")) return; await wait(25); }
    throw new Error("sync never finished");
  }

  test("sync end to end: two devices, encrypted on the wire, edits and deletes travel both ways", async function () {
    var server = await makeServer();
    var s = FNFake.makeState(60, 31);
    // device A turns sync on
    await boot(s, { ver: "x" });
    route(server, "10.1.1.1");
    ev("FNSync.enable('correct horse battery')");
    var id = ev("FNSync.config().id");
    ev("doSync(false)"); await settle();
    var stored = JSON.parse(server.store.get("fn:" + id));
    var plain = atob(stored.blob);
    assert(stored.blob.length > 1000 && plain.indexOf(s.contacts[0].name) === -1 && plain.indexOf("215-555-01") === -1 &&
           plain.indexOf('"contacts"') === -1, "the server can read the data");
    assert(/synced just now/.test(T.$("#totalCount").textContent), "no last-synced status: " + T.$("#totalCount").textContent);
    var aStorage = localStorage.getItem(T.KEY), aCfg = localStorage.getItem("field-notes-sync");

    // device B joins with the code and passphrase
    await boot(null);
    route(server, "10.1.1.2");
    var remote = await ev("FNSync.adopt('" + id + "', 'correct horse battery')");
    ev("state = migrate(FNSync.merge(state, migrate(" + JSON.stringify(remote) + "), null)); save(); render()");
    eq(ev("state.contacts.length"), 60);
    eq(tiersById(ev("state.contacts")), tiersById(s.contacts));
    // B edits one person, deletes another, adds one
    var edited = s.contacts[3].id, deleted = s.contacts[4].id;
    ev("(function () { var c = byId('" + edited + "'); c.notes = 'edited on B'; c.tier = 'Close'; touch(c); deleteContact(byId('" + deleted + "')); " +
       "state.contacts.unshift(blankContact({ id: 'newB', name: 'Added On B', added: today() })); commit(); })()");
    ev("doSync(false)"); await settle();

    // back on device A
    localStorage.setItem(T.KEY, aStorage); localStorage.setItem("field-notes-sync", aCfg);
    await boot(null, { keep: true });
    route(server, "10.1.1.1");
    ev("doSync(false)"); await settle();
    eq(ev("state.contacts.length"), 60);
    eq([ev("byId('" + edited + "').notes"), ev("byId('" + edited + "').tier"), ev("byId('" + deleted + "')"), ev("byId('newB').name")],
       ["edited on B", "Close", null, "Added On B"]);

    // wrong passphrase on a third device reads nothing
    await boot(null);
    route(server, "10.1.1.3");
    var err = await ev("FNSync.adopt('" + id + "', 'wrong passphrase').then(function () { return 'read it'; }, function (e) { return e.message; })");
    eq(err, "WRONG_PASSPHRASE");
  });

  test("sync: something added while a sync is in flight is kept and uploaded", async function () {
    var server = await makeServer();
    await boot(FNFake.makeState(20, 32), { ver: "x" });
    route(server, "10.2.2.2");
    ev("FNSync.enable('correct horse battery')");
    ev("doSync(false)"); await settle();
    ev("doSync(true)");                         // in flight...
    assert(ev("syncBusy"), "expected a sync in progress");
    ev("state.contacts.unshift(blankContact({ id: 'mid', name: 'Added Mid Sync', added: today() })); commit()");
    await settle();
    eq(ev("!!byId('mid')"), true, "the contact added during sync was dropped");
    await wait(4300); await settle();           // the follow-up sync uploads it
    var id = ev("FNSync.config().id");
    var before = JSON.parse(server.store.get("fn:" + id)).rev;
    assert(before >= 3, "follow-up sync did not run (rev " + before + ")");
    eq(T.stored().contacts.some(function (c) { return c.id === "mid"; }), true);
  });

  test("sync setup: mismatched passphrases are refused and the warning is shown", async function () {
    await boot(FNFake.makeState(3, 1), { ver: "x" });
    T.click('[data-act="opensettings"]');
    assert(/cannot be recovered or reset/.test(T.$(".warnbox").innerText));
    T.$("#syncPass").value = "correct horse battery"; T.$("#syncPass2").value = "correct horse batery";
    T.click('[data-act="syncon"]');
    eq(ev("FNSync.enabled()"), false);
    assert(/do not match/.test(T.text()));
    // declining the confirm also leaves sync off
    T.app().confirm = function () { return false; };
    T.$("#syncPass").value = "correct horse battery"; T.$("#syncPass2").value = "correct horse battery";
    T.click('[data-act="syncon"]');
    eq(ev("FNSync.enabled()"), false);
  });

  test("sync: a rate-limit reply is explained and local data is untouched", async function () {
    var server = await makeServer();
    await boot(FNFake.makeState(10, 33), { ver: "x" });
    route(server, "10.3.3.3");
    ev("FNSync.enable('correct horse battery')");
    for (var i = 0; i < 90; i++) await server.call("GET", { query: { id: ID_A }, ip: "10.3.3.3" });
    ev("doSync(false)"); await settle();
    assert(/paused for a few minutes/.test(ev("syncMsg")), ev("syncMsg"));
    assert(/sync problem/.test(T.$("#totalCount").textContent));
    eq(ev("state.contacts.length"), 10);
  });

  /* ================= Penn (v9.9) ================= */

  test("Penn detection: Penn names count; Penn State and lookalikes do not", async function () {
    await boot(null);
    var yes = ["University of Pennsylvania", "UPenn", "U Penn", "Penn", "The Wharton School", "Wharton",
               "Penn Medicine", "Penn Engineering", "Perelman School of Medicine", "Univ. of Pennsylvania",
               "Undergraduate Geography Club at Penn", "Penn '29"];
    var no = ["Penn State", "Pennsylvania State University", "PennState Health", "Penn Mutual", "PennDOT",
              "Indiana University of Pennsylvania", "Penn Charter", "Penn Foster", "Drexel", "Acme", "",
              "Pennsylvania", "Wharton County Junior College", "Penn Station", "Pennsylvania Hospital"];
    var wrongYes = yes.filter(function (s) { return !ev("pennText(" + JSON.stringify(s) + ")"); });
    var wrongNo = no.filter(function (s) { return ev("pennText(" + JSON.stringify(s) + ")"); });
    eq([wrongYes, wrongNo], [[], []]);
  });

  test("Penn from the company is saved into an empty School once; other fields are untouched", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 40)[0], { id: "co", name: "Company Penn", tier: "Acquaintance", company: "University of Pennsylvania", school: "" }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 41)[0], { id: "sc", name: "School Penn", tier: "Acquaintance", company: "Acme", school: "Wharton" }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 42)[0], { id: "ps", name: "State Person", tier: "Acquaintance", company: "Penn State", school: "" }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 43)[0], { id: "no", name: "Plain Person", tier: "Acquaintance", company: "", school: "" }));
    var before = JSON.stringify(s.contacts);
    await boot(s, { ver: "x" });
    T.click('[data-act="filter"][data-val="Acquaintance"]');
    function row(id) { return T.$('.row-head[data-id="' + id + '"]').innerText; }
    assert(/Penn/.test(row("co")) && !/University of Pennsylvania/.test(row("co")), "company should show as one Penn badge: " + row("co"));
    assert(/Penn/.test(row("sc")) && /Acme/.test(row("sc")) && !/Wharton/.test(row("sc")), row("sc"));
    assert(!T.$('.row-head[data-id="ps"] .tag.pn'), "Penn State marked as Penn");
    assert(!T.$('.row-head[data-id="no"] .tag.pn'));
    var after = T.stored().contacts;
    function f(id) { return after.filter(function (c) { return c.id === id; })[0]; }
    eq([f("co").school, f("co").company], ["Penn", "University of Pennsylvania"], "Penn should be saved in School, company kept");
    eq(f("sc").school, "Wharton", "a School that already says something is never overwritten");
    eq([f("ps").school, f("no").school], ["", ""]);
    eq(JSON.stringify(after.map(function (c) { var x = Object.assign({}, c); delete x.school; delete x.updatedAt; return x; })),
       JSON.stringify(JSON.parse(before).map(function (c) { var x = Object.assign({}, c); delete x.school; delete x.updatedAt; return x; })),
       "something other than School changed");
    T.click('.row-head[data-id="co"]');
    eq(T.$('.row-body [data-act="setco"]').value, "University of Pennsylvania");
    eq(T.$('.row-body [data-act="setsc"]').value, "Penn");
    // runs once: a later company edit does not silently write School again
    ev("byId('no').company = 'UPenn'; save()");
    await boot(null, { keep: true });
    eq(ev("byId('no').school"), "");
  });

  test("Penn on a contact: on writes School: Penn, off clears it and holds against the company", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 50)[0], { id: "co", name: "Company Person", tier: "Close", company: "UPenn", school: "" }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 51)[0], { id: "hm", name: "Home Friend", tier: "Close", company: "", school: "" }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 52)[0], { id: "dx", name: "Drexel Friend", tier: "Close", company: "", school: "Drexel" }));
    await boot(s, { ver: "x" });
    eq(ev("byId('co').school"), "Penn");
    T.click('.row-head[data-id="co"]');
    T.click('.row-body [data-act="togglepenn"]');
    eq([ev("byId('co').school"), ev("byId('co').penn")], ["", false]);
    assert(!T.$('.row-head[data-id="co"] .tag.pn'), "badge should go");
    T.click('.row-body [data-act="togglepenn"]');
    eq([ev("byId('co').school"), ev("'penn' in byId('co')")], ["Penn", false]);
    assert(T.$('.row-head[data-id="co"] .tag.pn'));
    T.click('.row-head[data-id="hm"]');
    T.click('.row-body [data-act="togglepenn"]');
    eq([ev("byId('hm').school"), ev("'penn' in byId('hm')")], ["Penn", false]);
    // a School naming somewhere else is kept; Penn is marked on top
    T.click('.row-head[data-id="dx"]');
    T.click('.row-body [data-act="togglepenn"]');
    eq([ev("byId('dx').school"), ev("byId('dx').penn")], ["Drexel", true]);
    assert(T.$('.row-head[data-id="dx"] .tag.pn'));
  });

  test("capture: From Penn starts on; turning it off is remembered; typing Penn turns it on for one person", async function () {
    await boot(FNFake.makeState(0, 1), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    assert(T.$("#qPenn").classList.contains("on"), "should start on");
    T.type("#qLine", "Avery Stone at NSO"); T.key("#qLine", "Enter");
    eq([ev("state.contacts[0].school"), ev("state.contacts[0].penn")], ["Penn", undefined]);
    assert(T.$('.justadded .pennchip.on'), "follow-up card should show Penn on");
    // turn it off
    T.click("#qPenn");
    assert(!T.$("#qPenn").classList.contains("on"));
    eq(ev("state.settings.capturePenn"), false);
    T.type("#qLine", "Home Friend from high school"); T.key("#qLine", "Enter");
    eq(ev("'penn' in state.contacts[0] && state.contacts[0].penn !== undefined"), false);
    eq(ev("isPenn(state.contacts[0])"), false);
    // remembered after reopening
    await boot(null, { keep: true });
    T.click('.tab[data-tab="add"]');
    assert(!T.$("#qPenn").classList.contains("on"), "the off choice was not remembered");
    // typing Penn switches it on for this person only
    T.type("#qLine", "Kai Reed at Penn Geography Club");
    assert(T.$("#qPenn").classList.contains("on"), "typing Penn should switch it on");
    T.key("#qLine", "Enter");
    eq(ev("state.contacts[0].school"), "Penn");
    assert(!T.$("#qPenn").classList.contains("on"), "should fall back to the remembered default (off)");
    eq(ev("state.settings.capturePenn"), false);
  });

  test("capture: a Penn school typed in More details needs no override", async function () {
    await boot(FNFake.makeState(0, 1), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    T.$("#qMore").open = true;
    T.$("#qSc").value = "Wharton";
    T.type("#qLine", "Jules Wood"); T.key("#qLine", "Enter");
    eq([ev("state.contacts[0].penn"), ev("isPenn(state.contacts[0])")], [undefined, true]);
  });

  test("Penn only: filters any tier, keeps its button when the result is empty, and search finds Penn", async function () {
    var s = FNFake.makeState(0, 1);
    for (var i = 0; i < 6; i++) s.contacts.push(Object.assign(FNFake.makeContacts(1, 60 + i)[0], {
      id: "m" + i, name: "Middle " + i, tier: "Middle", company: i < 2 ? "University of Pennsylvania" : "", school: "", notes: "" }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 70)[0], { id: "x", name: "Explicit One", tier: "Close", company: "", school: "", notes: "", penn: true }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 71)[0], { id: "y", name: "Not Here", tier: "Networking", company: "Globex", school: "", notes: "" }));
    await boot(s, { ver: "x" });
    T.click('[data-act="filter"][data-val="Middle"]');
    assert(/Penn only\s*2/.test(T.$('[data-act="pennonly"]').innerText), T.$('[data-act="pennonly"]').innerText);
    T.click('[data-act="pennonly"]');
    eq(T.$$(".row").length, 2);
    T.click('[data-act="filter"][data-val="Networking"]');
    eq(T.$$(".row").length, 0);
    assert(T.$('[data-act="pennonly"]'), "Penn only button vanished on an empty result");
    assert(/Nobody in Networking is marked as Penn/.test(T.text()));
    T.click('[data-act="pennonly"]');
    eq(T.$$(".row").length, 1);
    // select + move respects the filter
    T.click('[data-act="filter"][data-val="Middle"]');
    T.click('[data-act="pennonly"]');
    T.click('[data-act="selmode"]');
    eq(T.$$('[data-act="selpick"]').length, 2);
    T.click('[data-act="selmode"]');
    T.click('[data-act="pennonly"]');
    // search
    T.click('[data-act="filter"][data-val="Close"]');
    T.type("#tierSearch", "penn");
    await wait(200);
    eq(T.$$(".row").length, 1, "search for penn should find the explicit one");
  });

  test("Penn survives CSV and full backup round trips", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 80)[0], { id: "a", name: "Yes Override", company: "", school: "", penn: true }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 81)[0], { id: "b", name: "No Override", company: "UPenn", school: "", penn: false }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 82)[0], { id: "c", name: "Auto Person", company: "Wharton", school: "" }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 83)[0], { id: "d", name: "Drexel Override", company: "", school: "Drexel", penn: true, family: true }));
    await boot(s, { ver: "x" });
    var rows = ev("parseCSV(csvString()).map(function (c) { return [c.name, c.school, c.penn === undefined ? 'auto' : c.penn, isPenn(c), !!c.family]; })");
    eq(rows, [["Yes Override", "Penn", "auto", true, false], ["No Override", "", false, false, false],
              ["Auto Person", "Penn", "auto", true, false], ["Drexel Override", "Drexel", true, true, true]]);
    var before = ev("JSON.stringify(state)");
    ev("applyRestored(parseBackup(backupString()))");
    eq(ev("JSON.stringify(state)"), before);
  });

  test("Trends says how many are from Penn and how many are family", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 90)[0], { company: "UPenn", school: "" }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 91)[0], { company: "", school: "", family: true }));
    await boot(s, { ver: "x" });
    T.click('[data-act="opensettings"]');
    T.click('[data-act="opentrends"]');
    assert(/1 of 2 are from Penn, 1 are family/.test(T.text()), T.text().slice(-300));
  });

  test("Penn from the name: 'Sam Lee Penn', 'Sam Lee Wharton' count; Penn as a first name or Penn State does not", async function () {
    await boot(null);
    var yes = ["Sam Lee Penn", "Sam Lee Wharton", "Sam Lee - Penn ’28", "Sam (Penn) Lee", "Sam Lee UPenn", "Sam Penn Geo Club"];
    var no = ["Penn Badgley", "Sam Lee", "Sam Lee Penn State", "Pennington Lee", "Sam Pennsylvania", "Sam Lee Drexel"];
    eq([yes.filter(function (n) { return !ev("pennName(" + JSON.stringify(n) + ")"); }),
        no.filter(function (n) { return ev("pennName(" + JSON.stringify(n) + ")"); })], [[], []]);
  });

  test("first open of 9.10: Penn from name, email or mark moves into an empty School; nothing else is touched", async function () {
    var s = FNFake.makeState(0, 1);
    function p(o) { return Object.assign(FNFake.makeContacts(1, Math.floor(Math.random() * 1e6))[0], { company: "", school: "", email: "" }, o); }
    s.contacts.push(p({ id: "nm", name: "Kai Reed Penn" }));
    s.contacts.push(p({ id: "em", name: "Kai Moss", email: "kmoss@wharton.upenn.edu" }));
    s.contacts.push(p({ id: "mk", name: "Kai Hill", penn: true }));
    s.contacts.push(p({ id: "dx", name: "Kai Vale", school: "Drexel", email: "kv@sas.upenn.edu" }));
    s.contacts.push(p({ id: "no", name: "Kai Wood Penn", penn: false }));
    s.contacts.push(p({ id: "pl", name: "Kai Ford" }));
    await boot(s);   // no version marker: an update from an older version
    eq(["nm", "em", "mk", "dx", "no", "pl"].map(function (id) { return ev("byId('" + id + "').school"); }), ["Penn", "Penn", "Penn", "Drexel", "", ""]);
    eq([ev("'penn' in byId('mk')"), ev("byId('no').penn"), ev("isPenn(byId('dx'))")], [false, false, true]);
    eq(ev("state.settings.pennInSchool"), true);
    eq(JSON.parse(JSON.parse(localStorage.getItem(T.KEY + ".prev")).raw).contacts[0].school, "", "rollback copy should be from before the change");
  });

  test("contacts file: a phone name with Penn in it is saved with School: Penn", async function () {
    await boot(FNFake.makeState(0, 1), { ver: "x" });
    var vcf = ["BEGIN:VCARD", "VERSION:3.0", "N:Penn;Sam Lee;;;", "FN:Sam Lee Penn", "TEL:215-555-0301", "END:VCARD",
               "BEGIN:VCARD", "VERSION:3.0", "N:Home;Jo;;;", "FN:Jo Home", "TEL:215-555-0302", "END:VCARD", ""].join(String.fromCharCode(13, 10));
    await importFile(vcf, "c.vcf");
    T.click('[data-act="pvquickpenn"]');
    eq(ev("state.contacts.map(function (c) { return [c.name, c.school]; })"), [["Sam Lee Penn", "Penn"]]);
  });

  /* ================= sort queue and Family (v9.10) ================= */

  function queueState(n) {
    var s = FNFake.makeState(0, 1);
    for (var i = 0; i < n; i++) s.contacts.push(Object.assign(FNFake.makeContacts(1, 300 + i)[0], { id: "q" + i, name: "Queue Person " + i, pending: true, school: "", company: "", email: "", notes: "" }));
    return s;
  }
  function byName(n) { return ev("state.contacts.filter(function (x) { return x.name === " + JSON.stringify(n) + "; })[0]"); }

  test("sort queue: Save as Penn stays on from person to person; one tap on a tier saves and moves on", async function () {
    await boot(queueState(4), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    assert(T.$("#sortPenn").classList.contains("on"), "Save as Penn should start on");
    var a = T.$(".queue-name").innerText;
    T.click('[data-act="queuetier"][data-val="Middle"]');
    eq([byName(a).tier, byName(a).pending, byName(a).school], ["Middle", false, "Penn"]);
    var b = T.$(".queue-name").innerText;
    assert(b !== a, "should move to the next person");
    assert(T.$("#sortPenn").classList.contains("on"), "Save as Penn unchecked itself on the next person");
    T.click('[data-act="queuetier"][data-val="Acquaintance"]');
    eq(byName(b).school, "Penn");
    // turning it off is remembered, including after reopening
    T.click("#sortPenn");
    eq(ev("state.settings.sortPenn"), false);
    await boot(null, { keep: true });
    T.click('.tab[data-tab="add"]');
    assert(!T.$("#sortPenn").classList.contains("on"), "the off choice was not remembered");
    var c = T.$(".queue-name").innerText;
    T.click('[data-act="queuetier"][data-val="Close"]');
    eq([byName(c).tier, byName(c).school], ["Close", ""]);
    // Back puts the person back exactly as they were
    T.click('[data-act="queueback"]');
    eq([byName(c).pending, byName(c).school], [true, ""]);
  });

  test("sort queue: while people are waiting, the sort card is first on the Add tab and no keyboard opens", async function () {
    await boot(queueState(2), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    var cards = T.$$("#view .card");
    assert(cards[0].classList.contains("sortcard"), "sort card should be first");
    assert(T.app().document.activeElement.id !== "qLine", "the name box grabbed focus");
    T.click('[data-act="queuetier"][data-val="Middle"]');
    T.click('[data-act="queuetier"][data-val="Middle"]');
    T.click('.tab[data-tab="tiering"]'); T.click('.tab[data-tab="add"]');
    assert(T.$$("#view .card")[0].classList.contains("capture"), "with nothing waiting, capture should be first again");
    eq(T.app().document.activeElement.id, "qLine");
  });

  test("sort queue: Back after a Penn save restores the empty School", async function () {
    await boot(queueState(2), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    var a = T.$(".queue-name").innerText;
    T.click('[data-act="queuetier"][data-val="Middle"]');
    eq(byName(a).school, "Penn");
    T.click('[data-act="queueback"]');
    var back = byName(a);
    eq([back.pending, back.school, back.tier, "penn" in back], [true, "", "Acquaintance", false]);
  });

  test("sort queue: tier buttons, Penn and Family sit above the details; Family is per person", async function () {
    await boot(queueState(3), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    var card = T.$(".queue-name").closest(".card");
    var html = card.innerHTML;
    assert(html.indexOf('data-act="sortpenn"') < html.indexOf('data-act="queuetier"'), "Penn should come before the tiers");
    assert(html.indexOf('data-act="queuetier"') < html.indexOf('data-act="setco"'), "tiers should come before the details");
    assert(card.querySelector("details.more [data-act='setco']"), "details should be folded");
    // No scrolling to save someone: every tier button is on screen on a small
    // iPhone (667px tall) when the Add tab opens.
    var tiers = card.querySelectorAll('[data-act="queuetier"]');
    var bottom = tiers[tiers.length - 1].getBoundingClientRect().bottom;
    assert(bottom < 667, "last tier button ends " + Math.round(bottom) + "px down the screen");
    var a = T.$(".queue-name").innerText;
    T.click('.card [data-act="togglefamily"]');
    eq([byName(a).family, byName(a).pending], [true, true], "Family should save without leaving the person");
    eq(T.$(".queue-name").innerText.indexOf(a), 0, "should still be the same person");
    assert(T.$(".queue-name .tag.fam"), "Family badge should show next to the name");
    T.click('[data-act="queuetier"][data-val="Close"]');
    assert(!T.$('.card [data-act="togglefamily"]').classList.contains("on"), "Family carried over to the next person");
  });

  test("sort queue: Ally, Pal, Companion per person, before the tier tap, tiers still near the top", async function () {
    await boot(queueState(3), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    var card = T.$(".queue-name").closest(".card");
    var html = card.innerHTML;
    assert(html.indexOf('data-act="togglebond"') !== -1 && html.indexOf('data-act="togglebond"') < html.indexOf('data-act="queuetier"'),
      "the three should come before the tier buttons");
    var tiers = card.querySelectorAll('[data-act="queuetier"]');
    var bottom = tiers[tiers.length - 1].getBoundingClientRect().bottom;
    assert(bottom < 667, "last tier button ends " + Math.round(bottom) + "px down the screen");
    var a = T.$(".queue-name").innerText;
    T.click('.card [data-act="togglebond"][data-val="pal"]');
    T.click('.card [data-act="togglebond"][data-val="ally"]');
    eq([byName(a).bonds, byName(a).pending], [["ally", "pal"], true], "marks should save without leaving the person");
    eq(T.$(".queue-name").innerText.indexOf(a), 0, "should still be the same person");
    T.click('[data-act="queuetier"][data-val="Middle"]');
    var saved = byName(a);
    eq([saved.tier, saved.pending, saved.bonds, saved.school], ["Middle", false, ["ally", "pal"], "Penn"]);
    assert(T.$$('.card [data-act="togglebond"].on').length === 0, "marks carried over to the next person");
  });

  test("Sort one by one: from Just imported or from Select, into the queue, with undo", async function () {
    var s = FNFake.makeState(0, 1);
    for (var i = 0; i < 5; i++) s.contacts.push(Object.assign(FNFake.makeContacts(1, 600 + i)[0], { id: "j" + i, name: "Imported Person " + i, tier: "Acquaintance", importBatchId: "b1", school: "", notes: "" }));
    s.settings.lastImport = "b1";
    await boot(s, { ver: "x" });
    T.click('[data-act="filter"][data-val="Imported"]');
    T.click('[data-act="sortimported"]');
    eq(ev("tab"), "add");
    eq(ev("state.contacts.filter(function (c) { return c.pending; }).length"), 5);
    assert(/1 of 5/.test(T.$(".queue-pos").innerText));
    T.click('[data-act="undoqueue"]');
    eq(ev("state.contacts.filter(function (c) { return c.pending; }).length"), 0);
    T.click('.tab[data-tab="tiering"]');
    T.click('[data-act="filter"][data-val="Acquaintance"]');
    T.click('[data-act="selmode"]');
    ["j1", "j3"].forEach(function (id) { T.click('[data-act="selpick"][data-id="' + id + '"]'); });
    T.click('[data-act="selsort"]');
    eq(ev("state.contacts.filter(function (c) { return c.pending; }).map(function (c) { return c.id; }).sort()"), ["j1", "j3"]);
  });

  test("contacts file: 'Add the Penn people and sort them one by one' lands them in the queue", async function () {
    await boot(FNFake.makeState(0, 1), { ver: "x" });
    await importFile(fakeVcf(), "c.vcf");
    T.click('[data-act="pvsortpenn"]');
    eq(ev("tab"), "add");
    eq(ev("state.contacts.filter(function (c) { return c.pending; }).length"), 3);
    eq(ev("state.contacts.filter(function (c) { return c.pending && c.school === 'Penn'; }).length"), 3);
    assert(/1 of 3/.test(T.$(".queue-pos").innerText));
  });

  test("open row: Penn and Family sit right under the tier buttons", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 650)[0], { id: "r1", tier: "Middle" }));
    await boot(s, { ver: "x" });
    T.click('[data-act="filter"][data-val="Middle"]');
    T.click('.row-head[data-id="r1"]');
    var h = T.$(".row-body").innerHTML;
    assert(h.indexOf('data-act="settier"') < h.indexOf('data-act="togglepenn"') && h.indexOf('data-act="togglepenn"') < h.indexOf('data-act="setpot"'),
      "order should be tier, Penn/Family, potential");
  });

  test("Family: one tap on a person, its own list across tiers, a badge, and search", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 400)[0], { id: "f1", name: "Fam Close", tier: "Close", school: "", notes: "" }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 401)[0], { id: "f2", name: "Fam Acq", tier: "Acquaintance", school: "", notes: "" }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 402)[0], { id: "o1", name: "Other One", tier: "Close", school: "", notes: "" }));
    await boot(s, { ver: "x" });
    assert(/Family\s*0/.test(T.$('[data-act="filter"][data-val="Family"]').innerText), "Family list should exist even when empty");
    T.click('[data-act="filter"][data-val="Close"]');
    T.click('.row-head[data-id="f1"]');
    T.click('.row-body [data-act="togglefamily"]');
    eq(ev("byId('f1').family"), true);
    assert(T.$('.row-head[data-id="f1"] .tag.fam'), "no Family badge");
    T.click('[data-act="filter"][data-val="Acquaintance"]');
    T.click('.row-head[data-id="f2"]');
    T.click('.row-body [data-act="togglefamily"]');
    T.click('[data-act="filter"][data-val="Family"]');
    eq(T.$$(".row").map(function (r) { return r.dataset.id; }).sort(), ["f1", "f2"]);
    eq(ev("byId('f1').tier"), "Close", "Family must not change the tier");
    T.click('.row-head[data-id="f1"]');
    T.click('.row-body [data-act="togglefamily"]');
    eq(ev("'family' in byId('f1')"), false);
    T.click('[data-act="filter"][data-val="Close"]');
    T.type("#tierSearch", "family");
    await wait(200);
    T.click('[data-act="toggleall"]');
    eq(T.$$(".row").map(function (r) { return r.dataset.id; }), ["f2"]);
  });

  test("Select: + Ally / + Pal / + Companion add to many at once, never remove, with undo", async function () {
    var s = FNFake.makeState(0, 1);
    for (var i = 0; i < 4; i++) s.contacts.push(Object.assign(FNFake.makeContacts(1, 520 + i)[0], { id: "b" + i, name: "Bond Person " + i, tier: "Middle", notes: "" }));
    s.contacts[1].bonds = ["companion"];
    s.contacts[2].bonds = ["ally"];
    await boot(s, { ver: "x" });
    T.click('[data-act="filter"][data-val="Middle"]');
    T.click('[data-act="selmode"]');
    ["b0", "b1", "b2"].forEach(function (id) { T.click('[data-act="selpick"][data-id="' + id + '"]'); });
    // the bar reads as three labelled lines
    eq(T.$$(".movebar .mb-l").map(function (l) { return l.innerText.toLowerCase(); }), ["move 3 to", "mark as", "or"]);
    T.click('[data-act="selmark"][data-val="ally"]');
    eq(["b0", "b1", "b2", "b3"].map(function (id) { return ev("byId('" + id + "').bonds || []"); }),
       [["ally"], ["ally", "companion"], ["ally"], []]);
    assert(/Marked 3 as allies/.test(T.$("#toast").innerText), T.$("#toast").innerText);
    T.click('[data-act="undomark"]');
    eq(["b0", "b1", "b2"].map(function (id) { return ev("'bonds' in byId('" + id + "') ? byId('" + id + "').bonds : 'none'"); }),
       ["none", ["companion"], ["ally"]]);
    // tiers untouched throughout
    eq(ev("state.contacts.map(function (c) { return c.tier; })"), ["Middle", "Middle", "Middle", "Middle"]);
  });

  test("Select: the bar stays under half a phone screen with the most buttons showing", async function () {
    var s = FNFake.makeState(0, 1);
    for (var i = 0; i < 3; i++) s.contacts.push(Object.assign(FNFake.makeContacts(1, 540 + i)[0], { id: "h" + i, tier: "Middle" }));
    await boot(s, { ver: "x" });
    T.click('[data-act="filter"][data-val="Middle"]');
    T.click('[data-act="selmode"]');
    T.click('[data-act="selpick"][data-id="h0"]');
    T.click('[data-act="selpick"][data-id="h1"]');
    var h = T.$(".movebar").getBoundingClientRect().height;
    assert(h < 667 / 2, "the bar is " + Math.round(h) + "px tall");
  });

  test("Select: + Penn and + Family mark many at once, with undo", async function () {
    var s = FNFake.makeState(0, 1);
    for (var i = 0; i < 4; i++) s.contacts.push(Object.assign(FNFake.makeContacts(1, 500 + i)[0], { id: "s" + i, name: "Sel Person " + i, tier: "Acquaintance", school: i === 3 ? "Drexel" : "", company: "", email: "" }));
    await boot(s, { ver: "x" });
    T.click('[data-act="filter"][data-val="Acquaintance"]');
    T.click('[data-act="selmode"]');
    ["s0", "s1", "s3"].forEach(function (id) { T.click('[data-act="selpick"][data-id="' + id + '"]'); });
    T.click('[data-act="selmark"][data-val="penn"]');
    eq(["s0", "s1", "s2", "s3"].map(function (id) { return [ev("byId('" + id + "').school"), isP(id)]; }),
       [["Penn", true], ["Penn", true], ["", false], ["Drexel", true]]);
    function isP(id) { return ev("isPenn(byId('" + id + "'))"); }
    T.click('[data-act="undomark"]');
    eq(["s0", "s1", "s3"].map(function (id) { return [ev("byId('" + id + "').school"), isP(id)]; }), [["", false], ["", false], ["Drexel", false]]);
    T.click('[data-act="selmode"]');
    ["s1", "s2"].forEach(function (id) { T.click('[data-act="selpick"][data-id="' + id + '"]'); });
    T.click('[data-act="selmark"][data-val="family"]');
    eq(ev("state.contacts.filter(isFamily).map(function (c) { return c.id; }).sort()"), ["s1", "s2"]);
    T.click('[data-act="undomark"]');
    eq(ev("state.contacts.filter(isFamily).length"), 0);
  });

  test("capture: Family is per person and switches Penn off for that person only", async function () {
    await boot(FNFake.makeState(0, 1), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    T.click("#qFamily");
    assert(!T.$("#qPenn").classList.contains("on"), "Penn should switch off for a family member");
    T.type("#qLine", "Nani Patel"); T.key("#qLine", "Enter");
    eq([ev("state.contacts[0].family"), ev("state.contacts[0].school"), ev("isPenn(state.contacts[0])")], [true, "", false]);
    assert(!T.$("#qFamily").classList.contains("on") && T.$("#qPenn").classList.contains("on"), "toggles should reset after saving");
    eq(ev("state.settings.capturePenn"), undefined, "Family must not change the remembered Penn default");
    T.type("#qLine", "Sam Ford"); T.key("#qLine", "Enter");
    eq([ev("!!state.contacts[0].family"), ev("state.contacts[0].school")], [false, "Penn"]);
  });

  /* ================= contacts file, duplicates (v9.9) ================= */

  /* A fake vCard file shaped like an iPhone/iCloud export: folded lines,
     item1. prefixes, several emails, a photo, repeated cards. */
  function fakeVcf() {
    function card(lines) { return "BEGIN:VCARD\r\nVERSION:3.0\r\nPRODID:-//Apple Inc.//iPhone OS 18.0//EN\r\n" + lines.join("\r\n") + "\r\nEND:VCARD\r\n"; }
    var photo = "PHOTO;ENCODING=b;TYPE=JPEG:" + new Array(40).join("QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo") ;
    var folded = photo.match(/.{1,74}/g).join("\r\n ");
    return [
      card(["N:Stone;Avery;;;", "FN:Avery Stone", "TEL;type=CELL;type=VOICE;type=pref:(215) 555-0101",
            "EMAIL;type=INTERNET;type=HOME:avery.home@example.com", "item1.EMAIL;type=INTERNET:astone@sas.upenn.edu",
            "item1.X-ABLabel:school", folded]),
      card(["N:Rivers;Blake;;;", "FN:Blake Rivers", "TEL;type=CELL:+1 215-555-0102",
            "EMAIL;type=INTERNET:brivers@wharton.upenn.edu"]),
      // the same person again, number formatted differently: one row
      card(["N:Rivers;Blake;;;", "FN:Blake Rivers", "TEL;type=HOME:2155550102", "NOTE:met at\\, the GBM"]),
      card(["N:Field;Casey;;;", "FN:Casey Field", "TEL;type=CELL:215.555.0103"]),
      // no FN, only N
      card(["N:Marsh;Devon;J;;", "TEL;type=CELL:215-555-0104", "EMAIL:dmarsh@seas.upenn.edu"]),
      // long name folded onto the next line
      card(["N:Hill;Emery;;;", "FN:Emery Hill-Vandenberg", " -Smith", "TEL:215-555-0105"]),
      // no name at all: skipped
      card(["N:;;;;", "TEL:215-555-0199"])
    ].join("");
  }

  test("vCard: folded lines, item prefixes, N without FN, photos skipped, Penn email preferred", async function () {
    await boot(null);
    var rows = ev("parseVCF(" + JSON.stringify(fakeVcf()) + ").map(function (c) { return [c.name, c.phone, c.email, c.notes, isPenn(c)]; })");
    eq(rows, [
      ["Avery Stone", "(215) 555-0101", "astone@sas.upenn.edu", "", true],
      ["Blake Rivers", "+1 215-555-0102", "brivers@wharton.upenn.edu", "", true],
      ["Blake Rivers", "2155550102", "", "met at, the GBM", false],
      ["Casey Field", "215.555.0103", "", "", false],
      ["Devon J Marsh", "215-555-0104", "dmarsh@seas.upenn.edu", "", true],
      ["Emery Hill-Vandenberg-Smith", "215-555-0105", "", "", false]
    ]);
  });

  test("same person: name, email, first+last, or phone with a matching name; a shared family number alone is not enough", async function () {
    await boot(null);
    function same(a, b) { return ev("samePerson(" + JSON.stringify(a) + "," + JSON.stringify(b) + ")"); }
    eq(same({ name: "Sam Lee" }, { name: "sam  lee" }), true);
    eq(same({ name: "Sam J. Lee" }, { name: "Sam Lee" }), true);
    eq(same({ name: "Sam Lee", email: "S@x.com" }, { name: "Samuel Lee", email: "s@x.com" }), true);
    eq(same({ name: "Sam Lee", phone: "(215) 555-0100" }, { name: "Sammy Lee", phone: "+1 215 555 0100" }), true);
    eq(same({ name: "Sam Lee", phone: "215-555-0100" }, { name: "Mom", phone: "215-555-0100" }), false);
    eq(same({ name: "Sam Lee", phone: "215-555-0100" }, { name: "Jordan Park", phone: "215-555-0100" }), false);
    eq(same({ name: "Sam Lee" }, { name: "Sam Park" }), false);
    eq(same({ name: "Sam J Lee" }, { name: "Sam K Lee" }), false, "different middle initials");
    eq(same({ name: "Sam J Lee" }, { name: "Sam Jordan Lee" }), true);
    eq(same({ name: "Lab 1 North Room" }, { name: "Lab 2 North Room" }), false, "numbered entries");
    eq(same({ name: "Sam Lee", phone: "215-555-0100" }, { name: "Jo Lee", phone: "215-555-0100" }), false, "siblings on a family number");
    eq(same({ name: "Sam Lee", phone: "215-555-0100" }, { name: "Sam", phone: "215-555-0100" }), true);
    eq(same({ name: "José Núñez" }, { name: "Jose Nunez" }), true);
  });

  test("contacts file: repeats combined, people already here filled not added, Penn-only button adds only Penn", async function () {
    var s = FNFake.makeState(0, 1);
    // Casey already here as Close with no phone; must keep Close and gain the phone.
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 200)[0], { id: "casey", name: "Casey Field", tier: "Close", phone: "", email: "", company: "", school: "", notes: "roommate", potential: "Strong" }));
    // A parent who shares Devon's number must not be matched to Devon.
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 201)[0], { id: "mom", name: "Mom", tier: "Close", phone: "215-555-0104", email: "", company: "", school: "", notes: "" }));
    await boot(s, { ver: "x" });
    await importFile(fakeVcf(), "All Contacts.vcf");
    var t = T.text();
    assert(/1 repeated card was combined/.test(t), "file repeats not reported: " + t.slice(0, 300));
    assert(/4 new people/.test(t) && /3 from Penn/.test(t), t.slice(0, 400));
    assert(/1 already here: 1 get missing details added/.test(t), t.slice(0, 500));
    T.click('[data-act="pvquickpenn"]');
    var names = ev("state.contacts.map(function (c) { return c.name; }).sort()");
    eq(names, ["Avery Stone", "Blake Rivers", "Casey Field", "Devon J Marsh", "Mom"]);
    eq(ev("state.contacts.filter(function (c) { return c.name === 'Blake Rivers'; }).length"), 1, "Blake added twice");
    eq(ev("byId('blank')"), null);
    var casey = ev("byId('casey')");
    eq([casey.tier, casey.potential, casey.phone, casey.notes], ["Close", "Strong", "215.555.0103", "roommate"]);
    eq(ev("byId('mom').email"), "", "the parent was matched to Devon");
    var blake = ev("state.contacts.filter(function (c) { return c.name === 'Blake Rivers'; })[0]");
    eq([blake.email, blake.notes, blake._phones], ["brivers@wharton.upenn.edu", "met at, the GBM", undefined]);
    eq(ev("state.contacts.filter(function (c) { return c.importBatchId; }).every(isPenn)"), true);
    assert(/left out 1 not from Penn/.test(T.$("#toast").innerText), T.$("#toast").innerText);
    // undo removes the three and gives Casey back their empty phone
    T.click('[data-act="undoimport"]');
    eq(ev("state.contacts.length"), 2);
    eq(ev("byId('casey').phone"), "");
  });

  test("contacts file: 'Add all' brings in everyone new; importing the same file again adds nobody", async function () {
    await boot(FNFake.makeState(0, 1), { ver: "x" });
    await importFile(fakeVcf(), "c.vcf");
    T.click('[data-act="pvquick"]');
    eq(ev("state.contacts.length"), 5);
    await importFile(fakeVcf(), "c.vcf");
    assert(/0 new people/.test(T.text()) && /5 already here, nothing new to add/.test(T.text()), T.text().slice(0, 400));
    assert(!T.$('[data-act="pvquick"]') && !T.$('[data-act="pvquickpenn"]'), "offered to add or fill when nothing changes");
    T.click('[data-act="pvcancel"]');
    eq(ev("state.contacts.length"), 5);
  });

  test("Penn from email: an upenn.edu address marks someone as Penn", async function () {
    await boot(null);
    eq(ev("[pennMail('a@sas.upenn.edu'), pennMail('b@wharton.upenn.edu'), pennMail('c@upenn.edu'), pennMail('d@gmail.com'), pennMail('e@upenn.edu.evil.com'), pennMail('f@notupenn.edu')]"),
       [true, true, true, false, false, false]);
    eq(ev("isPenn({ name: 'X', email: 'x@nursing.upenn.edu' })"), true);
  });

  test("Duplicates screen: finds people saved twice, merge keeps the closest tier and everything typed, undo restores", async function () {
    var s = FNFake.makeState(0, 1);
    function p(o) { return Object.assign(FNFake.makeContacts(1, Math.floor(Math.random() * 1e6))[0], { company: "", school: "", notes: "", email: "", interactions: [], lastContact: "", tierLog: [], potential: "" }, o); }
    s.contacts.push(p({ id: "a1", name: "Sam Lee", tier: "Acquaintance", phone: "215-555-0110", notes: "from NSO", interactions: ["2026-09-01"] }));
    s.contacts.push(p({ id: "a2", name: "Sam Lee", tier: "Middle", phone: "", email: "slee@sas.upenn.edu", notes: "geo club", potential: "Strong", interactions: ["2026-10-01"] }));
    s.contacts.push(p({ id: "b1", name: "Jo Park", tier: "Close", phone: "215-555-0120" }));
    s.contacts.push(p({ id: "b2", name: "Mom", tier: "Close", phone: "215-555-0120" }));
    s.contacts.push(p({ id: "c1", name: "Kai Reed", tier: "Acquaintance", phone: "215-555-0130" }));
    await boot(s, { ver: "x" });
    eq(ev("dupeGroups().map(function (g) { return g.map(function (c) { return c.id; }).sort(); })"), [["a1", "a2"]]);
    T.click('[data-act="opensettings"]');
    T.click('[data-act="opendupes"]');
    assert(/1 person is saved more than once/.test(T.text()), T.text().slice(0, 300));
    T.click('[data-act="mergegroup"]');
    eq(ev("state.contacts.length"), 4);
    var m = ev("byId('a2')");
    eq([m.tier, m.potential, m.phone, m.email, m.notes, m.interactions], ["Middle", "Strong", "215-555-0110", "slee@sas.upenn.edu", "geo club · from NSO", ["2026-09-01", "2026-10-01"]]);
    eq(ev("state.deleted.map(function (d) { return d.id; })"), ["a1"]);
    assert(/No duplicates/.test(T.text()));
    T.click('[data-act="undomerge"]');
    eq(ev("state.contacts.length"), 5);
    eq(ev("byId('a2').phone"), "");
    eq(ev("state.deleted.length"), 0);
  });

  test("Merge all, at scale: 1,000 fake people with 40 planted duplicates", async function () {
    var s = FNFake.makeState(1000, 55);
    for (var i = 0; i < 40; i++) {
      var orig = s.contacts[i * 20];
      s.contacts.push(Object.assign({}, orig, { id: "dup" + i, tier: "Acquaintance", interactions: [], tierLog: [], notes: "second copy " + i, potential: "" }));
    }
    await boot(s, { ver: "x" });
    var before = ev("dupeGroups().length");
    assert(before >= 40, "found " + before);
    var tiers = {};
    s.contacts.slice(0, 1000).forEach(function (c) { tiers[c.id] = c.tier; });
    T.click('[data-act="opensettings"]');
    T.click('[data-act="opendupes"]');
    T.click('[data-act="mergeall"]');
    eq(ev("dupeGroups().length"), 0);
    // no tier was lowered: every kept person is at least as close as before
    var rank = { Close: 4, Middle: 3, Acquaintance: 2, Networking: 1 };
    var lowered = ev("state.contacts").filter(function (c) { return tiers[c.id] && rank[c.tier] < rank[tiers[c.id]]; });
    eq(lowered.length, 0);
    eq(ev("state.contacts.filter(function (c) { return /second copy/.test(c.notes); }).length"), 40, "notes from the second copy were lost");
  });

  /* ================= Die-hard and Dawg (v9.13) ================= */

  test("six sections: Die-hard (0) and Dawg (0.5) above Close, with their own lists, symbols and colours", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 900)[0], { id: "d1", name: "Ride Or Die", tier: "Acquaintance" }));
    await boot(s, { ver: "x" });
    eq(T.$$('.filters [data-act="filter"]').slice(0, 6).map(function (b) { return b.dataset.val; }),
       ["Die-hard", "Dawg", "Close", "Middle", "Acquaintance", "Networking"]);
    T.click('[data-act="filter"][data-val="Acquaintance"]');
    T.click('.row-head[data-id="d1"]');
    T.click('.row-body [data-act="settier"][data-val="Die-hard"]');
    eq(ev("byId('d1').tier"), "Die-hard");
    T.click('[data-act="filter"][data-val="Die-hard"]');
    eq(T.$$(".row").length, 1);
    var badge = T.$('.row-head[data-id="d1"] .badge');
    eq(badge.dataset.t, "Die-hard");
    assert(T.app().getComputedStyle(badge).color !== T.app().getComputedStyle(T.$(".row-name")).color, "badge has no colour of its own");
    ev("state.settings.tierMode = 'symbol'; render()");
    assert(/0°/.test(T.$('[data-act="filter"][data-val="Die-hard"]').innerText) && /0\.5°/.test(T.$('[data-act="filter"][data-val="Dawg"]').innerText));
    // CSV round trip keeps the new tiers
    ev("byId('d1').tier = 'Dawg'");
    eq(ev("parseCSV(csvString())[0].tier"), "Dawg");
  });

  test("Die-hard and Dawg get reminders like Close; one card at a time still", async function () {
    var s = FNFake.makeState(0, 1);
    function p(o) { return Object.assign(FNFake.makeContacts(1, Math.floor(Math.random() * 1e6))[0], { potential: "Strong", interactions: [], lastContact: "", tierSince: "2025-01-01" }, o); }
    s.contacts.push(p({ id: "dh", name: "Die Hard One", tier: "Die-hard" }));
    s.contacts.push(p({ id: "dg", name: "Dawg One", tier: "Dawg" }));
    await boot(s, { ver: "x" });
    eq(T.$$("#nudge strong").length, 1);
    eq(ev("worthReaching(true).map(function (c) { return c.id; }).sort()"), ["dg", "dh"]);
    eq(ev("COLD_TABLE['Die-hard'].Strong < COLD_TABLE.Close.Strong && COLD_TABLE.Dawg.Strong < COLD_TABLE.Close.Strong"), true);
    // a bulk move into Die-hard staggers like Close
    var s2 = FNFake.makeState(0, 1);
    for (var i = 0; i < 8; i++) s2.contacts.push(p({ id: "m" + i, tier: "Acquaintance", potential: "" }));
    await boot(s2, { ver: "x" });
    ev("bulkMove(" + JSON.stringify(s2.contacts.map(function (c) { return c.id; })) + ", 'Die-hard')");
    assert(new Set(ev("state.contacts.map(function (c) { return c.tierSince; })")).size >= 6, "not staggered");
  });

  /* ================= several numbers, merging (v9.13) ================= */

  test("numbers: country labels, WhatsApp links, same number in any format", async function () {
    await boot(null);
    eq(ev("[phoneLabel('+91 98765 43210', 'Sam'), phoneLabel('+44 7700 900123', 'Sam'), phoneLabel('+971 50 123 4567', 'Sam'), phoneLabel('215-555-0100', 'Sam'), phoneLabel('+1 215 555 0100', 'Sam'), phoneLabel('+91 98765 43210', 'Sam Lee WhatsApp'), phoneLabel('0044 7700 900123', 'Sam')]"),
       ["India", "UK", "UAE", "Other", "Other", "WhatsApp · India", "UK"]);
    eq(ev("[waLink('+91 98765 43210'), waLink('(215) 555-0100'), waLink('+1 215 555 0100'), waLink('12')]"),
       ["https://wa.me/919876543210", "https://wa.me/12155550100", "https://wa.me/12155550100", ""]);
    eq(ev("phoneKey('+1 (215) 555-0100') === phoneKey('215.555.0100')"), true);
  });

  test("same person: 'Sam Lee India' and 'Sam Lee WhatsApp' are Sam Lee; numbered, 'Sam Jordan' and 'Sam India' are not", async function () {
    await boot(null);
    function same(a, b) { return ev("samePerson(" + JSON.stringify({ name: a }) + "," + JSON.stringify({ name: b }) + ")"); }
    eq([same("Sam Lee India", "Sam Lee"), same("Sam Lee WhatsApp", "Sam Lee"), same("Sam Lee UK", "Sam Lee India"),
        same("Guest Person 1", "Guest Person 2"), same("Sam Lee 2", "Sam Lee"),
        same("Sam Jordan", "Sam"), same("Sam India", "Sam"), same("Sam Lee India", "Sam Park"), same("Sam Lee Penn", "Sam Lee Drexel")],
       [true, true, true, false, false, false, false, false, false]);
  });

  test("contacts file: a US card and an India card for one person become one contact with both numbers", async function () {
    await boot(FNFake.makeState(0, 1), { ver: "x" });
    var vcf = ["BEGIN:VCARD", "VERSION:3.0", "N:Lee;Sam;;;", "FN:Sam Lee", "TEL;TYPE=CELL:(215) 555-0700", "END:VCARD",
               "BEGIN:VCARD", "VERSION:3.0", "N:Lee India;Sam;;;", "FN:Sam Lee India", "TEL;TYPE=CELL:+91 98765 43210", "END:VCARD",
               "BEGIN:VCARD", "VERSION:3.0", "N:Park;Jo;;;", "FN:Jo Park", "TEL;TYPE=CELL:215-555-0701", "TEL;TYPE=HOME:215-555-0702", "TEL;TYPE=CELL:+44 7700 900123", "END:VCARD", ""
              ].join(String.fromCharCode(13, 10));
    await importFile(vcf, "c.vcf");
    assert(/1 repeated card was combined/.test(T.text()), T.text().slice(0, 300));
    T.click('[data-act="pvquick"]');
    var sam = ev("state.contacts.filter(function (c) { return c.name === 'Sam Lee'; })[0]");
    eq([sam.phone, sam.otherPhones], ["(215) 555-0700", [{ n: "+91 98765 43210", label: "India" }]]);
    var jo = ev("state.contacts.filter(function (c) { return c.name === 'Jo Park'; })[0]");
    eq(jo.otherPhones, [{ n: "215-555-0702", label: "Home" }, { n: "+44 7700 900123", label: "UK" }]);
    eq(ev("state.contacts.length"), 2);
  });

  test("Select -> Merge into one: keeps the closest tier, the plain name, every number; undo restores both", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 910)[0], { id: "us", name: "Sam Lee", tier: "Middle", phone: "215-555-0710", notes: "hall", interactions: ["2026-10-01"] }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 911)[0], { id: "in", name: "Sam Lee WhatsApp", tier: "Acquaintance", phone: "+91 98765 43210", notes: "summer in Mumbai", interactions: ["2026-07-01"] }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 912)[0], { id: "x", name: "Someone Else", tier: "Middle" }));
    await boot(s, { ver: "x" });
    // the two copies sit in different tiers, so pick them from a search across everyone
    T.click('[data-act="filter"][data-val="Middle"]');
    T.type("#tierSearch", "Sam Lee"); await wait(200);
    T.click('[data-act="toggleall"]');
    T.click('[data-act="selmode"]');
    T.click('[data-act="selpick"][data-id="us"]');
    assert(!T.$('[data-act="selmerge"]'), "Merge should need two people");
    T.click('[data-act="selpick"][data-id="in"]');
    T.click('[data-act="selmerge"]');
    eq(ev("state.contacts.length"), 2);
    var m = ev("byId('us')");
    eq([m.name, m.tier, m.phone, m.otherPhones, m.interactions, m.notes],
       ["Sam Lee", "Middle", "215-555-0710", [{ n: "+91 98765 43210", label: "WhatsApp · India" }], ["2026-07-01", "2026-10-01"], "hall · summer in Mumbai"]);
    T.click('[data-act="undomerge"]');
    eq(ev("state.contacts.length"), 3);
    eq(ev("'otherPhones' in byId('us')"), false);
  });

  test("Duplicates screen finds 'Sam Lee India' next to 'Sam Lee' and keeps the plain name", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 920)[0], { id: "a", name: "Sam Lee India", tier: "Close", phone: "+91 98765 43210" }));
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 921)[0], { id: "b", name: "Sam Lee", tier: "Acquaintance", phone: "215-555-0720" }));
    await boot(s, { ver: "x" });
    eq(ev("dupeGroups().length"), 1);
    T.click('[data-act="opensettings"]');
    T.click('[data-act="opendupes"]');
    T.click('[data-act="mergegroup"]');
    var m = ev("state.contacts[0]");
    eq([m.id, m.name, m.tier, m.phone, m.otherPhones], ["a", "Sam Lee", "Close", "+91 98765 43210", [{ n: "215-555-0720", label: "Other" }]]);
  });

  test("open contact: every number with Call and WhatsApp; add, make main, remove with undo", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 930)[0], { id: "p", name: "Numbers Person", tier: "Middle", phone: "215-555-0730" }));
    await boot(s, { ver: "x" });
    T.click('[data-act="filter"][data-val="Middle"]');
    T.click('.row-head[data-id="p"]');
    var answers = ["+91 98765 43210", ""];
    T.app().prompt = function (q, d) { var a = answers.shift(); return a === "" ? d : a; };
    T.click('.row-body [data-act="addphone"]');
    eq(ev("byId('p').otherPhones"), [{ n: "+91 98765 43210", label: "India" }]);
    var links = T.$$('.row-body .phonerow a').map(function (a) { return a.getAttribute("href"); });
    eq(links, ["tel:2155550730", "https://wa.me/12155550730", "tel:+919876543210", "https://wa.me/919876543210"]);
    // the same number again is refused
    answers = ["+91 (98765) 43210"];
    T.click('.row-body [data-act="addphone"]');
    eq(ev("byId('p').otherPhones.length"), 1);
    T.click('.row-body [data-act="mainphone"]');
    eq([ev("byId('p').phone"), ev("byId('p').otherPhones")], ["+91 98765 43210", [{ n: "215-555-0730", label: "Previous main" }]]);
    T.click('.row-body [data-act="delphone"]');
    eq(ev("'otherPhones' in byId('p')"), false);
    T.click('[data-act="undophone"]');
    eq(ev("byId('p').otherPhones.length"), 1);
  });

  test("other numbers survive CSV, full backup and a sync conflict", async function () {
    var s = FNFake.makeState(0, 1);
    s.contacts.push(Object.assign(FNFake.makeContacts(1, 940)[0], { id: "n", name: "Csv Numbers", phone: "215-555-0740",
      otherPhones: [{ n: "+91 98765 43210", label: "India" }, { n: "+44 7700 900123", label: "WhatsApp · UK" }] }));
    await boot(s, { ver: "x" });
    eq(ev("parseCSV(csvString())[0].otherPhones"), [{ label: "India", n: "+91 98765 43210" }, { label: "WhatsApp · UK", n: "+44 7700 900123" }]);
    var before = ev("JSON.stringify(state)");
    ev("applyRestored(parseBackup(backupString()))");
    eq(ev("JSON.stringify(state)"), before);
    var base = { id: "z", name: "Z", tier: "Middle", phone: "215-555-0750", interactions: [], tierLog: [] };
    var a = Object.assign({}, base, { otherPhones: [{ n: "+91 98765 43210", label: "India" }], updatedAt: "2026-11-10T00:00:00Z" });
    var b = Object.assign({}, base, { otherPhones: [{ n: "+44 7700 900123", label: "UK" }], updatedAt: "2026-11-09T00:00:00Z" });
    var out = ev("FNSync.merge(" + JSON.stringify({ contacts: [a], deleted: [] }) + "," + JSON.stringify({ contacts: [b], deleted: [] }) + ", '2026-11-01T00:00:00Z').contacts[0]");
    eq(out.otherPhones.map(function (p) { return p.n; }), ["+91 98765 43210", "+44 7700 900123"]);
  });

  /* ================= allies, pals, companions; the short card (v9.14) ================= */

  function vibeState() {
    var s = FNFake.makeState(0, 1);
    // Fake people come from a random seed, so clear anything logged: the card
    // test expects Undo to leave nobody with a last conversation.
    function p(o) { return Object.assign(FNFake.makeContacts(1, Math.floor(Math.random() * 1e6))[0], { notes: "", potential: "", email: "", interactions: [], lastContact: "" }, o); }
    s.contacts.push(p({ id: "v1", name: "Vibe One", tier: "Close", phone: "215-555-0801", email: "one@example.com", notes: "Met at the GBM, loves maps", followUp: "send the map quiz" }));
    s.contacts.push(p({ id: "v2", name: "Vibe Two", tier: "Middle", phone: "" }));
    s.contacts.push(p({ id: "v3", name: "Vibe Three", tier: "Acquaintance", phone: "" }));
    return s;
  }

  test("Ally, Pal, Companion: any mix on one person, independent of tier, with a row badge", async function () {
    await boot(vibeState(), { ver: "x" });
    T.click('[data-act="filter"][data-val="Close"]');
    T.click('.row-head[data-id="v1"]');
    T.click('.row-body [data-act="togglebond"][data-val="companion"]');
    T.click('.row-body [data-act="togglebond"][data-val="ally"]');
    eq(ev("byId('v1').bonds"), ["ally", "companion"], "kept in a fixed order whatever order they were tapped");
    eq(ev("byId('v1').tier"), "Close", "marking must not change the tier");
    eq(T.$('.row-head[data-id="v1"] .tag.bd').innerText, "Ally · Companion");
    T.click('.row-body [data-act="togglebond"][data-val="pal"]');
    eq(ev("byId('v1').bonds"), ["ally", "pal", "companion"]);
    T.click('.row-body [data-act="togglebond"][data-val="ally"]');
    eq(ev("byId('v1').bonds"), ["pal", "companion"]);
    T.click('.row-body [data-act="togglebond"][data-val="pal"]');
    T.click('.row-body [data-act="togglebond"][data-val="companion"]');
    eq(ev("'bonds' in byId('v1')"), false, "none left = no field at all");
    // remembered after reopening
    T.click('.row-body [data-act="togglebond"][data-val="pal"]');
    await boot(null, { keep: true });
    eq(ev("byId('v1').bonds"), ["pal"]);
    // hidden in discreet mode
    T.click('[data-act="filter"][data-val="Close"]');
    T.click(".brand");
    assert(!T.$('.row-head[data-id="v1"] .tag.bd'), "discreet should hide it");
  });

  test("Ally/Pal/Companion survive CSV and backup, merge as a union, and are searchable", async function () {
    var s = vibeState();
    s.contacts[0].bonds = ["ally", "companion"];
    s.contacts[1].bonds = ["pal"];
    await boot(s, { ver: "x" });
    eq(ev("parseCSV(csvString()).map(function (c) { return c.bonds || []; })"), [["ally", "companion"], ["pal"], []]);
    var before = ev("JSON.stringify(state)");
    ev("applyRestored(parseBackup(backupString()))");
    eq(ev("JSON.stringify(state)"), before);
    eq(ev("searchContacts(state.contacts, 'companion').map(function (c) { return c.id; })"), ["v1"]);
    ev("absorb(byId('v1'), byId('v2'))");
    eq(ev("byId('v1').bonds"), ["ally", "pal", "companion"]);
    eq(ev("parseCSV('name,bonds\\nX,Companion; ally; nonsense\\n')[0].bonds"), ["ally", "companion"]);
  });

  test("Vibe view: lists each across tiers, all three, and closest people not marked; Trends has the grid", async function () {
    var s = vibeState();
    s.contacts[0].bonds = ["ally", "pal", "companion"];
    s.contacts[2].bonds = ["pal"];
    await boot(s, { ver: "x" });
    T.click('[data-act="browseby"][data-val="vibe"]');
    var chips = T.$$(".filters .filter").map(function (b) { return b.firstChild.textContent + " " + b.querySelector(".n").textContent; });
    eq(chips, ["Allies 1", "Pals 2", "Companions 1", "All three 1", "Middle and closer, not marked 1"]);
    T.click('[data-act="group"][data-val="pal"]');
    eq(T.$$(".row").map(function (r) { return r.dataset.id; }).sort(), ["v1", "v3"]);
    T.click('[data-act="group"][data-val="unmarked"]');
    eq(T.$$(".row").map(function (r) { return r.dataset.id; }), ["v2"]);
    T.click('[data-act="opensettings"]');
    T.click('[data-act="opentrends"]');
    var grid = T.$(".vibegrid");
    assert(grid, "no grid on Trends");
    var close = T.$$(".vibegrid tbody tr").filter(function (r) { return /Close/.test(r.querySelector("th").innerText); })[0];
    eq(close.innerText.replace(/\s+/g, " ").trim(), "Close 1 1 1");
    T.click('.vibegrid [data-act="openvibe"][data-val="companion"]');
    eq([ev("tab"), ev("browseBy"), ev("groupFilter")], ["tiering", "vibe", "companion"]);
  });

  test("short card: one-tap things on top, typing folded under Edit details, which stays open while you work", async function () {
    await boot(vibeState(), { ver: "x" });
    T.click('[data-act="filter"][data-val="Close"]');
    T.click('.row-head[data-id="v1"]');
    var body = T.$(".row-body"), more = body.querySelector("details.rowmore");
    eq(more.open, false, "details should start folded");
    ["settier", "togglebond", "togglepenn", "togglefamily", "setpot", "marktouch"].forEach(function (a) {
      var el = body.querySelector('[data-act="' + a + '"]');
      assert(el && !more.contains(el), a + " should be on top");
    });
    ["setname", "setco", "setsc", "setphone", "setemail", "setloc", "setnotes", "setfollow", "addphone", "delete"].forEach(function (a) {
      var el = body.querySelector('[data-act="' + a + '"]');
      assert(el && more.contains(el), a + " should be inside Edit details");
    });
    eq(T.$$(".row-body .quickacts .qa").map(function (a) { return a.innerText.replace("✓ ", ""); }), ["Call", "WhatsApp", "Email", "Talked today"]);
    assert(/Met at the GBM/.test(body.innerText) && /You said you would: send the map quiz/.test(body.innerText), "notes and promise preview missing");
    // a collapsed card is shorter than half the old one at phone width
    var h = body.getBoundingClientRect().height;
    assert(h < 560, "folded card is " + Math.round(h) + "px tall");
    // open details, change something that redraws: it stays open
    more.open = true;
    await wait(30);
    T.click('.row-body [data-act="setpot"][data-val="Strong"]');
    eq(T.$(".row-body details.rowmore").open, true, "details closed itself on redraw");
    // another person opens folded
    T.click('[data-act="filter"][data-val="Middle"]');
    T.click('.row-head[data-id="v2"]');
    eq(T.$(".row-body details.rowmore").open, false);
    // Talked today on the card logs and can be undone
    T.click('.row-body [data-act="marktouch"]');
    eq(ev("byId('v2').lastContact"), ev("today()"));
    assert(/Talked today/.test(T.$('.row-body [data-act="marktouch"]').innerText) && T.$('.row-body [data-act="marktouch"]').classList.contains("on"));
    T.click('.row-body [data-act="marktouch"]');
    eq(ev("byId('v2').lastContact"), "");
    // no phone and no email: only Talked today
    eq(T.$$(".row-body .quickacts .qa").length, 1);
  });

  test("after adding someone, Ally/Pal/Companion are one tap on the follow-up card", async function () {
    await boot(FNFake.makeState(0, 1), { ver: "x" });
    T.click('.tab[data-tab="add"]');
    T.type("#qLine", "Kai Reed at the hackathon"); T.key("#qLine", "Enter");
    T.click('.justadded [data-act="togglebond"][data-val="ally"]');
    eq(ev("state.contacts[0].bonds"), ["ally"]);
  });

  /* ================= what kind of time a logged day was (v9.17) ================= */

  function daysAgo(n) { return ev("addDays(today(), -" + n + ")"); }
  function kindState() {
    var s = FNFake.makeState(0, 1);
    function p(o) { return Object.assign(FNFake.makeContacts(1, Math.floor(Math.random() * 1e6))[0], { notes: "", email: "", phone: "", followUp: "", interactions: [], lastContact: "", tierLog: [] }, o); }
    s.contacts.push(p({ id: "k1", name: "Kara Lane", tier: "Middle", potential: "Strong" }));
    s.contacts.push(p({ id: "k2", name: "Kofi Hart", tier: "Close", potential: "Some" }));
    return s;
  }

  test("kind of time: after Log, Goal/Fun/Real talk and 1h/3h/Day are one tap each, optional, and Undo clears them", async function () {
    await boot(kindState(), { ver: "x" });
    T.click('.tab[data-tab="log"]');
    T.type("#logSearch", "Kara");
    T.click('[data-act="marktouch"][data-id="k1"]');
    eq(ev("'spent' in byId('k1')"), false, "logging alone records no kind");
    var row = T.$(".logrow.withkind");
    assert(row && row.querySelector('[data-act="kindopen"][data-id="k1"]'), "the strip should open under the person just logged");
    T.click('.kindstrip [data-act="setkind"][data-val="talk"]');
    T.click('.kindstrip [data-act="setkind"][data-val="fun"]');
    T.click('.kindstrip [data-act="setmins"][data-val="180"]');
    var t = ev("today()"), want = {}; want[t] = { k: ["fun", "talk"], m: 180 };
    eq(ev("byId('k1').spent"), want, "kinds kept in a fixed order");
    eq(T.$('[data-act="kindopen"][data-id="k1"]').innerText, "Fun + Real talk · 3h");
    // all three picked: the strip still fits one row of the Log list at phone width
    T.click('.kindstrip [data-act="setkind"][data-val="goal"]');
    var tops = T.$$(".kindstrip .chip").map(function (c) { return Math.round(c.getBoundingClientRect().top); });
    eq(tops.filter(function (x, i, a) { return a.indexOf(x) === i; }).length, 1, "strip wrapped in the Log list");
    eq(T.$$('.kindstrip [aria-pressed="true"]').length, 4, "picked chips say so to screen readers");
    T.click('.kindstrip [data-act="setkind"][data-val="goal"]');
    T.click('.kindstrip [data-act="setmins"][data-val="180"]');      // tap again clears
    T.click('.kindstrip [data-act="setkind"][data-val="talk"]');
    want[t] = { k: ["fun"] };
    eq(ev("byId('k1').spent"), want);
    // the strip folds and reopens from the row's button
    T.click('[data-act="kindopen"][data-id="k1"]');
    assert(!T.$(".kindstrip"), "should fold");
    T.click('[data-act="kindopen"][data-id="k1"]');
    assert(T.$(".kindstrip"), "should reopen");
    // Undo the log: the day and what it was both go
    T.click('.logrow [data-act="marktouch"][data-id="k1"]');
    eq([ev("byId('k1').interactions"), ev("'spent' in byId('k1')")], [[], false]);
  });

  test("kind of time: Past calendar days take a kind too, and removing the day removes it", async function () {
    var s = kindState(), d = "2026-11-03";
    s.contacts[0].interactions = [d]; s.contacts[0].lastContact = d;
    await boot(s, { ver: "x" });
    T.click('.tab[data-tab="log"]');
    T.click('[data-act="logsub"][data-val="past"]');
    ev("calMonth = new Date(2026, 10, 1)"); T.click('[data-act="logsub"][data-val="past"]');
    T.click('[data-act="calday"][data-val="' + d + '"]');
    T.click('[data-act="kindopen"][data-id="k1"]');
    T.click('.kindstrip [data-act="setkind"][data-val="goal"]');
    T.click('.kindstrip [data-act="setmins"][data-val="360"]');
    var want = {}; want[d] = { k: ["goal"], m: 360 };
    eq(ev("byId('k1').spent"), want);
    // a day that was never logged cannot be given a kind
    ev("(function(){ var b = document.createElement('button'); b.dataset.act='setkind'; b.dataset.id='k2'; b.dataset.date='" + d + "'; b.dataset.val='fun'; document.body.appendChild(b); b.click(); b.remove(); })()");
    eq(ev("'spent' in byId('k2')"), false);
    T.click('[data-act="unlogday"][data-id="k1"]');
    eq(ev("'spent' in byId('k1')"), false);
  });

  test("kind of time: the card shows the strip on the day you talked, an hours line, a Hall mark once passed, and suggests a mark", async function () {
    var s = kindState(), k = s.contacts[0];
    k.interactions = [daysAgo(30), daysAgo(20), daysAgo(10)]; k.lastContact = k.interactions[2];
    k.spent = {};
    k.interactions.forEach(function (d) { k.spent[d] = { k: ["fun"], m: 180 }; });
    await boot(s, { ver: "x" });
    T.click('[data-act="filter"][data-val="Middle"]');
    T.click('.row-head[data-id="k1"]');
    assert(!T.$(".kindfield"), "no strip on the card until you talk today");
    eq(T.$(".row-body .timesum").innerText, "About 9 hours together · all fun");
    var pal = T.$('.row-body [data-act="togglebond"][data-val="pal"]');
    assert(pal.classList.contains("sugg") && pal.innerText === "Pal?", "3 fun days should suggest Pal, got " + pal.innerText);
    assert(!T.$('.row-body [data-act="togglebond"][data-val="ally"]').classList.contains("sugg"), "no goal time, no Ally suggestion");
    T.click('.row-body [data-act="togglebond"][data-val="pal"]');
    eq(ev("byId('k1').bonds"), ["pal"]);
    assert(!T.$('.row-body [data-act="togglebond"][data-val="pal"]').classList.contains("sugg"));
    // talk today: the strip appears on the card, on one row at phone width
    T.click('.row-body [data-act="marktouch"]');
    var chips = T.$$(".row-body .kindfield .chip");
    eq(chips.length, 6);
    var tops = chips.map(function (c) { return Math.round(c.getBoundingClientRect().top); });
    eq(tops.filter(function (x, i, a) { return a.indexOf(x) === i; }).length, 1, "strip wrapped onto more than one row");
    T.click('.row-body .kindfield [data-act="setkind"][data-val="talk"]');
    T.click('.row-body .kindfield [data-act="setmins"][data-val="60"]');
    eq(T.$(".row-body .timesum").innerText, "About 10 hours together · mostly fun");
    // past Hall's ~50h mark: shown as progress, never as a shortfall
    ev("byId('k1').spent['" + daysAgo(40) + "'] = { k: ['goal'], m: 2400 }");
    T.click('.row-body [data-act="setpot"][data-val="Strong"]');
    assert(/past the ~50 hours a casual friendship usually takes/.test(T.$(".row-body .timesum").innerText), T.$(".row-body .timesum").innerText);
    // discreet mode hides it
    T.click(".brand");
    assert(!T.$(".row-body .timesum"), "discreet should hide the hours");
  });

  test("ally trap: rated Middle/Close, 10h+ of only goal time, nothing else in 60 days -> Reach section; tiers never change", async function () {
    var s = FNFake.makeState(0, 1);
    function trapper(id, o) {
      var c = Object.assign(FNFake.makeContacts(1, Math.floor(Math.random() * 1e6))[0], {
        id: id, name: "Trap " + id, tier: "Middle", potential: "Strong", notes: "", email: "", phone: "", followUp: "",
        added: daysAgo(150), tierLog: [], bonds: ["ally"] }, o || {});
      c.interactions = [daysAgo(90), daysAgo(80), daysAgo(70), daysAgo(5)];
      c.lastContact = c.interactions[3];
      c.spent = {};
      c.interactions.forEach(function (d) { c.spent[d] = { k: ["goal"], m: 180 }; });
      return c;
    }
    s.contacts.push(trapper("t1"));
    s.contacts.push(trapper("t2", { potential: "" }));                       // unrated: never in a prompt
    s.contacts.push(trapper("t3", { bonds: ["ally", "pal"] }));              // you already call them a pal
    s.contacts.push(trapper("t4", { tier: "Acquaintance" }));                // not Middle or Close
    s.contacts.push(trapper("t5", { tierLog: [{ date: daysAgo(20), from: "Acquaintance", to: "Middle" }] }));   // just moved
    var t6 = trapper("t6", { tier: "Close" });
    t6.spent[daysAgo(80)] = { k: ["goal", "fun"], m: 180 };                  // fun, but 80 days ago
    s.contacts.push(t6);
    var t7 = trapper("t7");
    t7.spent[daysAgo(5)] = { k: ["talk"], m: 60 };                           // real talk 5 days ago
    s.contacts.push(t7);
    await boot(s, { ver: "x" });
    var tiers = ev("state.contacts.map(function (c) { return c.tier; })");
    eq(ev("allyTrapList().map(function (c) { return c.id; })").sort(), ["t1", "t6"]);
    T.click('.tab[data-tab="reconnect"]');
    assert(/Only goal time so far/i.test(T.text()), "section missing");
    var why = T.$$(".logrow.reach").filter(function (r) { return r.querySelector('[data-id="t1"]'); })[0].querySelector(".reach-why").innerText;
    eq(why, "About 12 hours together, all goal time");
    // log t1 from Reach, then say it was fun: off the list
    T.click('.logrow.reach [data-act="marktouch"][data-id="t1"]');
    T.click('#toast [data-act="kindgo"]');
    eq([ev("tab"), ev("logSub")], ["log", "daily"]);
    T.click('.kindstrip [data-act="setkind"][data-val="fun"]');
    eq(ev("allyTrapList().map(function (c) { return c.id; })"), ["t6"]);
    eq(ev("state.contacts.map(function (c) { return c.tier; })"), tiers, "nothing may change a tier");
  });

  test("kind of time survives backup and CSV, merges as a union, and sync lets the newer copy decide a shared day", async function () {
    var s = kindState();
    s.contacts[0].interactions = ["2026-11-01", "2026-11-02"];
    s.contacts[0].spent = { "2026-11-01": { k: ["fun"], m: 60 }, "2026-11-02": { m: 180 } };
    s.contacts[1].interactions = ["2026-11-01", "2026-11-05"];
    s.contacts[1].spent = { "2026-11-01": { k: ["talk", "goal"], m: 180 }, "2026-11-05": { k: ["goal"] } };
    await boot(s, { ver: "x" });
    eq(ev("byId('k2').spent['2026-11-01'].k"), ["goal", "talk"], "loading puts kinds in order");
    var before = ev("JSON.stringify(state)");
    ev("applyRestored(parseBackup(backupString()))");
    eq(ev("JSON.stringify(state)"), before, "backup round trip");
    eq(ev("parseCSV(csvString()).map(function (c) { return c.spent; })"), [ev("byId('k1').spent"), ev("byId('k2').spent")], "CSV round trip");
    eq(ev("parseCSV('name,timeSpent\\nX,2026-01-02=fun+bogus/60;junk;2026-01-03=/9999\\n')[0].spent"), { "2026-01-02": { k: ["fun"], m: 60 } });
    // merging two copies of one person keeps every day, kinds combined
    ev("absorb(byId('k1'), byId('k2'))");
    eq(ev("byId('k1').spent"), {
      "2026-11-01": { k: ["goal", "fun", "talk"], m: 180 },
      "2026-11-02": { m: 180 },
      "2026-11-05": { k: ["goal"] } });
    // sync: same person on two devices
    var local = { contacts: [{ id: "p", updatedAt: "2026-12-02T00:00:00Z", interactions: ["2026-11-01"], tierLog: [],
                               spent: { "2026-11-01": { k: ["fun"] } } }], deleted: [] };
    var remote = { contacts: [{ id: "p", updatedAt: "2026-12-01T00:00:00Z", interactions: ["2026-11-01", "2026-11-09"], tierLog: [],
                                spent: { "2026-11-01": { k: ["fun", "goal"] }, "2026-11-09": { m: 60 } } }], deleted: [] };
    var merged = ev("FNSync.merge(" + JSON.stringify(local) + ", " + JSON.stringify(remote) + ", '2026-12-01T12:00:00Z')");
    eq(merged.contacts[0].spent, { "2026-11-01": { k: ["fun"] }, "2026-11-09": { m: 60 } },
       "the newer copy took Goal off Nov 1; the other device's Nov 9 is kept");
    // an old copy with a junk entry loads cleanly
    var junk = kindState();
    junk.contacts[0].spent = { "2026-10-10": "junk", "2026-10-11": { k: ["fun", "nope"], m: 99999 } };
    await boot(junk, { ver: "x" });
    eq(ev("byId('k1').spent"), { "2026-10-11": { k: ["fun"] } });
  });

  test("Penn only is remembered between opens", async function () {
    var s = FNFake.makeState(30, 3);
    await boot(s, { ver: "x" });
    T.click('[data-act="filter"][data-val="Acquaintance"]');
    T.click('[data-act="pennonly"]');
    await boot(null, { keep: true });
    T.click('[data-act="filter"][data-val="Acquaintance"]');
    assert(T.$('[data-act="pennonly"]').classList.contains("on"), "not remembered");
    assert(T.$$(".row").every(function (r) { return r.querySelector(".tag.pn"); }), "a non-Penn row is showing");
  });

  /* ================= memory review (v9.18) ================= */

  function reviewState() {
    var s = FNFake.makeState(0, 1);
    function p(id, name, tier, o) {
      s.contacts.push(Object.assign(FNFake.makeContacts(1, 7)[0], { id: id, name: name, tier: tier, notes: "", school: "", company: "", email: "", interactions: [], lastContact: "" }, o || {}));
    }
    p("m1", "Mid One", "Middle"); p("d1", "Dawg One", "Dawg"); p("dh", "Hard One", "Die-hard");
    p("c2", "Close Two", "Close"); p("c1", "Close Bea", "Close", { notes: "Old note, two spaces.  ", school: "Penn", company: "Acme" });
    p("w", "Waiting", "Close", { pending: true });
    p("n1", "Net One", "Networking");
    p("a1", "Acq Penn", "Acquaintance", { school: "Penn" }); p("a2", "Acq Other", "Acquaintance", { school: "Drexel" });
    return s;
  }
  function rv(act) { ev("reviewTapAt = 0"); T.click('[data-act="' + act + '"]'); }
  async function openReview() {
    await boot(reviewState(), { ver: "x" });
    T.click('[data-act="rvopen"]'); T.click('[data-act="rvstart"][data-val="inner"]');
  }
  function who() { return T.$(".rvperson .queue-name").textContent; }

  test("memory review: groups, order and who is in them", async function () {
    await boot(reviewState(), { ver: "x" });
    eq(ev("REVIEW_GROUPS.map(function (g) { return reviewPeople(g).map(function (c) { return c.id; }); })"),
       [["c1", "c2", "d1", "m1"], ["n1"], ["a1"]]);
  });

  test("memory review: shows the person, saves under the old note, moves on, survives reopening", async function () {
    await openReview();
    eq(T.$(".rvpos").textContent, "1 of 4"); eq(who(), "Close Bea");
    var t = T.$(".rvperson").innerText;
    assert(/Close/.test(t) && /School: Penn/.test(t) && /Company: Acme/.test(t) && /Old note, two spaces\./.test(t), t);
    T.type("#rv-met", "NSO, by the quad"); T.type("#rv-follow", " Ask about Lisbon ");
    rv("rvsave");
    eq(T.stored().contacts.filter(function (c) { return c.id === "c1"; })[0].notes,
       "Old note, two spaces.  \nHow we met: NSO, by the quad\nFollow up: Ask about Lisbon");
    eq(ev("byId('c1').followUp || ''"), "", "the idea must not become a promise on Reach");
    eq(T.$(".rvpos").textContent, "2 of 4"); eq(who(), "Close Two"); eq(T.$("#rv-met").value, "");
    T.type("#rv-cares", "half typed");
    await boot(null, { keep: true });
    T.click('[data-act="rvopen"]');
    eq(who(), "Close Two"); eq(T.$("#rv-cares").value, "half typed", "a half-typed answer was lost");
  });

  test("memory review: skip stays skipped until asked for, and finishing a group offers the next", async function () {
    await openReview();
    T.type("#rv-met", "kept"); rv("rvskip");
    eq(ev("byId('c1').notes"), "Old note, two spaces.  ");
    rv("rvsave"); rv("rvsave"); rv("rvsave");
    eq(ev("byId('c2').notes"), "", "saving with nothing typed must not write to the note");
    assert(/4 of 4 done, 1 of them skipped/.test(T.text()), T.text());
    assert(T.$('.btn[data-act="rvstart"][data-val="net"]'), "Networking should be next");
    T.click('[data-act="rvunskip"]');
    eq(who(), "Close Bea"); eq(T.$(".rvpos").textContent, "4 of 4"); eq(T.$("#rv-met").value, "kept");
  });

  test("memory review: Back restores the exact note and the answers; a double tap saves one person", async function () {
    await openReview();
    T.type("#rv-remember", "Chess"); ev("reviewTapAt = 0");
    T.click(".rvsave"); T.click(".rvsave");
    eq(who(), "Close Two");
    T.click('[data-act="rvback"]');
    eq(who(), "Close Bea"); eq(ev("byId('c1').notes"), "Old note, two spaces.  "); eq(T.$("#rv-remember").value, "Chess");
    rv("rvsave"); ev("byId('c1').notes += ' edited'; commit()");
    T.click('[data-act="rvback"]');
    eq(ev("byId('c1').notes"), "Old note, two spaces.  \nI remember: Chess edited", "a later edit was overwritten");
  });

  test("memory review: if the phone cannot save, nothing is lost and it says so", async function () {
    await openReview();
    T.type("#rv-met", "Keep me");
    ev("window.__save = save; save = function () { return false; }"); rv("rvsave");
    eq(who(), "Close Bea"); eq(T.$("#rv-met").value, "Keep me"); eq(ev("byId('c1').notes"), "Old note, two spaces.  ");
    assert(/Could not save/.test(T.$("#toast").textContent)); ev("save = window.__save");
  });

  test("memory review: fits 375px, and notes with several lines survive CSV", async function () {
    await openReview();
    var d = T.app().document.documentElement;
    assert(d.scrollWidth <= d.clientWidth, "sideways scroll");
    var rows = ev("(function () { byId('c1').notes = 'One, \"two\"\\nThree'; return parseCSV(csvString()); })()");
    eq(rows.length, 9);
    eq(rows.filter(function (r) { return r.name === "Close Bea"; })[0].notes, 'One, "two"\nThree');
  });

  /* ================= merge notes only (v9.19) ================= */

  function notesState() {
    var s = FNFake.makeState(6, 12);
    ["", "Met at club", "Likes tennis", "Mine only", "copy 1", "Same"].forEach(function (n, i) {
      s.contacts[i].id = "n" + i; s.contacts[i].notes = n;
    });
    return s;
  }
  // A backup of the same people with other notes, and every other field wrecked.
  function notesBackup() {
    var s = notesState();
    s.contacts.forEach(function (c) { c.name = "WRONG"; c.tier = "Networking"; c.phone = "000"; c.interactions = []; c.updatedAt = "2099-01-01T00:00:00Z"; });
    ["From file", "Met at club \u00b7 Studies bio", "Plays chess", "", "copy 10", "Same"].forEach(function (n, i) { s.contacts[i].notes = n; });
    s.contacts.push(Object.assign({}, s.contacts[0], { id: "stranger", notes: "not here" }));
    s.settings = { junk: true };
    return JSON.stringify({ app: "field-notes", state: s });
  }
  var NOTES_WANT = ["From file", "Met at club \u00b7 Studies bio", "Likes tennis \u00b7 Plays chess", "Mine only", "copy 1 \u00b7 copy 10", "Same"];
  function exceptNotes() {
    return ev("JSON.stringify([state.settings, state.deleted, state.contacts.map(function (c) { var o = Object.assign({}, c); delete o.notes; delete o.updatedAt; return o; })])");
  }
  function allNotes() { return ev("state.contacts.map(function (c) { return c.notes; })"); }
  function pickNotesFile(textContent) {
    T.click('[data-act="opensettings"]');
    var fi = T.$("#notesFile");
    fi.files = csvFile(T.app(), textContent, "b.json");
    fi.dispatchEvent(new (T.app().Event)("change"));
    return wait(120);
  }
  function fakeFetch(status, body) {
    var calls = [];
    T.app().fetch = function (u, o) {
      calls.push({ url: u, opts: o });
      return body === null ? Promise.reject(new TypeError("Load failed"))
        : Promise.resolve({ ok: status === 200, status: status, text: function () { return Promise.resolve(body); } });
    };
    return calls;
  }

  test("merge notes from a file: preview first, only notes change, undo restores", async function () {
    await boot(notesState(), { ver: "x" });
    var rest = exceptNotes(), before = allNotes(), stamp = ev("byId('n5').updatedAt");
    await pickNotesFile(notesBackup());
    assert(/4 contacts will change/.test(T.text()), "count missing: " + T.text().slice(0, 300));
    assert(/2 contacts need no change/.test(T.text()) && /1 contact in the file is not on this device/.test(T.text()), T.text().slice(0, 400));
    eq(allNotes(), before, "changed before confirming");
    T.click('[data-act="notesapply"]');
    eq(allNotes(), NOTES_WANT);
    eq(exceptNotes(), rest, "something other than notes changed");
    eq(T.stored().contacts.map(function (c) { return c.notes; }), NOTES_WANT, "not saved");
    eq(ev("byId('n5').updatedAt"), stamp, "an unchanged person was stamped as edited");
    T.click('[data-act="undonotes"]');
    eq(allNotes(), before);
    eq(exceptNotes(), rest);
  });

  test("merge notes: merging the same file twice changes nothing the second time; cancel changes nothing", async function () {
    await boot(notesState(), { ver: "x" });
    var before = ev("JSON.stringify(state)");
    await pickNotesFile(notesBackup());
    T.click('[data-act="notescancel"]');
    eq(ev("JSON.stringify(state)"), before);
    await pickNotesFile(notesBackup());
    T.click('[data-act="notesapply"]');
    await pickNotesFile(notesBackup());
    assert(/Nothing to change/.test(T.text()));
    assert(!T.$('[data-act="notesapply"]'), "no merge button when nothing changes");
  });

  test("merge notes: an edit made while the preview is open, or after merging, is kept", async function () {
    await boot(notesState(), { ver: "x" });
    await pickNotesFile(notesBackup());
    ev("byId('n0').notes = 'Typed just now'; commitQuiet()");
    T.click('[data-act="notesapply"]');
    eq(ev("byId('n0').notes"), "Typed just now \u00b7 From file");
    ev("byId('n2').notes = 'Edited after'; commitQuiet()");
    T.click('[data-act="undonotes"]');
    eq(ev("byId('n2').notes"), "Edited after", "undo wiped a newer edit");
    eq(ev("byId('n0').notes"), "Typed just now");
  });

  test("merge notes from a link: GitHub page links use the raw file, nothing is cached or sent", async function () {
    await boot(notesState(), { ver: "x" });
    T.click('[data-act="opensettings"]');
    var calls = fakeFetch(200, notesBackup());
    T.type("#notesLink", "https://github.com/me/repo/blob/main/b.json");
    T.click('[data-act="noteslink"]');
    await wait(80);
    eq(calls[0].url, "https://raw.githubusercontent.com/me/repo/main/b.json");
    eq([calls[0].opts.cache, calls[0].opts.credentials, calls[0].opts.referrerPolicy], ["no-store", "omit", "no-referrer"]);
    T.click('[data-act="notesapply"]');
    eq(allNotes(), NOTES_WANT);
    eq(ev("directLink('https://gist.github.com/me/abc123')"), "https://gist.githubusercontent.com/me/abc123/raw");
  });

  test("merge notes from a link: bad links explain themselves and change nothing; leaving cancels", async function () {
    await boot(notesState(), { ver: "x" });
    var before = ev("JSON.stringify(state)");
    async function attempt(link, status, body, want) {
      T.click('[data-act="opensettings"]');
      fakeFetch(status, body);
      T.type("#notesLink", link);
      T.click('[data-act="noteslink"]');
      await wait(60);
      assert(want.test(T.$("#notesStatus").textContent), link + ": " + T.$("#notesStatus").textContent);
      eq(T.$("#notesLink").value, link, "the link should stay in the box");
    }
    await attempt("not a link", 200, "", /starts with https/);
    await attempt("http://example.com/b.json", 200, "", /starts with https/);
    await attempt("https://example.com/b.json", 404, "", /error 404/);
    await attempt("https://example.com/b.json", 200, "<!doctype html>", /web page/);
    await attempt("https://example.com/b.json", 200, "{}", /not a Field Notes backup/);
    await attempt("https://example.com/b.json", 200, null, /Download the file/);
    T.click('[data-act="opensettings"]');
    fakeFetch(200, notesBackup());
    T.click('[data-act="noteslink"]');
    T.click('.tab[data-tab="log"]');
    await wait(80);
    assert(!/will change/.test(T.text()), "preview opened after leaving Settings");
    T.click('[data-act="opensettings"]');
    T.click('[data-act="noteslink"]');
    T.click('[data-act="rvopen"]');
    await wait(80);
    T.click('[data-act="rvexit"]');
    assert(!/will change/.test(T.text()), "preview was waiting behind memory review");
    eq(ev("JSON.stringify(state)"), before);
  });

  /* ================= import and bulk moves (v9.3) ================= */

  test("import: one tap adds everyone as Acquaintance; existing and file tiers win; undo removes exactly the batch", async function () {
    var s = FNFake.makeState(30, 6);
    s.contacts[0].name = "Existing Close"; s.contacts[0].tier = "Close"; s.contacts[0].phone = "215-555-0199";
    await boot(s, { ver: "x" });
    var csv = "name,phone,school,tier\nExisting Close,215-555-0199,,\nFile Middle,,Penn,Middle\n";
    for (var i = 0; i < 12; i++) csv += "New Person " + i + ",,Penn,\n";
    await importFile(csv);
    T.click('[data-act="pvquick"]');
    eq(ev("state.contacts.length"), 43);
    eq(ev("state.contacts[0].tier"), "Close", "existing tier was changed");
    eq(ev("state.contacts.filter(function (c) { return c.name === 'File Middle'; })[0].tier"), "Middle");
    eq(ev("state.contacts.filter(function (c) { return /^New Person/.test(c.name) && c.tier === 'Acquaintance' && !c.pending; }).length"), 12);
    eq(ev("state.contacts.filter(function (c) { return c.pending; }).length"), 0, "import must not fill the sort queue");
    T.click('[data-act="undoimport"]');
    eq(ev("state.contacts.length"), 30);
    eq(ev("state.deleted.length"), 13, "undo should leave tombstones for sync");
  });

  test("bulk move: staggers clocks for more than 5, never makes anyone due sooner, undo restores", async function () {
    var s = FNFake.makeState(0, 1);
    for (var i = 0; i < 12; i++) s.contacts.push(Object.assign(FNFake.makeContacts(1, 100 + i)[0], { id: "m" + i, tier: "Acquaintance", tierSince: "2026-01-01", tierLog: [] }));
    await boot(s, { ver: "x" });
    var ids = s.contacts.slice(0, 8).map(function (c) { return c.id; });
    ev("bulkMove(" + JSON.stringify(ids) + ", 'Middle')");
    var since = ev("state.contacts.filter(function (c) { return c.tier === 'Middle'; }).map(function (c) { return c.tierSince; })");
    eq(since.length, 8);
    var today = ev("today()");
    assert(since.every(function (d) { return d >= today; }), "a clock was set in the past");
    assert(new Set(since).size >= 6, "clocks are not spread out: " + since.join(","));
    T.click('[data-act="undomove"]');
    eq(ev("state.contacts.filter(function (c) { return c.tier === 'Acquaintance' && c.tierSince === '2026-01-01' && c.tierLog.length === 0; }).length"), 12);
  });
})();
