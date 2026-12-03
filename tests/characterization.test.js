// Charakterisierungstests: halten das aktuelle Verhalten der Items-App fest.
// Aufruf: node characterization.test.js <pfad-zur-html-datei>
// Die App-Skripte laufen in einer VM mit Attrappen für DOM und Speicher; die Uhr ist fest.
process.env.TZ = 'Europe/Berlin';
const assert = require('assert');

const { createApp, makeItem, appWith, THURSDAY } = require('./harness');
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

let passed = 0;
let failed = 0;
function test(name, body) {
  try { body(); passed++; } catch (error) { failed++; console.log(`FAIL ${name}\n     ${String(error.message).split('\n')[0]}`); }
}

// ---------- Baum ----------
test('Baum: Kinder nach order sortiert', () => {
  const app = appWith([makeItem('a', { order: 1 }), makeItem('b', { order: 0 })]);
  assert.deepStrictEqual(app.json('itemTree.childrenOf(null).map(i => i.id)'), ['b', 'a']);
});
test('Baum: Nachfahren in Tiefensuche-Reihenfolge', () => {
  const app = appWith([makeItem('p'), makeItem('c1', { parentId: 'p' }), makeItem('c2', { parentId: 'p', order: 1 }), makeItem('g', { parentId: 'c1' })]);
  assert.deepStrictEqual(app.json("itemTree.descendantIdsOf('p')"), ['c1', 'g', 'c2']);
});
test('Baum: unbekannte ID liefert undefined', () => {
  assert.strictEqual(appWith([]).run("itemTree.findById('x')"), undefined);
});

// ---------- Postpone ----------
test('Postpone: eigenes Datum in der Zukunft = own', () => {
  assert.strictEqual(appWith([makeItem('x', { postponedUntil: '2026-11-27' })]).run("itemTree.postponementOf(itemTree.findById('x'))"), 'own');
});
test('Postpone: am Zieldatum und danach nicht mehr pausiert', () => {
  assert.strictEqual(appWith([makeItem('x', { postponedUntil: '2026-11-26' })]).run("itemTree.postponementOf(itemTree.findById('x'))"), '');
  assert.strictEqual(appWith([makeItem('x', { postponedUntil: '2026-11-25' })]).run("itemTree.postponementOf(itemTree.findById('x'))"), '');
});
test('Postpone: Kind erbt Pause vom Parent', () => {
  const app = appWith([makeItem('p', { postponedUntil: '2026-11-30' }), makeItem('c', { parentId: 'p' })]);
  assert.strictEqual(app.run("itemTree.postponementOf(itemTree.findById('c'))"), 'inh');
});

// ---------- Erledigt-Status ----------
test('isDone: einmalige Aufgabe nutzt done-Flag', () => {
  const app = appWith([makeItem('a', { completed: true }), makeItem('b')]);
  assert.strictEqual(app.run("isCompleted(itemTree.findById('a'))"), true);
  assert.strictEqual(app.run("isCompleted(itemTree.findById('b'))"), false);
});
test('isDone: Intervall-Aufgabe zählt nur Erledigung von heute', () => {
  const app = appWith([makeItem('a', { intervalDays: 3, completionDates: ['2026-11-26'] }), makeItem('b', { intervalDays: 3, completionDates: ['2026-11-25'] })]);
  assert.strictEqual(app.run("isCompleted(itemTree.findById('a'))"), true);
  assert.strictEqual(app.run("isCompleted(itemTree.findById('b'))"), false);
});
test('isDone: Zahl-Tracking zählt Eintrag von heute', () => {
  const app = appWith([
    makeItem('a', { trackerType: 'num', intervalDays: 1, completionDates: ['2026-11-26'], trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: 1 }] }),
    makeItem('b', { trackerType: 'num', intervalDays: 1, trackerEntries: [{ timestamp: '2026-11-25T08:00:00.000Z', value: 1 }] }),
  ]);
  assert.strictEqual(app.run("isCompleted(itemTree.findById('a'))"), true);
  assert.strictEqual(app.run("isCompleted(itemTree.findById('b'))"), false);
});
test('isDone: Kategorie ist nie erledigt', () => {
  assert.strictEqual(appWith([makeItem('c', { kind: 'category', completed: true })]).run("isCompleted(itemTree.findById('c'))"), false);
});

// ---------- Datum ----------
test('Datum: addDays relativ zu heute und zu Basisdatum', () => {
  const app = appWith([]);
  assert.strictEqual(app.run('addDays(3)'), '2026-11-29');
  assert.strictEqual(app.run("addDays(1, '2026-11-30')"), '2026-12-01');
  assert.strictEqual(app.run("addDays(-7, '2026-11-23')"), '2026-11-16');
});
test('Datum: Wochenstart ist Montag', () => {
  const app = appWith([]);
  assert.strictEqual(app.run("WeekCalendar.startOf('2026-11-29')"), '2026-11-23');
  assert.strictEqual(app.run("WeekCalendar.startOf('2026-11-23')"), '2026-11-23');
  assert.strictEqual(app.run("WeekCalendar.startOf('2026-11-30')"), '2026-11-30');
});
test('Wischen: horizontale Richtung unterscheidet Pause und Fälligkeit', () => {
  const app = appWith([]);
  app.run(`globalThis.detectedSwipes = [];
    const detector = new SwipeGestureDetector((id, mode) => detectedSwipes.push([id, mode]));
    detector.begin({ clientX: 100, clientY: 20 }, { dataset: { id: 'x' } });
    detector.move({ clientX: 30, clientY: 22 });
    detector.begin({ clientX: 30, clientY: 22 }, { dataset: { id: 'y' } });
    detector.move({ clientX: 100, clientY: 20 });`);
  assert.deepStrictEqual(app.json('detectedSwipes'), [['x', 'postpone'], ['y', 'due']]);
});
test('Wischen: vertikales Scrollen öffnet kein Menü und horizontales Wischen unterdrückt Klick', () => {
  const app = appWith([]);
  assert.strictEqual(app.run(`(() => {
    const detector = new SwipeGestureDetector(() => {});
    detector.begin({ clientX: 10, clientY: 10 }, { dataset: { id: 'x' } });
    detector.move({ clientX: 12, clientY: 90 });
    return detector.consumeClick();
  })()`), false);
  assert.strictEqual(app.run(`(() => {
    const detector = new SwipeGestureDetector(() => {});
    detector.begin({ clientX: 100, clientY: 10 }, { dataset: { id: 'x' } });
    detector.move({ clientX: 20, clientY: 11 });
    return detector.consumeClick();
  })()`), true);
});
test('Wischen: Pointer-Handler öffnet Menü auch bei Start auf einer Zeilen-Schaltfläche', () => {
  const app = appWith([makeItem('x')]);
  const row = { dataset: { id: 'x', long: 'open' }, setPointerCapture() {} };
  const button = {};
  const target = {
    closest: selector => (
      selector === '.dh' ? null
        : selector === '.row[data-long]' ? row
          : selector === 'button, input, select, textarea' ? button : null
    ),
    setPointerCapture() {},
  };
  app.fire('pointerdown', { target, pointerId: 1, clientX: 100, clientY: 20 });
  app.fire('pointermove', { target, pointerId: 1, clientX: 40, clientY: 22 });
  assert.strictEqual(app.run('uiState.swipeMenuItemId'), 'x');
  assert.strictEqual(app.run("uiState.swipeMenuMode"), 'postpone');
});
test('Wisch-Menü: Schnellwahl ändert nur den Entwurf, OK speichert Pause', () => {
  const app = appWith([makeItem('x')]);
  assert.strictEqual(app.run("openSwipeMenu('x', 'postpone')"), true);
  app.run("actionHandlers['swipe-offset']({ id: 'x', dataset: { days: '7' } })");
  assert.strictEqual(app.run('uiState.swipeMenuDate'), '2026-12-03');
  assert.strictEqual(app.item('x').postponedUntil, '');
  app.run("actionHandlers['swipe-apply']({ id: 'x' })");
  assert.strictEqual(app.item('x').postponedUntil, '2026-12-03');
  assert.strictEqual(app.run('uiState.swipeMenuItemId'), null);
});
test('Wisch-Menü: Abbrechen verwirft Fälligkeitsentwurf', () => {
  const app = appWith([makeItem('x')]);
  app.run("openSwipeMenu('x', 'due'); uiState.swipeMenuDate = '2026-12-03'; actionHandlers['swipe-cancel']()");
  assert.strictEqual(app.item('x').dueDate, '');
  assert.strictEqual(app.run('uiState.swipeMenuItemId'), null);
});
test('Wisch-Menü: Fälligkeitsdatum wird erst mit OK gespeichert', () => {
  const app = appWith([makeItem('x')]);
  app.run("openSwipeMenu('x', 'due'); uiState.swipeMenuDate = '2026-12-03'");
  assert.strictEqual(app.item('x').dueDate, '');
  app.run("actionHandlers['swipe-apply']({ id: 'x' })");
  assert.strictEqual(app.item('x').dueDate, '2026-12-03');
});
test('Wisch-Menü: Datumsfeld, Schnellwahl und Bestätigung werden unter der Zeile gerendert', () => {
  const app = appWith([makeItem('x')]);
  const markupContains = token => app.run(`renderItemRow(RowLayouts.tree, itemTree.findById('x')).includes(${JSON.stringify(token)})`);
  assert.strictEqual(markupContains('swipe-menu'), false);
  app.run("openSwipeMenu('x', 'postpone')");
  assert.strictEqual(markupContains('id="swipe-date"'), true);
  assert.strictEqual(markupContains('data-a="swipe-offset"'), true);
  assert.strictEqual(markupContains('data-a="swipe-apply"'), true);
  assert.strictEqual(markupContains('data-a="swipe-cancel"'), true);
});

