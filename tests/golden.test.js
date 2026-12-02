// Golden-Master-Test: hält die erzeugte Oberfläche (HTML) für feste Beispieldaten fest.
// Aufruf: node golden.test.js <html-datei> [--update]   (--update schreibt golden.json neu)
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { createApp, makeItem } = require('./harness');

const goldenPath = path.join(__dirname, 'golden.json');
const ALL_SECTIONS = '{note:1,due:1,rep:1,comp:1,trk:1,post:1,mv:1,sub:1,more:1,typ:1}';

const sampleItems = () => [
  makeItem('health', { title: 'Gesundheit', kind: 'category' }),
  makeItem('weight', { title: 'Gewicht', parentId: 'health', trackerType: 'num', trackerTarget: 70, trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: 71.5 }, { timestamp: '2026-11-25T08:00:00.000Z', value: 72 }] }),
  makeItem('mood', { title: 'Stimmung', parentId: 'health', order: 1, trackerType: 'enum', trackerOptions: 'gut, mittel, schlecht' }),
  makeItem('diary', { title: 'Tagebuch', parentId: 'health', order: 2, trackerType: 'text', note: 'Abends schreiben' }),
  makeItem('home', { title: 'Haushalt', order: 1 }),
  makeItem('trash', { title: 'Müll', parentId: 'home', intervalDays: 3, completionDates: ['2026-11-20'] }),
  makeItem('windows', { title: 'Fenster', parentId: 'home', order: 1, weeklyTarget: 3, completionDates: ['2026-11-24'] }),
  makeItem('daily', { title: 'Vitamine', parentId: 'home', order: 2, intervalDays: 1, completionDates: ['2026-11-25'] }),
  makeItem('paused', { title: 'Pausiert', parentId: 'home', order: 3, postponedUntil: '2026-12-05' }),
  makeItem('overdue', { title: 'Überfällig', parentId: 'home', order: 4, dueDate: '2026-11-24' }),
  makeItem('sun', { title: 'Für heute', parentId: 'home', order: 5, plannedForDate: '2026-11-26' }),
  makeItem('finished', { title: 'Fertig', parentId: 'home', order: 6, completed: true }),
  makeItem('yesno', { title: 'Ja oder Nein', parentId: 'home', order: 7, trackerType: 'bool' }),
  makeItem('closed', { title: 'Eingeklappt', order: 2, collapsed: true }),
  makeItem('hidden', { title: 'Versteckt', parentId: 'closed' }),
];


const sampleItemsB = () => [
  makeItem('b-yes', { title: 'Ja', trackerType: 'bool', trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: true }] }),
  makeItem('b-no', { title: 'Nein', order: 1, trackerType: 'bool', trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: false }] }),
  makeItem('b-empty', { title: 'Leer', order: 2, trackerType: 'bool' }),
  makeItem('b-daily', { title: 'Daily Ja', order: 3, trackerType: 'bool', intervalDays: 1, completionDates: ['2026-11-26'], trackerEntries: [{ timestamp: '2026-11-26T08:00:00.000Z', value: true }] }),
  makeItem('b-waiting', { title: 'Wartet', order: 4, intervalDays: 5, completionDates: ['2026-11-25'] }),
  makeItem('b-waiting-child', { title: 'Kind', parentId: 'b-waiting' }),
  makeItem('b-due', { title: 'Fällig', order: 5, intervalDays: 3, completionDates: ['2026-11-20'] }),
  makeItem('b-fresh', { title: 'Neu', order: 6, intervalDays: 4 }),
  makeItem('b-done-today', { title: 'Heute erledigt', order: 7, intervalDays: 4, completionDates: ['2026-11-26'] }),
  makeItem('c-skip-task', { title: 'Übersprungen Aufgabe', order: 8, skippedOn: '2026-11-26' }),
  makeItem('c-skip-num', { title: 'Übersprungen Zahl', order: 9, trackerType: 'num', skippedOn: '2026-11-26' }),
  makeItem('c-skip-old', { title: 'Gestern übersprungen', order: 10, intervalDays: 1, skippedOn: '2026-11-25' }),
  makeItem('c-num-open', { title: 'Zahl offen', order: 11, trackerType: 'num' }),
];

