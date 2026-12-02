const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { fileURLToPath, pathToFileURL } = require('url');

const htmlPath = path.resolve(process.argv[2] || 'app/items.html');
const appDirectory = path.dirname(htmlPath);
const html = fs.readFileSync(htmlPath, 'utf8');
assert.match(html, /<script type="module" src="\.\/js\/main\.js"><\/script>/);
assert.match(html, /<link rel="icon" type="image\/svg\+xml" href="\.\/favicon\.svg">/);
assert.ok(fs.existsSync(path.join(appDirectory, 'favicon.svg')), 'Favicon fehlt');

const elements = new Map();
const element = () => new Proxy({ classList: { toggle() {} }, style: { setProperty() {} } }, {
  get: (target, key) => key in target ? target[key] : '',
  set: (target, key, value) => (target[key] = value, true),
});
const document = {
  querySelector(selector) {
    if (!elements.has(selector)) elements.set(selector, element());
    return elements.get(selector);
  },
  querySelectorAll() { return []; },
  documentElement: { style: { setProperty() {} } },
  addEventListener() {},
};
const context = vm.createContext({
  console,
  document,
  localStorage: { getItem() { return null; }, setItem() {} },
  location: { hash: '' },
  history: { back() {} },
  innerHeight: 800,
  addEventListener() {},
  scrollTo() {},
});
context.window = context;

const modules = new Map();
function loadModule(filename) {
  const absolutePath = path.resolve(filename);
  if (!modules.has(absolutePath)) {
    const source = fs.readFileSync(absolutePath, 'utf8');
    modules.set(absolutePath, new vm.SourceTextModule(source, {
      context,
      identifier: pathToFileURL(absolutePath).href,
    }));
  }
  return modules.get(absolutePath);
}

async function run() {
  const entry = loadModule(path.join(appDirectory, 'js/main.js'));
  await entry.link((specifier, referencingModule) => {
    const importer = fileURLToPath(referencingModule.identifier);
    const resolved = path.resolve(path.dirname(importer), specifier);
    assert.ok(fs.existsSync(resolved), `Modul fehlt: ${specifier} aus ${importer}`);
    return loadModule(resolved);
  });
  await entry.evaluate();
  assert.strictEqual(typeof entry.namespace.startApp, 'function');
  assert.match(elements.get('#list').innerHTML, /Noch leer/);
  console.log('ES-Modul-Graph geladen, App-Start erfolgreich');
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