// ---------- Score und Druck ----------
test('Score: Intervall nutzt letzte Erledigung, sonst Erstelldatum', () => {
  const app = appWith([
    makeItem('a', { intervalDays: 7, completionDates: ['2026-11-19'] }),
    makeItem('b', { intervalDays: 7, createdAt: '2026-11-19T08:00:00.000Z' }),
  ]);
  near(app.run("scheduleOf(itemTree.findById('a')).pressure()"), 1);
  near(app.run("scheduleOf(itemTree.findById('b')).pressure()"), 1);
});
test('Score: Intervall ohne erste Erledigung steigt ab Erstellungsdatum', () => {
  const app = appWith([makeItem('fresh', { intervalDays: 5, createdAt: '2026-11-23T08:00:00.000Z' })]);
  near(app.run("scheduleOf(itemTree.findById('fresh')).pressure()"), 3 / 5);
  app.setNow('2026-11-28T10:00:00');
  near(app.run("scheduleOf(itemTree.findById('fresh')).pressure()"), 1);
});
test('Druck: Wochenziel 3, Beispiele aus der Besprechung', () => {
  const weekly = comps => [makeItem('w', { weeklyTarget: 3, completionDates: comps })];
  near(appWith(weekly([]), '2026-11-23T10:00:00').run("scheduleOf(itemTree.findById('w')).pressure()"), 3 / 7);
  near(appWith(weekly(['2026-11-24']), '2026-11-26T10:00:00').run("scheduleOf(itemTree.findById('w')).pressure()"), 0.5);
  near(appWith(weekly(['2026-11-24']), '2026-11-28T10:00:00').run("scheduleOf(itemTree.findById('w')).pressure()"), 1);
  near(appWith(weekly(['2026-11-24']), '2026-11-29T10:00:00').run("scheduleOf(itemTree.findById('w')).pressure()"), 2);
  near(appWith(weekly(['2026-11-23', '2026-11-24', '2026-11-25']), '2026-11-26T10:00:00').run("scheduleOf(itemTree.findById('w')).pressure()"), 0);
});
test('Wochenzähler: andere Woche und Doppelte werden nicht gezählt', () => {
  const app = appWith([makeItem('w', { weeklyTarget: 3, completionDates: ['2026-11-22', '2026-11-23', '2026-11-23', '2026-11-24'] })]);
  assert.strictEqual(app.run("countCompletionsInWeek(itemTree.findById('w'), WeekCalendar.startOf(clock.todayIsoDate()))"), 2);
});

// ---------- Heute-Regeln ----------
test('inDay: markiert, heute fällig, überfällig offen', () => {
  const app = appWith([
    makeItem('marked', { plannedForDate: '2026-11-26' }), makeItem('dueToday', { dueDate: '2026-11-26' }),
    makeItem('overdue', { dueDate: '2026-11-24' }), makeItem('overdueDone', { dueDate: '2026-11-24', completed: true }),
    makeItem('future', { dueDate: '2026-12-01' }), makeItem('plain'),
  ]);
  const result = id => Boolean(app.run(`todayAgenda.isScheduledForToday(itemTree.findById('${id}'))`));
  assert.deepStrictEqual(['marked', 'dueToday', 'overdue', 'overdueDone', 'future', 'plain'].map(result), [true, true, true, false, false, false]);
});
test('Heute-Liste: Auswahl und Reihenfolge', () => {
  const app = appWith([
    makeItem('overdue', { dueDate: '2026-11-24' }), makeItem('dueToday', { dueDate: '2026-11-26' }), makeItem('sun', { plannedForDate: '2026-11-26' }),
    makeItem('interval', { intervalDays: 3, completionDates: ['2026-11-20'] }), makeItem('weekly', { weeklyTarget: 3, completionDates: [] }),
    makeItem('daily', { intervalDays: 1, completionDates: ['2026-11-25'] }),
    makeItem('future', { dueDate: '2026-12-01' }), makeItem('later', { intervalDays: 7, completionDates: ['2026-11-25'] }),
    makeItem('paused', { intervalDays: 1, postponedUntil: '2026-12-01' }), makeItem('doneToday', { intervalDays: 1, completionDates: ['2026-11-26'] }),
    makeItem('goalReached', { weeklyTarget: 1, completionDates: ['2026-11-23'] }),
  ]);
  assert.deepStrictEqual(app.json('todayAgenda.openItems().map(i => i.title)'), ['overdue', 'dueToday', 'sun', 'weekly', 'daily']);
});

// ---------- CSV ----------
test('CSV: Kopfzeile, Pfad, Sortierung, Anführungszeichen', () => {
  const app = appWith([
    makeItem('cat', { title: 'Gesundheit', kind: 'category' }),
    makeItem('w', { title: 'Gewicht "kg"', parentId: 'cat', trackerType: 'num', trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: 72.5 }, { timestamp: '2026-11-25T08:00:00.000Z', value: 73 }] }),
  ]);
  assert.strictEqual(app.run('backupService.exportTrackingCsv(itemStore.items)'), [
    'pfad,titel,typ,zeitstempel,wert',
    '"Gesundheit / Gewicht ""kg""","Gewicht ""kg""",num,2026-11-25T08:00:00.000Z,"73"',
    '"Gesundheit / Gewicht ""kg""","Gewicht ""kg""",num,2026-11-26T08:00:00.000Z,"72.5"',
  ].join('\n'));
});

