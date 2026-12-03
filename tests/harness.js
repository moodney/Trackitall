// Gemeinsame Test-Umgebung: lädt das Skript der HTML-Datei in eine VM mit Attrappen für DOM und Speicher.
process.env.TZ = 'Europe/Berlin';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RealDate = Date;
const THURSDAY = '2026-11-26T10:00:00';
const htmlPath = process.argv[2];
const moduleFiles = [
  'js/core/state.js',
  'js/domain/date.js',
  'js/domain/tree.js',
  'js/domain/schedules.js',
  'js/domain/agenda.js',
  'js/infrastructure/storage.js',
  'js/application/commands.js',
  'js/presentation/tracker-fields.js',
  'js/presentation/rows.js',
  'js/presentation/statistics.js',
  'js/application/history.js',
  'js/presentation/list-views.js',
  'js/presentation/sheet-view.js',
  'js/presentation/app-view.js',
  'js/application/preferences.js',
  'js/application/actions.js',
  'js/application/swipe.js',
  'js/application/gestures.js',
  'js/application/events.js',
  'js/main.js',
];

function createApp(nowLocalIso = THURSDAY, initialStorage = {}) {
  const scripts = moduleFiles.map(file => fs.readFileSync(path.resolve(path.dirname(htmlPath), file), 'utf8')
    .replace(/^import\b[\s\S]*?;\s*$/gm, '')
    .replace(/^export\s*\{[\s\S]*?\};\s*$/gm, '')
    .replace(/^export\s+(?=(?:class|function|const|let|var)\s)/gm, ''));
  const storage = new Map(Object.entries(initialStorage));
  const elements = {};
  const handlers = {};
  const domStub = () => new Proxy(function () {}, {
    get: (_, key) => (key === Symbol.toPrimitive ? () => '' : key === 'value' ? '' : key === 'dataset' ? {} : domStub()),
    set: () => true,
    apply: () => domStub(),
    construct: () => domStub(),
  });
  const context = vm.createContext({
    __now: new RealDate(nowLocalIso).getTime(), console, setTimeout, clearTimeout,
    localStorage: { getItem: key => (storage.has(key) ? storage.get(key) : null), setItem: (key, value) => storage.set(key, String(value)) },
    location: { hash: '' }, history: { back() {} }, innerHeight: 800, scrollTo() {}, addEventListener() {},
    document: {
      querySelector: selector => elements[selector] || domStub(),
      querySelectorAll: () => domStub(),
      documentElement: domStub(),
      addEventListener: (type, handler) => (handlers[type] = handlers[type] || []).push(handler),
    },
  });
  context.window = context;
  context.Date = class extends RealDate {
    constructor(...args) { if (args.length) super(...args); else super(context.__now); }
    static now() { return context.__now; }
  };
  vm.runInContext(scripts.join('\n'), context);
  const run = code => vm.runInContext(code, context);
  return {
    context, elements, storage, run,
    json: expression => JSON.parse(run(`JSON.stringify(${expression})`)),
    item: id => JSON.parse(run(`JSON.stringify(itemTree.findById(${JSON.stringify(id)}))`)),
    setNow: nowLocalIso => { context.__now = new RealDate(nowLocalIso).getTime(); },
    setItems: items => { context.__items = items; run('itemStore.items = __items'); },
    click: dataset => handlers.click.forEach(handler => handler({ target: { id: '', closest: () => ({ dataset }) } })),
    fire: (type, event) => handlers[type].forEach(handler => handler(event)),
  };
}

const makeItem = (id, extra = {}) => ({
  id, title: id, parentId: null, kind: 'task', order: 0, note: '', dueDate: '', completed: false, postponedUntil: '', collapsed: false,
  trackerType: extra.kind === 'category' ? '' : 'bool',
  createdAt: '2026-11-01T08:00:00.000Z', modifiedAt: '2026-11-01T08:00:00.000Z', ...extra,
});
const appWith = (items, nowLocalIso) => { const app = createApp(nowLocalIso); app.setItems(items); return app; };
module.exports = { createApp, makeItem, appWith, THURSDAY };