function capture() {
  const app = createApp();
  const panel = { innerHTML: '' };
  const list = { innerHTML: '' };
  const bar = { innerHTML: '' };
  Object.assign(app.elements, { '#pn': panel, '#list': list, '#pk': bar });
  app.setItems(sampleItems());
  const snapshots = {};
  const renderState = (name, setup) => {
    app.run(`uiState.editedItemId = null; uiState.sheetMode = ''; uiState.isSortMode = false; uiState.quickEntryItemId = null; uiState.createAsCategory = false; uiState.zoomStack = []; ${setup}; renderApp()`);
    snapshots[`${name}:list`] = list.innerHTML;
    snapshots[`${name}:bar`] = bar.innerHTML;
  };
  ['tree', 'prio', 'day', 'history'].forEach(view => {
    renderState(`${view}`, `uiState.activeView = '${view}'; uiState.showPaused = false; uiState.showCompleted = false`);
    renderState(`${view}-all`, `uiState.activeView = '${view}'; uiState.showPaused = true; uiState.showCompleted = true`);
  });
  renderState('zoom', "uiState.activeView = 'tree'; uiState.showPaused = true; uiState.showCompleted = true; uiState.zoomStack = ['home']");
  renderState('quick-num', "uiState.activeView = 'tree'; uiState.showPaused = true; uiState.showCompleted = true; uiState.quickEntryItemId = 'weight'");
  renderState('quick-enum', "uiState.activeView = 'tree'; uiState.showPaused = true; uiState.showCompleted = true; uiState.quickEntryItemId = 'mood'");
  renderState('new-category', "uiState.activeView = 'tree'; uiState.createAsCategory = true");

  renderState('sort-mode', "uiState.activeView = 'tree'; uiState.showPaused = true; uiState.showCompleted = true; uiState.isSortMode = true");
  const openPanel = (name, setup) => {
    app.run(`uiState.zoomStack = []; ${setup}; renderSheet()`);
    snapshots[name] = panel.innerHTML;
  };
  openPanel('todo-panel', "uiState.editedItemId = null; uiState.sheetMode = 'todo'");
  openPanel('todo-panel-quick', "uiState.editedItemId = null; uiState.sheetMode = 'todo'; uiState.quickEntryItemId = 'mood'");
  openPanel('backup-json', "uiState.editedItemId = null; uiState.sheetMode = 'backup'; uiState.showCsv = false; uiState.importConfirmed = false");
  openPanel('backup-csv', "uiState.editedItemId = null; uiState.sheetMode = 'backup'; uiState.showCsv = true");
  sampleItems().forEach(item => {
    openPanel(`sheet-open:${item.id}`, `uiState.quickEntryItemId = null; uiState.editedItemId = '${item.id}'; uiState.openSectionsFor = '${item.id}'; uiState.openSections = ${ALL_SECTIONS}; uiState.sheetMode = 'item'`);
    openPanel(`sheet-closed:${item.id}`, `uiState.editedItemId = '${item.id}'; uiState.openSectionsFor = null; uiState.openSections = {}; uiState.sheetMode = 'item'`);
  });
  openPanel('sheet-delete-confirm', "uiState.editedItemId = 'home'; uiState.openSectionsFor = 'home'; uiState.openSections = {more:1}; uiState.deleteConfirmationId = 'home'; uiState.sheetMode = 'item'");
  app.setItems(sampleItemsB());
  const renderB = (name, setup) => {
    app.run(`uiState.editedItemId = null; uiState.sheetMode = ''; uiState.isSortMode = false; uiState.zoomStack = []; uiState.keepInPlaceIds = new Set(); ${setup}; renderApp()`);
    snapshots[`b-${name}:list`] = list.innerHTML;
  };
  renderB('tree', "uiState.activeView = 'tree'; uiState.showPaused = false; uiState.showCompleted = false");
  renderB('tree-all', "uiState.activeView = 'tree'; uiState.showPaused = true; uiState.showCompleted = true");
  renderB('tree-kept', "uiState.activeView = 'tree'; uiState.showPaused = false; uiState.showCompleted = false; uiState.keepInPlaceIds = new Set(['b-yes', 'b-no'])");
  renderB('prio', "uiState.activeView = 'prio'; uiState.showPaused = true; uiState.showCompleted = true");
  renderB('day', "uiState.activeView = 'day'");
  openPanel('b-todo-panel', "uiState.editedItemId = null; uiState.sheetMode = 'todo'; uiState.todayPanelOrder = []; uiState.keepInPlaceIds = new Set()");
  openPanel('b-todo-panel-kept', "uiState.editedItemId = null; uiState.sheetMode = 'todo'; uiState.todayPanelOrder = ['b-empty', 'b-no', 'b-due']; uiState.keepInPlaceIds = new Set(['b-no', 'b-yes'])");
  openPanel('b-sheet-waiting', "uiState.sheetMode = 'item'; uiState.editedItemId = 'b-waiting'; uiState.openSectionsFor = 'b-waiting'; uiState.openSections = {post:1}");
  return snapshots;
}

const current = capture();
assert.deepStrictEqual(capture(), current, 'Die Ausgabe ist nicht deterministisch');

if (process.argv.includes('--update')) {
  fs.writeFileSync(goldenPath, JSON.stringify(current, null, 1));
  console.log(`Golden Master geschrieben: ${Object.keys(current).length} Ausschnitte`);
  process.exit(0);
}
const golden = JSON.parse(fs.readFileSync(goldenPath, 'utf8'));
const differing = Object.keys({ ...golden, ...current }).filter(key => golden[key] !== current[key]);
if (differing.length) {
  const key = differing[0];
  const expected = golden[key] || '';
  const actual = current[key] || '';
  let at = 0;
  while (at < expected.length && expected[at] === actual[at]) at++;
  console.log(`${differing.length} von ${Object.keys(golden).length} Ausschnitten weichen ab, z. B. "${key}" ab Zeichen ${at}:`);
  console.log(`  erwartet: ${JSON.stringify(expected.slice(Math.max(0, at - 40), at + 80))}`);
  console.log(`  aktuell : ${JSON.stringify(actual.slice(Math.max(0, at - 40), at + 80))}`);
  process.exit(1);
}
console.log(`Golden Master: ${Object.keys(golden).length} Ausschnitte identisch`);