// ---------- Aktionen (Klick-Handler) ----------
test('Aktion completed: Parent erledigt Aufgaben-Kinder, nicht Kategorie, Intervall, Tracking', () => {
  const app = appWith([
    makeItem('p'), makeItem('c1', { parentId: 'p' }), makeItem('g', { parentId: 'c1' }),
    makeItem('cat', { parentId: 'p', kind: 'category' }), makeItem('iv', { parentId: 'p', intervalDays: 2 }), makeItem('num', { parentId: 'p', trackerType: 'num' }),
  ]);
  app.click({ a: 'done', id: 'p' });
  const done = id => app.item(id).completed;
  assert.deepStrictEqual(['p', 'c1', 'g', 'cat', 'iv', 'num'].map(done), [true, true, true, false, false, false]);
  assert.deepStrictEqual(app.item('p').completionDates, ['2026-11-26']);
  assert.deepStrictEqual(app.item('c1').completionDates, ['2026-11-26']);
  assert.deepStrictEqual(app.item('g').completionDates, ['2026-11-26']);
  assert.strictEqual(app.item('cat').completionDates, undefined);
});
test('Einmalige Aufgabe: Erledigungsdatum bleibt in der Historie erhalten', () => {
  const app = appWith([makeItem('once')]);
  app.click({ a: 'done', id: 'once' });
  assert.deepStrictEqual(app.item('once').completionDates, ['2026-11-26']);
  assert.deepStrictEqual(JSON.parse(app.storage.get('orgapp.items.v2')).items[0].completionDates, ['2026-11-26']);
  app.click({ a: 'done', id: 'once' });
  assert.deepStrictEqual(app.item('once').completionDates, ['2026-11-26']);
  app.click({ a: 'done', id: 'once' });
  app.setNow('2026-11-27T10:00:00');
  app.click({ a: 'done', id: 'once' });
  assert.deepStrictEqual(app.item('once').completionDates, ['2026-11-26', '2026-11-27']);
});
test('Aktion completed: Intervall-Aufgabe setzt und entfernt Erledigung von heute', () => {
  const app = appWith([makeItem('i', { intervalDays: 2 })]);
  app.click({ a: 'done', id: 'i' });
  assert.deepStrictEqual(app.item('i').completionDates, ['2026-11-26']);
  app.click({ a: 'done', id: 'i' });
  assert.deepStrictEqual(app.item('i').completionDates, []);
});
test('Aktion qsave: Zahl wird gespeichert und zählt als Erledigung', () => {
  const app = appWith([makeItem('n', { trackerType: 'num', intervalDays: 1 })]);
  app.run("uiState.quickEntryItemId = 'n'");
  app.elements['#qv'] = { value: '72,5' };
  app.click({ a: 'qsave' });
  assert.strictEqual(app.item('n').trackerEntries[0].value, 72.5);
  assert.deepStrictEqual(app.item('n').completionDates, ['2026-11-26']);
  assert.strictEqual(app.run('uiState.quickEntryItemId'), null);
});
test('Tracking-Typ Zahl ohne Wiederholung bleibt einmalig erledigt', () => {
  const app = appWith([makeItem('n', { trackerType: 'num' })]);
  assert.strictEqual(app.run("commands.recordEntry('n', '42')"), true);
  const timestamp = app.item('n').trackerEntries[0].timestamp;
  app.setNow('2026-11-27T10:00:00');
  assert.strictEqual(app.run("isCompleted(itemTree.findById('n'))"), true);
  app.run(`commands.removeEntry('n', '${timestamp}')`);
  assert.strictEqual(app.run("isCompleted(itemTree.findById('n'))"), false);
});
test('Aktion rmq: heutigen Eintrag löschen nimmt Erledigung zurück', () => {
  const app = appWith([makeItem('n', {
    trackerType: 'num', intervalDays: 1, completionDates: ['2026-11-26'],
    trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: 70 }, { timestamp: '2026-11-25T08:00:00.000Z', value: 71 }],
  })]);
  app.click({ a: 'rmq', id: 'n', t: '2026-11-26T08:00:00.000Z' });
  assert.strictEqual(app.item('n').trackerEntries.length, 1);
  assert.deepStrictEqual(app.item('n').completionDates, []);
});
test('Aktion rme: historischen Tracking-Wert und verwaiste Erledigung löschen', () => {
  const app = appWith([makeItem('n', {
    trackerType: 'num', intervalDays: 1, completionDates: ['2026-11-24', '2026-11-26'],
    trackerEntries: [
      { timestamp: '2026-11-24T08:00:00.000Z', value: 70 },
      { timestamp: '2026-11-26T08:00:00.000Z', value: 74 },
    ],
  })]);
  app.run("uiState.editedItemId = 'n'");
  app.click({ a: 'rme', t: '2026-11-24T08:00:00.000Z' });
  assert.deepStrictEqual(app.item('n').trackerEntries.map(entry => entry.timestamp), ['2026-11-26T08:00:00.000Z']);
  assert.deepStrictEqual(app.item('n').completionDates, ['2026-11-26']);
  assert.ok(!app.run('renderDailyHistory()').includes('2026-11-24'));
  app.run("uiState.statisticsMode = 'tracking'");
  const chart = app.run("renderNumericChart(itemTree.findById('n'), 30)");
  assert.strictEqual((chart.match(/<circle class="stat-dot"/g) || []).length, 1);
  assert.ok(!chart.includes('2026-11-24'));
});
test('Zahleneinträge: historische Werte in Erledigungen bearbeiten und Statistik aktualisieren', () => {
  const app = appWith([makeItem('n', {
    trackerType: 'num', intervalDays: 1, completionDates: ['2026-11-24', '2026-11-26'],
    trackerEntries: [
      { timestamp: '2026-11-24T08:00:00.000Z', value: 70 },
      { timestamp: '2026-11-26T08:00:00.000Z', value: 74 },
    ],
  })]);
  const oldTimestamp = '2026-11-24T08:00:00.000Z';
  app.run("uiState.editedItemId = 'n'; uiState.sheetMode = 'item'; uiState.openSectionsFor = 'n'; uiState.openSections = { comp: true }");
  const sheet = app.run('renderItemSheet(itemTree.findById("n"))');
  assert.ok(sheet.includes('Vergangene Zahlenwerte') && sheet.includes('data-a="numeric-entry-save"') && sheet.includes('numeric-date-0') && sheet.includes('numeric-value-0'));
  assert.ok(!sheet.includes('data-a="rmc"'));
  assert.strictEqual(app.run("ItemSheetSections.find(section => section.key === 'comp').appliesTo({ trackerType: 'num' })"), true);
  app.elements['#numeric-value-0'] = { value: '72.5' };
  app.elements['#numeric-date-0'] = { value: '2026-11-25' };
  app.click({ a: 'numeric-entry-save', id: 'n', index: '0', t: oldTimestamp });
  assert.strictEqual(app.item('n').trackerEntries.find(entry => entry.timestamp !== '2026-11-26T08:00:00.000Z').value, 72.5);
  assert.deepStrictEqual(app.item('n').completionDates, ['2026-11-26', '2026-11-25']);
  const editedTimestamp = app.item('n').trackerEntries.find(entry => entry.value === 72.5).timestamp;
  assert.strictEqual(app.run('isoDateOfTimestamp(itemTree.findById("n").trackerEntries.find(entry => entry.value === 72.5).timestamp)'), '2026-11-25');
  app.click({ a: 'rme', id: 'n', t: editedTimestamp });
  assert.ok(!app.run('renderDailyHistory()').includes('72,5'));
  app.run("uiState.statisticsMode = 'tracking'");
  const chart = app.run("renderNumericChart(itemTree.findById('n'), 30)");
  assert.strictEqual((chart.match(/<circle class="stat-dot"/g) || []).length, 1);
});
test('Zahleneinträge: neuen Wert mit gewähltem historischen Datum nachtragen', () => {
  const app = appWith([makeItem('n', { trackerType: 'num', intervalDays: 1 })]);
  app.run("uiState.editedItemId = 'n'; uiState.sheetMode = 'item'; uiState.openSectionsFor = 'n'; uiState.openSections = { comp: true }");
  const sheet = app.run('renderItemSheet(itemTree.findById("n"))');
  assert.ok(sheet.includes('numeric-new-date') && sheet.includes('numeric-new-value') && sheet.includes('data-a="numeric-entry-add"'));
  app.elements['#numeric-new-date'] = { value: '2026-11-24' };
  app.elements['#numeric-new-value'] = { value: '72.5' };
  app.click({ a: 'numeric-entry-add' });
  app.click({ a: 'numeric-entry-add' });
  const entries = app.json("itemTree.findById('n').trackerEntries");
  assert.deepStrictEqual(entries.map(entry => entry.value), [72.5, 72.5]);
  assert.deepStrictEqual(app.json("itemTree.findById('n').trackerEntries.map(entry => isoDateOfTimestamp(entry.timestamp))"), ['2026-11-24', '2026-11-24']);
  assert.deepStrictEqual(app.item('n').completionDates, ['2026-11-24']);
  app.elements['#numeric-new-date'].value = '2026-02-30';
  assert.strictEqual(app.run("commands.addNumericEntryOn('n', '74', '2026-02-30')"), false);
  assert.strictEqual(app.run("commands.addNumericEntryOn('n', '74', '2026-11-27')"), false);
});
test('Aktion settype: Kategorie setzt Aufgabenfelder zurück', () => {
  const app = appWith([makeItem('x', { dueDate: '2026-11-30', plannedForDate: '2026-11-26', intervalDays: 2, weeklyTarget: 0, trackerType: 'num', completed: true })]);
  app.run("uiState.editedItemId = 'x'");
  app.click({ a: 'settype', v: 'cat' });
  const item = app.item('x');
  assert.deepStrictEqual([item.kind, item.dueDate, item.plannedForDate, item.intervalDays, item.trackerType, item.completed], ['category', '', '', 0, '', false]);
});
test('Aktion pp: Postpone-Schnellwahl addiert sich', () => {
  const app = appWith([makeItem('x')]);
  app.run("uiState.editedItemId = 'x'");
  ['1', '1', '1'].forEach(days => app.click({ a: 'pp', d: days }));
  assert.strictEqual(app.item('x').postponedUntil, '2026-11-29');
  app.click({ a: 'pp', d: '7' });
  assert.strictEqual(app.item('x').postponedUntil, '2026-12-06');
});
test('Aktion sun: schaltet Heute-Markierung um', () => {
  const app = appWith([makeItem('x')]);
  app.click({ a: 'sun', id: 'x' });
  assert.strictEqual(app.item('x').plannedForDate, '2026-11-26');
  app.click({ a: 'sun', id: 'x' });
  assert.strictEqual(app.item('x').plannedForDate, '');
});
test('Aktion zoom: legt Ebene auf den Stapel und setzt Hash', () => {
  const app = appWith([makeItem('x')]);
  app.click({ a: 'zoom', id: 'x' });
  assert.deepStrictEqual(app.json('uiState.zoomStack'), ['x']);
  assert.strictEqual(app.context.location.hash, 'z1');
});

