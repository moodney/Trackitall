// Gemeinsame Test-Umgebung: lädt das Skript der HTML-Datei in eine VM mit Attrappen für DOM und Speicher.
process.env.TZ = 'Europe/Berlin';
const fs = require('fs');
const vm = require('vm');

const RealDate = Date;
const THURSDAY = '2026-11-26T10:00:00';
const htmlPath = process.argv[2];

function createApp(nowLocalIso = THURSDAY, initialStorage = {}) {
  const script = fs.readFileSync(htmlPath, 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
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
  vm.runInContext(script, context);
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
  createdAt: '2026-11-01T08:00:00.000Z', modifiedAt: '2026-11-01T08:00:00.000Z', ...extra,
});
const appWith = (items, nowLocalIso) => { const app = createApp(nowLocalIso); app.setItems(items); return app; };
module.exports = { createApp, makeItem, appWith, THURSDAY };