// ---------- Zeitplan-Strategien ----------
test('Zeitplan: nur Intervall und Wochenziel machen ein Item wiederkehrend', () => {
  const app = appWith([
    makeItem('cat', { kind: 'category' }), makeItem('w', { weeklyTarget: 2 }), makeItem('i', { intervalDays: 2 }),
    makeItem('num', { trackerType: 'num' }), makeItem('text', { trackerType: 'text' }),
    makeItem('enum', { trackerType: 'enum' }), makeItem('bool'),
  ]);
  const names = ['cat', 'w', 'i', 'num', 'text', 'enum', 'bool']
    .map(id => app.run(`scheduleOf(itemTree.findById('${id}')).constructor.name`));
  assert.deepStrictEqual(names, ['CategorySchedule', 'WeeklyGoalSchedule', 'IntervalSchedule', 'OnceSchedule', 'OnceSchedule', 'OnceSchedule', 'OnceSchedule']);
});
test('Zeitplan: Strategie arbeitet mit eingespeister Uhr', () => {
  const app = appWith([]);
  app.run("var fixedClock = { todayIsoDate: () => '2026-12-01', now: () => new Date('2026-12-01T10:00:00') }");
  near(app.run("new IntervalSchedule({ intervalDays: 2, completionDates: ['2026-11-28'] }, fixedClock).pressure()"), 1.5);
});

// ---------- Persistenz und Backup ----------
const legacyBackup = [{ id: 'a', title: 'Alt', postponed: true }, { id: 'b', title: 'Neu', parent: 'a' }];
test('Persistenz: alte Daten (Array unter orgapp.v1) werden geladen und migriert', () => {
  const app = createApp(THURSDAY, { 'orgapp.v1': JSON.stringify(legacyBackup) });
  assert.deepStrictEqual(app.json('itemStore.items.map(i => i.id)'), ['a', 'b']);
  assert.strictEqual(app.item('a').postponedUntil, '2026-11-27');
  assert.strictEqual('postponed' in app.item('a'), false);
});
test('Persistenz: Speichern schreibt Version 3, die älteren Schlüssel bleiben unberührt', () => {
  const raw = JSON.stringify(legacyBackup);
  const app = createApp(THURSDAY, { 'orgapp.v1': raw });
  app.run('itemStore.notifyChanged()');
  const saved = JSON.parse(app.storage.get('orgapp.items.v2'));
  assert.deepStrictEqual([saved.schemaVersion, saved.items.length], [3, 2]);
  assert.strictEqual(app.storage.get('orgapp.v1'), raw);
  assert.strictEqual(app.storage.has('orgapp.items'), false);
});
test('Migration 1 nach 2: Felder, Eintragsform und Kategorie werden übernommen, v1-Schlüssel bleibt', () => {
  const v1 = { schemaVersion: 1, items: [
    { id: 'a', title: 'Gewicht', parent: 'c', order: 2, note: 'n', due: '2026-12-01', done: true, postUntil: '2026-12-05', collapsed: true,
      created: '2026-11-01T08:00:00.000Z', modified: '2026-11-02T08:00:00.000Z', cat: false, iv: 2, wk: 0, comps: ['2026-11-20'],
      tk: 'num', tg: 70, en: 'x', ent: [{ t: '2026-11-25T08:00:00.000Z', v: 71 }], day: '2026-11-26' },
    { id: 'c', title: 'Rubrik', cat: true, order: 0 },
  ] };
  const app = createApp(THURSDAY, { 'orgapp.items': JSON.stringify(v1) });
  assert.deepStrictEqual(app.item('a'), {
    kind: 'task', id: 'a', title: 'Gewicht', parentId: 'c', order: 2, note: 'n', dueDate: '2026-12-01', completed: true,
    postponedUntil: '2026-12-05', collapsed: true, createdAt: '2026-11-01T08:00:00.000Z', modifiedAt: '2026-11-02T08:00:00.000Z',
    intervalDays: 2, weeklyTarget: 0, completionDates: ['2026-11-20'], trackerType: 'num', trackerTarget: 70, trackerOptions: 'x',
    trackerEntries: [{ timestamp: '2026-11-25T08:00:00.000Z', value: 71 }], plannedForDate: '2026-11-26',
  });
  assert.strictEqual(app.item('c').kind, 'category');
  assert.strictEqual(app.storage.get('orgapp.items'), JSON.stringify(v1));
});
test('Migration 2 nach 3: Tracking wird Standard und bestehende Antwort erhält Einmal-Status', () => {
  const app = createApp(THURSDAY);
  app.context.__payload = { schemaVersion: 2, items: [
    { id: 'plain', title: 'Alt ohne Tracking', completed: false },
    { id: 'yes', title: 'Alt Ja', trackerType: 'bool', trackerEntries: [{ timestamp: '2026-11-25T08:00:00.000Z', value: true }] },
    { id: 'no', title: 'Alt Nein', trackerType: 'bool', trackerEntries: [{ timestamp: '2026-11-25T08:00:00.000Z', value: false }] },
    { id: 'cat', title: 'Kategorie', kind: 'category' },
  ] };
  const migrated = app.json('backupService.parseJson(JSON.stringify(__payload))');
  assert.deepStrictEqual(migrated.map(item => item.trackerType || ''), ['bool', 'bool', 'bool', '']);
  assert.deepStrictEqual(migrated.map(item => [item.completed || false, item.skippedOn || '']), [
    [false, ''], [true, ''], [false, '2026-11-25'], [false, ''],
  ]);
});
test('Migration 2 nach 3: Erledigt und übersprungen bleiben bei Wiederholungen bedienbar', () => {
  const app = createApp(THURSDAY);
  app.context.__payload = { schemaVersion: 2, items: [
    { id: 'done', title: 'Erledigt', intervalDays: 1, completionDates: ['2026-11-26'] },
    { id: 'skipped', title: 'Übersprungen', intervalDays: 1, skippedOn: '2026-11-26' },
  ] };
  app.setItems(app.json('backupService.parseJson(JSON.stringify(__payload))'));
  app.click({ a: 'done', id: 'done' });
  app.click({ a: 'done', id: 'skipped' });
  assert.deepStrictEqual([
    app.run("isCompleted(itemTree.findById('done'))"),
    app.run("isSkipped(itemTree.findById('done'))"),
    app.run("isCompleted(itemTree.findById('skipped'))"),
    app.run("isSkipped(itemTree.findById('skipped'))"),
  ], [false, true, false, false]);
});
test('Persistenz: kaputte Daten werden als Kopie aufgehoben', () => {
  const app = createApp(THURSDAY, { 'orgapp.items': '{kaputt' });
  assert.deepStrictEqual(app.json('itemStore.items'), []);
  assert.strictEqual(app.storage.get('orgapp.items.corrupt'), '{kaputt');
});
test('Migration: unbekannte Version, ungültige Items und Unsinn werden abgelehnt', () => {
  const app = appWith([]);
  assert.throws(() => app.run('backupService.parseJson(\'{"schemaVersion":99,"items":[]}\')'));
  assert.throws(() => app.run('backupService.parseJson(\'[{"nokey":1}]\')'));
  assert.throws(() => app.run("backupService.parseJson('nonsense')"));
});
test('Backup: Export und Import im neuen und im alten Array-Format', () => {
  const app = appWith([makeItem('a', { intervalDays: 2 })]);
  const exported = app.run('backupService.exportJson(itemStore.items)');
  assert.strictEqual(JSON.parse(exported).schemaVersion, 3);
  assert.strictEqual(app.json(`backupService.parseJson(${JSON.stringify(exported)})`)[0].intervalDays, 2);
  assert.strictEqual(app.json(`backupService.parseJson(${JSON.stringify(JSON.stringify(legacyBackup))})`).length, 2);
});
test('Backup-Import: Bestätigung erhält eingegebenen Text und importiert den bestätigten Stand', () => {
  const app = appWith([makeItem('before')]);
  const panel = { innerHTML: '' };
  app.elements['#pn'] = panel;
  app.click({ a: 'backup' });
  const backupText = JSON.stringify([makeItem('after', { title: 'Neues Backup' })]);
  app.elements['#bk'] = { value: backupText };
  app.click({ a: 'imp' });
  assert.strictEqual(app.elements['#bk'].value, backupText);
  assert.ok(panel.innerHTML.includes('Wirklich ersetzen'));
  app.elements['#bk'].value = JSON.stringify([makeItem('latest', { title: 'Aktualisiertes Backup' })]);
  app.click({ a: 'imp' });
  assert.strictEqual(app.item('latest').title, 'Aktualisiertes Backup');
  assert.strictEqual(app.json('itemStore.items.length'), 1);
});
test('Ansichtseinstellungen: Rundlauf, daily wird zu tree', () => {
  const app = createApp(THURSDAY, { 'orgapp.v1.v': JSON.stringify({ sp: true, sd: 0, view: 'daily' }) });
  assert.deepStrictEqual(app.json('[uiState.showPaused, uiState.showCompleted, uiState.activeView]'), [true, false, 'tree']);
  app.run("uiState.activeView = 'day'; saveViewPreferences()");
  assert.strictEqual(JSON.parse(app.storage.get('orgapp.v1.v')).view, 'day');
});

// ---------- Zustand ----------
test('Store: itemStore.notifyChanged() benachrichtigt Beobachter, Persistenz ist einer davon', () => {
  const app = appWith([makeItem('a')]);
  app.run('var notified = 0; itemStore.subscribe(() => { notified++; }); itemStore.notifyChanged()');
  assert.strictEqual(app.run('notified'), 1);
  assert.strictEqual(JSON.parse(app.storage.get('orgapp.items.v2')).items.length, 1);
});
test('UiState: resetSheet schließt alle Fensterzustände', () => {
  const app = appWith([]);
  app.run("uiState.editedItemId = 'x'; uiState.sheetMode = 'item'; uiState.deleteConfirmationId = 'x'; uiState.importConfirmed = true; uiState.showCsv = true; uiState.quickEntryItemId = 'x'; uiState.openSectionsFor = 'x'; uiState.resetSheet()");
  assert.deepStrictEqual(app.json('[uiState.editedItemId, uiState.sheetMode, uiState.deleteConfirmationId, uiState.importConfirmed, uiState.showCsv, uiState.quickEntryItemId, uiState.openSectionsFor]'), [null, '', null, false, false, null, null]);
});

// ---------- Befehle und Aktionen ----------
test('Befehl createItem: trimmt, lehnt leere Titel ab, hängt ans Ende, legt Kategorien an', () => {
  const app = appWith([makeItem('a', { order: 4 })]);
  assert.strictEqual(app.run("commands.createItem('   ', null)"), null);
  const first = app.json("commands.createItem('  Neu  ', null)");
  const second = app.json("commands.createItem('Rubrik', null, 'category')");
  assert.deepStrictEqual([first.title, first.order, first.trackerType, second.order, second.kind, second.trackerType], ['Neu', 5, 'bool', 6, 'category', '']);
});
test('Befehl moveWithinSiblings: tauscht Nachbarn, Grenzen bleiben stehen', () => {
  const app = appWith([makeItem('a'), makeItem('b', { order: 1 }), makeItem('c', { order: 2 })]);
  app.run("commands.moveWithinSiblings('b', -1)");
  assert.deepStrictEqual(app.json('itemTree.childrenOf(null).map(i => i.id)'), ['b', 'a', 'c']);
  app.run("commands.moveWithinSiblings('b', -1)");
  assert.deepStrictEqual(app.json('itemTree.childrenOf(null).map(i => i.id)'), ['b', 'a', 'c']);
});
test('Befehl reparent: ans Ende des neuen Parents, Parent klappt auf', () => {
  const app = appWith([makeItem('p', { collapsed: true }), makeItem('k', { parentId: 'p' }), makeItem('x', { order: 1 })]);
  app.run("commands.reparent('x', 'p')");
  assert.deepStrictEqual([app.item('x').parentId, app.item('x').order, app.item('p').collapsed], ['p', 1, false]);
});
test('Aktionen: unbekannte Aktion und Aktion ohne offenes Item ändern nichts', () => {
  const app = appWith([makeItem('a', { dueDate: '2026-11-30' })]);
  app.click({ a: 'gibtesnicht' });
  app.click({ a: 'cleardue' });
  assert.strictEqual(app.item('a').dueDate, '2026-11-30');
  app.run("uiState.editedItemId = 'a'");
  app.click({ a: 'cleardue' });
  assert.strictEqual(app.item('a').dueDate, '');
});
test('Eingabefelder: input speichert, change rendert neu, Wochenziel und Intervall schließen sich aus', () => {
  const app = appWith([makeItem('a', { intervalDays: 2 })]);
  app.run("uiState.editedItemId = 'a'");
  app.fire('input', { target: { dataset: { f: 'title' }, value: 'Neuer Titel' } });
  app.fire('change', { target: { dataset: { f: 'wk' }, value: '9' } });
  assert.deepStrictEqual([app.item('a').title, app.item('a').weeklyTarget, app.item('a').intervalDays], ['Neuer Titel', 7, 0]);
});
test('Tracking: Ja/Nein ist Standard und Kein Tracking ist keine Auswahl mehr', () => {
  const app = appWith([makeItem('a')]);
  const body = app.run("renderTrackingBody({ item: itemTree.findById('a') })");
  assert.ok(body.includes('<option value="bool" selected>Ja/Nein</option>'));
  assert.ok(!body.includes('Kein Tracking'));
  app.run("commands.setTrackerType('a', '')");
  assert.strictEqual(app.item('a').trackerType, 'bool');
});
test('Eingabe: Enter löst die zugehörige Aktion aus', () => {
  const app = appWith([]);
  app.elements['#pi'] = { value: 'Per Enter', focus() {} };
  app.fire('keydown', { key: 'Enter', target: { id: 'pi' } });
  assert.deepStrictEqual(app.json('itemStore.items.map(i => i.title)'), ['Per Enter']);
});
test('Verlauf: Hash wird als Fenster, Zoom oder Ausgangslage gedeutet', () => {
  const app = appWith([]);
  const place = hash => { app.context.location.hash = hash; return app.json('historyNavigator.describePlace()'); };
  assert.deepStrictEqual([place('#item').kind, place('#z3').depth, place('').kind], ['sheet', 3, 'root']);
});

// ---------- Zeilenansicht ----------
test('Baum: Tiefensuche-Reihenfolge ab Wurzel und ab Knoten', () => {
  const app = appWith([makeItem('a'), makeItem('b', { order: 1 }), makeItem('a1', { parentId: 'a' }), makeItem('a2', { parentId: 'a1' })]);
  assert.deepStrictEqual(app.json('itemTree.depthFirstIds()'), ['a', 'a1', 'a2', 'b']);
  assert.deepStrictEqual(app.json("itemTree.depthFirstIds('a1')"), ['a2']);
});
test('Zeilenansicht: jedes Layout nutzt nur vorhandene Zellen', () => {
  const app = appWith([]);
  assert.strictEqual(app.run('Object.values(RowLayouts).every(layout => layout.cells.every(name => name in rowCells))'), true);
});
test('Statistik: Tagesverlauf zeigt nur aktuell erfüllte Items und positive Antworten', () => {
  const app = appWith([
    makeItem('one-done', { title: 'Erledigte Aufgabe', completed: true, completionDates: ['2026-11-26'] }),
    makeItem('one-undone', { title: 'Zurückgenommene Aufgabe', order: 1 }),
    makeItem('repeat', { title: 'Wiederholung', intervalDays: 2, completionDates: ['2026-11-25'], order: 2 }),
    makeItem('number', { title: 'Zahl', trackerType: 'num', order: 3, trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: 42 }] }),
    makeItem('yes', { title: 'Ja beantwortet', trackerType: 'bool', order: 4, trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: true }] }),
    makeItem('no', { title: 'Nein beantwortet', trackerType: 'bool', order: 5, trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: false }] }),
    makeItem('text', { title: 'Freitext', trackerType: 'text', order: 6, trackerEntries: [{ timestamp: '2026-03-01T08:00:00.000Z', value: 'Notizwert' }] }),
    makeItem('enum', { title: 'Auswahl', trackerType: 'enum', order: 7, trackerEntries: [
      { timestamp: '2026-03-01T08:00:00.000Z', value: 'Option A' },
      { timestamp: '2026-03-01T09:00:00.000Z', value: 'Option B' },
    ] }),
  ]);
  app.click({ a: 'done', id: 'one-undone' });
  app.click({ a: 'done', id: 'one-undone' });
  app.run('uiState.statisticsRangeDays = 7');
  const html = app.run('renderStatisticsView()');
  assert.ok(html.includes('data-a="statistics-mode" data-id="tasks"') && html.includes('data-id="tracking"'));
  assert.ok(html.includes('Tasks · erledigt und erfasst') && !html.includes('id="statistics-tracker"'));
  assert.ok(html.includes('Heute') && html.includes('Gestern'));
  assert.ok(html.includes('Erledigte Aufgabe') && !html.includes('Zurückgenommene Aufgabe'));
  assert.ok(html.includes('Wiederholung') && html.includes('Zahl') && html.includes('42'));
  assert.ok(html.includes('Ja beantwortet') && !html.includes('Nein beantwortet'));
  assert.ok(html.includes('2026-03-01') && html.includes('Notizwert'));
  assert.ok(html.includes('Option A') && html.includes('Option B'));
  assert.ok(html.indexOf('2026-11-26') < html.indexOf('2026-03-01'));
});
test('Statistik: Zahlenauswertung nutzt echte Werte und interpoliert Lücken nur in der Kurve', () => {
  const app = appWith([makeItem('weight', {
    title: 'Gewicht', trackerType: 'num', trackerEntries: [
      { timestamp: '2026-11-24T08:00:00.000Z', value: 70 },
      { timestamp: '2026-11-26T08:00:00.000Z', value: 74 },
    ],
  })]);
  assert.strictEqual(app.run("periodAverage(itemTree.findById('weight'), '2026-11-24', 3)"), 72);
  assert.deepStrictEqual(app.json("periodNumericSummary(itemTree.findById('weight'), '2026-11-24', 3)"), {
    average: 72, minimum: 70, maximum: 74, latest: 74,
  });
  assert.strictEqual(app.run("dailyNumericValues(itemTree.findById('weight'), '2026-11-24', 3).size"), 2);
  const chart = app.run("renderNumericChart(itemTree.findById('weight'), 7)");
  assert.strictEqual((chart.match(/<circle /g) || []).length, 2);
  const axisNumbers = [...chart.matchAll(/class="stat-axis" x="42"[^>]*>([^<]+)<\/text>/g)].map(([, label]) => label);
  assert.ok(axisNumbers.length >= 2 && axisNumbers.every(label => /^-?\d+$/.test(label)));
  const pathData = chart.match(/class="stat-line" d="([^"]+)"/)[1];
  assert.strictEqual((pathData.match(/L/g) || []).length, 2);
  app.run("uiState.statisticsMode = 'tracking'");
  const statistics = app.run('renderStatisticsView()');
  assert.ok(statistics.includes('linear interpoliert'));
  assert.ok(statistics.includes('Ø 72 · Min 70 · Max 74 · letzter Wert 74'));
});
test('Statistik: Zeitraum und Zahlen-Tracker sind auswählbar', () => {
  const app = appWith([
    makeItem('first', { title: 'Erster Wert', trackerType: 'num', trackerEntries: [
      { timestamp: '2026-11-15T08:00:00.000Z', value: 10 },
      { timestamp: '2026-11-26T08:00:00.000Z', value: 20 },
    ] }),
    makeItem('second', { title: 'Zweiter Wert', order: 1, trackerType: 'num', trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: 20 }] }),
    makeItem('yesno', { title: 'Wasser', order: 2, trackerType: 'bool', trackerEntries: [
      { timestamp: '2026-11-25T08:00:00.000Z', value: true },
      { timestamp: '2026-11-26T08:00:00.000Z', value: false },
    ] }),
    makeItem('mood', { title: 'Stimmung', order: 3, trackerType: 'enum', trackerEntries: [
      { timestamp: '2026-11-26T09:00:00.000Z', value: 'Gut' },
    ] }),
  ]);
  app.click({ a: 'view', id: 'history' });
  assert.strictEqual(app.run('uiState.statisticsMode'), 'tasks');
  app.click({ a: 'statistics-mode', id: 'tracking' });
  assert.strictEqual(app.run('uiState.statisticsMode'), 'tracking');
  app.click({ a: 'statistics-range', id: '7' });
  assert.strictEqual(app.run('uiState.statisticsRangeDays'), 7);
  const stats = app.run('renderStatisticsView()');
  assert.ok(stats.includes('vorher Ø 10') && stats.includes('+10'));
  app.fire('change', { target: { id: 'statistics-tracker', value: 'second' } });
  assert.strictEqual(app.run('uiState.statisticsTrackerId'), 'second');
  assert.ok(app.run('renderStatisticsView()').includes('Zweiter Wert'));
  app.fire('change', { target: { id: 'statistics-tracker', value: 'yesno' } });
  const yesNoHistory = app.run('renderStatisticsView()');
  assert.ok(yesNoHistory.includes('Tracking') && yesNoHistory.includes('Ja') && yesNoHistory.includes('Nein'));
  app.fire('change', { target: { id: 'statistics-tracker', value: 'mood' } });
  assert.ok(app.run('renderStatisticsView()').includes('Gut'));
  app.click({ a: 'statistics-mode', id: 'tasks' });
  assert.ok(app.run('renderStatisticsView()').includes('Tasks · erledigt und erfasst'));
});
test('Statistik: Wochenziel-Punkte zeigen sechs Kalenderwochen vertikal', () => {
  const app = appWith([makeItem('goal', {
    title: 'Lesen', weeklyTarget: 3, completionDates: ['2026-10-19', '2026-10-20', '2026-11-03', '2026-11-24'],
  })]);
  app.run("uiState.statisticsMode = 'tracking'");
  const stats = app.run('renderStatisticsView()');
  assert.ok(stats.includes('Ziel 3×/Woche') && stats.includes('letzte 6 Kalenderwochen'));
  assert.deepStrictEqual(app.json("weeklyGoalWeeks(itemTree.findById('goal')).map(week => [week.start, week.count])"), [
    ['2026-10-19', 2], ['2026-10-26', 0], ['2026-11-02', 1],
    ['2026-11-09', 0], ['2026-11-16', 0], ['2026-11-23', 1],
  ]);
  assert.strictEqual((stats.match(/class="stat-week-dot done"/g) || []).length, 4);
  assert.strictEqual((stats.match(/class="stat-week-dot/g) || []).length, 18);
  assert.ok(stats.includes('aktuelle Woche rechts'));
});
test('Statistik: Filter und Hinzufügen-Leiste sind ausgeblendet', () => {
  const app = appWith([]);
  app.elements['#filters'] = {};
  app.elements['#pk'] = {};
  app.run("uiState.activeView = 'history'; renderTabHighlights()");
  assert.strictEqual(app.elements['#filters'].hidden, true);
  assert.strictEqual(app.elements['#pk'].hidden, true);
});

// ---------- Bearbeiten-Fenster ----------
test('Fenster: Abschnitte haben eindeutige Schlüssel in fester Reihenfolge', () => {
  const app = appWith([]);
  assert.deepStrictEqual(app.json('ItemSheetSections.map(section => section.key)'), ['typ', 'note', 'due', 'rep', 'comp', 'trk', 'post', 'mv', 'sub', 'more']);
});
test('Fenster: Elternauswahl schließt das Item samt Unterbaum aus', () => {
  const app = appWith([makeItem('a'), makeItem('b', { parentId: 'a' }), makeItem('c', { order: 1 })]);
  const html = app.run("renderParentOptions(null, 0, 'a', null)");
  assert.ok(html.includes('value="c"') && !html.includes('value="a"') && !html.includes('value="b"'));
});

// ---------- Bedienung: Tippen, Abbrechen, Auf- und Zuklappen ----------
test('Zeilen: Tippen und langes Drücken je nach Art des Items', () => {
  const app = appWith([makeItem('cat', { kind: 'category' }), makeItem('todo')]);
  const row = (layout, id) => app.run(`renderItemRow(RowLayouts.${layout}, itemTree.findById('${id}'))`);
  assert.ok(row('tree', 'cat').includes('data-a="zoom"') && row('tree', 'cat').includes('data-long="open"'));
  assert.ok(row('tree', 'todo').includes('data-a="open"') && row('tree', 'todo').includes('data-long="zoom"'));
  assert.ok(row('scoreList', 'todo').includes('data-a="open"') && row('scoreList', 'todo').includes('data-long="open"'));
});
test('Abbrechen: stellt den Stand beim Öffnen wieder her, Fertig behält', () => {
  const app = appWith([makeItem('a', { title: 'Alt' })]);
  app.click({ a: 'open', id: 'a' });
  app.fire('input', { target: { dataset: { f: 'title' }, value: 'Neu' } });
  app.elements['#sub'] = { value: 'Kind', focus() {} };
  app.click({ a: 'addsub' });
  assert.deepStrictEqual([app.item('a').title, app.json('itemStore.items.length')], ['Neu', 2]);
  app.click({ a: 'cancel' });
  assert.deepStrictEqual([app.item('a').title, app.json('itemStore.items.length'), app.run('uiState.sheetMode')], ['Alt', 1, '']);
  app.click({ a: 'open', id: 'a' });
  app.fire('input', { target: { dataset: { f: 'title' }, value: 'Behalten' } });
  app.click({ a: 'close' });
  assert.strictEqual(app.item('a').title, 'Behalten');
});
test('Alles auf- und zuklappen: wirkt auf den sichtbaren Bereich', () => {
  const app = appWith([makeItem('p'), makeItem('c', { parentId: 'p' }), makeItem('g', { parentId: 'c' }), makeItem('leaf', { order: 1 })]);
  const collapsed = () => app.json("['p', 'c', 'leaf'].map(id => itemTree.findById(id).collapsed)");
  app.click({ a: 'toggleall' });
  assert.deepStrictEqual(collapsed(), [true, true, false]);
  app.click({ a: 'toggleall' });
  assert.deepStrictEqual(collapsed(), [false, false, false]);
  app.run("uiState.zoomStack = ['c']");
  app.click({ a: 'toggleall' });
  assert.deepStrictEqual(collapsed(), [false, true, false]);
});

// ---------- Listenlogik: Ja/Nein, Pause durch Score, Erledigte ----------
test('Ja/Nein mit Wiederholung: täglicher Zyklus leer, Ja, Nein, leer', () => {
  const app = appWith([makeItem('b', { trackerType: 'bool', intervalDays: 1, plannedForDate: '2026-11-26' })]);
  const state = () => app.json("[(itemTree.findById('b').trackerEntries || []).map(entry => entry.value), isCompleted(itemTree.findById('b')), isSkipped(itemTree.findById('b')), todayAgenda.openItems().length]");
  assert.deepStrictEqual(state()[3], 1);
  app.click({ a: 'done', id: 'b' });
  assert.deepStrictEqual(state(), [[true], true, false, 0]);
  app.click({ a: 'done', id: 'b' });
  assert.deepStrictEqual(state(), [[false], false, true, 0]);
  app.click({ a: 'done', id: 'b' });
  assert.deepStrictEqual(state(), [[], false, false, 1]);
});
test('Ja/Nein ohne Wiederholung: Status bleibt bestehen und durchläuft offen, Ja, Nein, offen', () => {
  const app = appWith([makeItem('once', { trackerType: 'bool' })]);
  const state = () => app.json("[itemTree.findById('once').completed, isSkipped(itemTree.findById('once'))]");
  app.click({ a: 'done', id: 'once' });
  assert.deepStrictEqual(state(), [true, false]);
  app.setNow('2026-11-27T10:00:00');
  assert.deepStrictEqual(state(), [true, false]);
  app.click({ a: 'done', id: 'once' });
  assert.deepStrictEqual(state(), [false, true]);
  app.setNow('2026-11-28T10:00:00');
  assert.deepStrictEqual(state(), [false, true]);
  app.click({ a: 'done', id: 'once' });
  assert.deepStrictEqual(state(), [false, false]);
});
test('Ja/Nein mit Wiederholung: Erledigung folgt der Antwort', () => {
  const app = appWith([makeItem('d', { trackerType: 'bool', intervalDays: 1 })]);
  const dates = () => app.json("itemTree.findById('d').completionDates || []");
  app.click({ a: 'done', id: 'd' });
  assert.deepStrictEqual(dates(), ['2026-11-26']);
  app.click({ a: 'done', id: 'd' });
  assert.deepStrictEqual(dates(), []);
  app.click({ a: 'done', id: 'd' });
  app.click({ a: 'done', id: 'd' });
  assert.deepStrictEqual(dates(), ['2026-11-26']);
});
test('Pause: Intervall-Aufgabe mit Score unter 1 wartet, alles andere nicht', () => {
  const app = appWith([
    makeItem('waiting', { intervalDays: 5, completionDates: ['2026-11-25'] }),
    makeItem('due', { intervalDays: 3, completionDates: ['2026-11-20'] }),
    makeItem('fresh', { intervalDays: 4 }),
    makeItem('doneToday', { intervalDays: 4, completionDates: ['2026-11-26'] }),
    makeItem('daily', { intervalDays: 1, completionDates: ['2026-11-26'] }),
    makeItem('weekly', { weeklyTarget: 3, completionDates: ['2026-11-26'] }),
    makeItem('child', { parentId: 'waiting' }),
    makeItem('dated', { intervalDays: 5, completionDates: ['2026-11-25'], postponedUntil: '2026-12-01' }),
  ]);
  const ids = ['waiting', 'due', 'fresh', 'doneToday', 'daily', 'weekly', 'child', 'dated'];
  assert.deepStrictEqual(ids.map(id => app.run(`pauseRules.pauseOf(itemTree.findById('${id}'))`)), ['wait', '', '', '', '', '', 'inh', 'own']);
});
test('Pause: wartende Items sind nur mit "Pausierte anzeigen" sichtbar', () => {
  const app = appWith([makeItem('waiting', { intervalDays: 5, completionDates: ['2026-11-25'] }), makeItem('plain', { order: 1 })]);
  const list = { innerHTML: '' };
  app.elements['#list'] = list;
  const shownIds = () => [...list.innerHTML.matchAll(/data-a="open" data-id="([^"]+)"/g)].map(match => match[1]);
  app.run('renderApp()');
  assert.deepStrictEqual(shownIds(), ['plain']);
  app.click({ a: 'fp' });
  assert.deepStrictEqual(shownIds(), ['waiting', 'plain']);
});
test('Erledigte: bleiben in der Ansicht stehen, sinken beim Wechsel nach unten', () => {
  const app = appWith([makeItem('a'), makeItem('b', { order: 1 }), makeItem('c', { order: 2 })]);
  const list = { innerHTML: '' };
  app.elements['#list'] = list;
  const rows = () => [...list.innerHTML.matchAll(/class="row( done)?" data-a="open" data-id="([^"]+)"/g)].map(match => `${match[2]}${match[1] ? '*' : ''}`);
  app.run('renderApp()');
  app.click({ a: 'done', id: 'b' });
  assert.deepStrictEqual(rows(), ['a', 'b*', 'c']);
  app.click({ a: 'view', id: 'prio' });
  app.click({ a: 'view', id: 'tree' });
  assert.deepStrictEqual(rows(), ['a', 'c']);
  app.click({ a: 'fd' });
  assert.deepStrictEqual(rows(), ['a', 'c', 'b*']);
});
test('Heute-Liste: abgehakte und mit Nein beantwortete Items bleiben an ihrem Platz', () => {
  const app = appWith([
    makeItem('a', { intervalDays: 1, completionDates: ['2026-11-25'] }),
    makeItem('b', { order: 1, trackerType: 'bool', intervalDays: 1, completionDates: ['2026-11-25'] }),
    makeItem('c', { order: 2, intervalDays: 1, completionDates: ['2026-11-25'] }),
  ]);
  const panel = { innerHTML: '' };
  app.elements['#pn'] = panel;
  const rows = () => [...panel.innerHTML.matchAll(/class="row([^"]*)" data-a="open" data-id="([^"]+)"/g)].map(match => `${match[2]}${match[1].trim() ? ':' + match[1].trim() : ''}`);
  app.click({ a: 'todo' });
  assert.deepStrictEqual(rows(), ['a', 'b', 'c']);
  app.click({ a: 'done', id: 'a' });
  app.click({ a: 'done', id: 'b' });
  app.click({ a: 'done', id: 'b' });
  assert.deepStrictEqual(rows(), ['a:done', 'b:skipped', 'c']);
  app.click({ a: 'close' });
  app.click({ a: 'todo' });
  assert.deepStrictEqual(rows(), ['c', 'a:done']);
});
test('Heute-Liste: Heute-Markierung wird gelb hervorgehoben', () => {
  const app = appWith([makeItem('today', { plannedForDate: '2026-11-26' })]);
  const html = app.run('renderTodayPanel()');
  assert.ok(html.includes('class="bd today">☀︎</span>'));
});

// ---------- Überspringen ("heute nicht") ----------
test('Überspringen: Aufgabe läuft offen, erledigt, übersprungen, offen und bleibt dauerhaft übersprungen', () => {
  const app = appWith([makeItem('t')]);
  const state = () => app.json("[isCompleted(itemTree.findById('t')), isSkipped(itemTree.findById('t'))]");
  app.click({ a: 'done', id: 't' });
  assert.deepStrictEqual(state(), [true, false]);
  app.click({ a: 'done', id: 't' });
  assert.deepStrictEqual(state(), [false, true]);
  app.setNow('2026-12-10T10:00:00');
  assert.deepStrictEqual(state(), [false, true]);
  app.click({ a: 'done', id: 't' });
  assert.deepStrictEqual(state(), [false, false]);
});
test('Überspringen: Wiederholungen nur für heute, übersprungene fehlen in der Heute-Liste', () => {
  const app = appWith([
    makeItem('today', { intervalDays: 1, trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: false }] }),
    makeItem('yesterday', { order: 1, intervalDays: 1, trackerEntries: [{ timestamp: '2026-11-25T08:00:00.000Z', value: false }] }),
    makeItem('once', { order: 2, skippedOn: '2026-11-20', plannedForDate: '2026-11-26' }),
  ]);
  const skipped = ['today', 'yesterday', 'once'].map(id => app.run(`isSkipped(itemTree.findById('${id}'))`));
  assert.deepStrictEqual(skipped, [true, false, true]);
  assert.deepStrictEqual(app.json('todayAgenda.openItems().map(item => item.id)'), ['yesterday']);
});
test('Überspringen: Wiederholung wechselt offen, erledigt, übersprungen und räumt die Erledigung ab', () => {
  const app = appWith([makeItem('r', { intervalDays: 2, completionDates: ['2026-11-20'] })]);
  const state = () => app.json("[itemTree.findById('r').completionDates, isSkipped(itemTree.findById('r'))]");
  app.click({ a: 'done', id: 'r' });
  assert.deepStrictEqual(state(), [['2026-11-20', '2026-11-26'], false]);
  app.click({ a: 'done', id: 'r' });
  assert.deepStrictEqual(state(), [['2026-11-20'], true]);
  app.click({ a: 'done', id: 'r' });
  assert.deepStrictEqual(state(), [['2026-11-20'], false]);
});
test('Überspringen: Zahl-Tracker mit Nein, Rückgängig und Eintrag hebt das Überspringen auf', () => {
  const app = appWith([makeItem('n', { trackerType: 'num', plannedForDate: '2026-11-26' })]);
  const skipped = () => app.run("isSkipped(itemTree.findById('n'))");
  app.click({ a: 'qe', id: 'n' });
  app.click({ a: 'skip' });
  assert.deepStrictEqual([skipped(), app.json('todayAgenda.openItems().length'), app.run('uiState.quickEntryItemId')], [true, 0, null]);
  app.click({ a: 'unskip', id: 'n' });
  assert.deepStrictEqual([skipped(), app.json('todayAgenda.openItems().length')], [false, 1]);
  app.click({ a: 'skip' });
  app.run("uiState.quickEntryItemId = 'n'");
  app.elements['#qv'] = { value: '5' };
  app.click({ a: 'qsave' });
  assert.deepStrictEqual([skipped(), app.run("isCompleted(itemTree.findById('n'))")], [false, true]);
});
test('Überspringen: übersprungene Items verschwinden wie erledigte und erscheinen mit "Erledigte anzeigen"', () => {
  const app = appWith([makeItem('a'), makeItem('b', { order: 1, skippedOn: '2026-11-26' })]);
  const list = { innerHTML: '' };
  app.elements['#list'] = list;
  const rows = () => [...list.innerHTML.matchAll(/class="row([^"]*)" data-a="open" data-id="([^"]+)"/g)].map(match => `${match[2]}${match[1].trim() ? ':' + match[1].trim() : ''}`);
  app.run('renderApp()');
  assert.deepStrictEqual(rows(), ['a']);
  app.click({ a: 'fd' });
  assert.deepStrictEqual(rows(), ['a', 'b:skipped']);
});

test('Pause: noch nie erledigte Intervall-Aufgabe wartet nicht, auch nicht bei Score unter 1', () => {
  const app = appWith([makeItem('new', { intervalDays: 4, createdAt: '2026-11-26T08:00:00.000Z' })]);
  assert.strictEqual(app.run("pauseRules.pauseOf(itemTree.findById('new'))"), '');
  assert.ok(app.run("scheduleOf(itemTree.findById('new')).pressure()") < 1);
  const list = { innerHTML: '' };
  app.elements['#list'] = list;
  app.run('renderApp()');
  assert.ok(list.innerHTML.includes('data-id="new"'));
});

// ---------- Erledigungen, Heute-Regeln ----------
test('Erledigungen: eigener Abschnitt nur für Wiederholungen, Datum wählen trägt sofort ein', () => {
  const app = appWith([makeItem('r', { intervalDays: 3, completionDates: ['2026-11-20'] }), makeItem('plain', { order: 1 })]);
  const sheetHtml = id => { const panel = { innerHTML: '' }; app.elements['#pn'] = panel; app.click({ a: 'open', id }); return panel.innerHTML; };
  assert.ok(sheetHtml('r').includes('data-id="comp"') && !sheetHtml('r').includes('data-a="addc"'));
  app.click({ a: 'close' });
  assert.ok(!sheetHtml('plain').includes('data-id="comp"'));
  app.click({ a: 'close' });
  app.click({ a: 'open', id: 'r' });
  app.fire('change', { target: { dataset: { f: 'completionDate' }, value: '2026-11-24' } });
  app.fire('change', { target: { dataset: { f: 'completionDate' }, value: '2026-12-30' } });
  assert.deepStrictEqual(app.json("itemTree.findById('r').completionDates"), ['2026-11-20', '2026-11-24']);
});
test('Heute: Postponed gewinnt gegen Fälligkeit, in Ansicht und Liste, mit "Pausierte anzeigen" sichtbar', () => {
  const app = appWith([
    makeItem('paused', { dueDate: '2026-11-25', postponedUntil: '2026-12-01' }),
    makeItem('open', { order: 1, dueDate: '2026-11-25' }),
  ]);
  const list = { innerHTML: '' };
  app.elements['#list'] = list;
  const shown = () => [...list.innerHTML.matchAll(/data-a="open" data-id="([^"]+)"/g)].map(match => match[1]);
  app.click({ a: 'view', id: 'day' });
  assert.deepStrictEqual(shown(), ['open']);
  assert.deepStrictEqual(app.json('todayAgenda.openItems().map(item => item.id)'), ['open']);
  app.click({ a: 'fp' });
  assert.deepStrictEqual(shown(), ['paused', 'open']);
});
test('Heute-Liste: Intervall-Aufgaben mit hohem Score erscheinen nicht automatisch', () => {
  const app = appWith([
    makeItem('overdueScore', { intervalDays: 3, completionDates: ['2026-11-01'] }),
    makeItem('withDue', { order: 1, intervalDays: 3, completionDates: ['2026-11-01'], dueDate: '2026-11-26' }),
  ]);
  assert.deepStrictEqual(app.json('todayAgenda.openItems().map(item => item.id)'), ['withDue']);
});

// ---------- Sortieren ----------
test('Sortieren: Ziel aus den Positionen der Geschwister', () => {
  const app = appWith([]);
  const rows = [{ id: 'a', top: 100, height: 40 }, { id: 'b', top: 140, height: 40 }, { id: 'c', top: 180, height: 40 }];
  const target = y => app.json(`findDropTarget(${JSON.stringify(rows)}, ${y})`);
  assert.deepStrictEqual(target(50), { referenceId: 'a', placeAfter: false });
  assert.deepStrictEqual(target(135), { referenceId: 'a', placeAfter: true });
  assert.deepStrictEqual(target(145), { referenceId: 'b', placeAfter: false });
  assert.deepStrictEqual(target(500), { referenceId: 'c', placeAfter: true });
  assert.strictEqual(app.run('findDropTarget([], 10)'), null);
});
test('Sortieren: Befehl setzt vor oder hinter ein Geschwister, ausgeblendete bleiben, andere Ebenen werden abgelehnt', () => {
  const app = appWith([makeItem('a'), makeItem('b', { order: 1 }), makeItem('c', { order: 2 }), makeItem('d', { order: 3 }), makeItem('kid', { parentId: 'a' })]);
  const order = () => app.json('itemTree.childrenOf(null).map(item => item.id)');
  assert.strictEqual(app.run("commands.placeNextToSibling('d', 'b', false)"), true);
  assert.deepStrictEqual(order(), ['a', 'd', 'b', 'c']);
  app.run("commands.placeNextToSibling('a', 'c', true)");
  assert.deepStrictEqual(order(), ['d', 'b', 'c', 'a']);
  assert.strictEqual(app.run("commands.placeNextToSibling('kid', 'b', false)"), false);
  assert.strictEqual(app.run("commands.placeNextToSibling('b', 'b', false)"), false);
  assert.deepStrictEqual(app.json("itemTree.childrenOf(null).map(item => item.order)"), [0, 1, 2, 3]);
});
test('Sortieren: Modus zeigt Ziehgriffe nur im Baum und lässt sich umschalten', () => {
  const app = appWith([makeItem('a')]);
  const html = () => app.run("renderItemRow(RowLayouts.tree, itemTree.findById('a'))");
  assert.ok(!html().includes('class="dh"'));
  app.click({ a: 'togglesort' });
  assert.ok(html().includes('class="dh"'));
  assert.strictEqual(app.run('uiState.isSortMode'), true);
  app.click({ a: 'togglesort' });
  assert.ok(!html().includes('class="dh"'));
});

// ---------- Rauchtest Darstellung ----------
test('Darstellung: alle Item-Arten rendern ohne Fehler', () => {
  const app = appWith([
    makeItem('task'), makeItem('cat', { kind: 'category' }), makeItem('interval', { intervalDays: 3, completionDates: ['2026-11-20'] }),
    makeItem('weekly', { weeklyTarget: 3, completionDates: ['2026-11-24'] }), makeItem('num', { trackerType: 'num', trackerTarget: 70, trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: 71 }] }),
    makeItem('enum', { trackerType: 'enum', trackerOptions: 'a, b' }), makeItem('bool', { trackerType: 'bool' }), makeItem('paused', { postponedUntil: '2026-12-01' }),
    makeItem('child', { parentId: 'task', plannedForDate: '2026-11-26', note: 'Notiz' }),
  ]);
  ['task', 'cat', 'interval', 'weekly', 'num', 'enum', 'bool', 'paused', 'child'].forEach(id => {
    app.run(`uiState.editedItemId = '${id}'; uiState.openSectionsFor = '${id}'; uiState.openSections = {note:1,due:1,rep:1,comp:1,trk:1,post:1,mv:1,sub:1,more:1,typ:1}; uiState.sheetMode = 'item'; renderSheet()`);
  });
  ['tree', 'prio', 'day'].forEach(view => app.run(`uiState.editedItemId = null; uiState.sheetMode = ''; uiState.activeView = '${view}'; renderApp()`));
  assert.ok(app.run('renderTodayPanel()').includes('weekly'));
});

console.log(`${passed} bestanden, ${failed} fehlgeschlagen`);
process.exit(failed ? 1 : 0);
