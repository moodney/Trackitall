/* ==================== INFRASTRUCTURE: Speicher, Schema, Backup ==================== */
import { itemStore } from '../core/state.js';
import { addDays, isoDateOfTimestamp } from '../domain/date.js';
import { ItemKind } from '../domain/tree.js';

const CURRENT_SCHEMA_VERSION = 3;
const STORAGE_KEYS = Object.freeze({
  items: 'orgapp.items.v2',
  previousItems: 'orgapp.items', // Version 1: bleibt unberührt als Sicherheitskopie
  legacyItems: 'orgapp.v1', // Version 0 (nacktes Array): bleibt unberührt als Sicherheitskopie
  viewPreferences: 'orgapp.v1.v',
});

class InvalidBackupError extends Error {}

/* Schemaversionen: 0 = nacktes Array, 1 = kurze Feldnamen, 2 = ausgeschriebene Feldnamen,
   3 = Tracking-Typ Ja/Nein als Standard für Aufgaben ohne bisherigen Tracking-Typ */
const V1_TO_V2_FIELD_NAMES = Object.freeze({
  parent: 'parentId', created: 'createdAt', modified: 'modifiedAt', due: 'dueDate', done: 'completed',
  day: 'plannedForDate', postUntil: 'postponedUntil', iv: 'intervalDays', wk: 'weeklyTarget',
  comps: 'completionDates', tk: 'trackerType', tg: 'trackerTarget', en: 'trackerOptions', ent: 'trackerEntries',
});
function migrateItemFromV1ToV2(item) {
  const migrated = { kind: item.cat ? ItemKind.CATEGORY : ItemKind.TASK };
  for (const [name, value] of Object.entries(item)) {
    if (name === 'cat') continue;
    const isEntryList = name === 'ent' && Array.isArray(value);
    migrated[V1_TO_V2_FIELD_NAMES[name] || name] = isEntryList ? value.map(entry => ({ timestamp: entry.t, value: entry.v })) : value;
  }
  return migrated;
}
function migrateItemFromV2ToV3(item) {
  if (item.kind === ItemKind.CATEGORY) return item;
  const migrated = { ...item, trackerType: item.trackerType || 'bool' };
  if (migrated.intervalDays > 0 || migrated.weeklyTarget > 0 || migrated.completed || migrated.skippedOn) return migrated;
  const entries = migrated.trackerEntries || [];
  if (migrated.trackerType === 'bool') {
    const latest = entries.slice().sort((first, second) => second.timestamp.localeCompare(first.timestamp))[0];
    if (latest && latest.value === true) migrated.completed = true;
    else if (latest && latest.value === false && !Number.isNaN(new Date(latest.timestamp).getTime())) {
      migrated.skippedOn = isoDateOfTimestamp(latest.timestamp);
    }
  } else if (['num', 'text', 'enum'].includes(migrated.trackerType) && entries.length) {
    migrated.completed = true;
  }
  return migrated;
}
const createMigrations = () => [
  {
    fromVersion: 0,
    toVersion: 1,
    migrate: items => items.map(({ postponed, ...item }) =>
      (postponed && !item.postUntil ? { ...item, postUntil: addDays(1) } : item)),
  },
  { fromVersion: 1, toVersion: 2, migrate: items => items.map(migrateItemFromV1ToV2) },
  { fromVersion: 2, toVersion: 3, migrate: items => items.map(migrateItemFromV2ToV3) },
];

class SchemaMigrator {
  constructor(migrations, currentVersion) {
    this.migrations = migrations;
    this.currentVersion = currentVersion;
  }
  detectVersion(payload) {
    return Array.isArray(payload) ? 0 : payload && payload.schemaVersion;
  }
  migrate(payload) {
    let version = this.detectVersion(payload);
    if (!Number.isInteger(version) || version < 0 || version > this.currentVersion) {
      throw new InvalidBackupError(`Unbekannte Schemaversion: ${version}`);
    }
    let items = Array.isArray(payload) ? payload : payload.items;
    if (!Array.isArray(items) || items.some(item => !item || !item.id || typeof item.title !== 'string')) {
      throw new InvalidBackupError('Items fehlen oder sind ungültig');
    }
    while (version < this.currentVersion) {
      const step = this.migrations.find(migration => migration.fromVersion === version);
      if (!step) throw new InvalidBackupError(`Keine Migration ab Version ${version}`);
      items = step.migrate(items);
      version = step.toVersion;
    }
    return { schemaVersion: version, items };
  }
}

/* Kapselt localStorage: ein gesperrter oder voller Speicher wirft keine Fehler nach außen. */
class SafeStorage {
  constructor(storage) {
    this.storage = storage;
  }
  read(key) {
    try { return this.storage ? this.storage.getItem(key) : null; } catch (error) { return null; }
  }
  write(key, value) {
    try { if (this.storage) this.storage.setItem(key, value); } catch (error) { /* wie bisher still ignorieren */ }
  }
}

class LocalStorageItemRepository {
  constructor(safeStorage, migrator) {
    this.safeStorage = safeStorage;
    this.migrator = migrator;
  }
  load() {
    const readableKeys = [STORAGE_KEYS.items, STORAGE_KEYS.previousItems, STORAGE_KEYS.legacyItems];
    const sourceKey = readableKeys.find(key => this.safeStorage.read(key) !== null);
    if (!sourceKey) return [];
    const raw = this.safeStorage.read(sourceKey);
    try {
      return this.migrator.migrate(JSON.parse(raw)).items;
    } catch (error) {
      this.safeStorage.write(`${sourceKey}.corrupt`, raw); // unlesbare Daten nicht überschreiben, sondern aufheben
      return [];
    }
  }
  save(items) {
    this.safeStorage.write(STORAGE_KEYS.items, JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, items }));
  }
}

class LocalStorageViewPreferences {
  constructor(safeStorage) {
    this.safeStorage = safeStorage;
  }
  /* Gespeichertes Format (sp, sd, view) bleibt unverändert, damit vorhandene Einstellungen weiter gelten. */
  load() {
    const defaults = { showPaused: false, showCompleted: false, activeView: 'tree' };
    try {
      const stored = JSON.parse(this.safeStorage.read(STORAGE_KEYS.viewPreferences) || '{}');
      const activeView = stored.view && stored.view !== 'daily' ? stored.view : defaults.activeView;
      return { showPaused: Boolean(stored.sp), showCompleted: Boolean(stored.sd), activeView };
    } catch (error) {
      return defaults;
    }
  }
  save(preferences) {
    const stored = { sp: preferences.showPaused, sd: preferences.showCompleted, view: preferences.activeView };
    this.safeStorage.write(STORAGE_KEYS.viewPreferences, JSON.stringify(stored));
  }
}

class BackupService {
  constructor(migrator) {
    this.migrator = migrator;
  }
  exportJson(items) {
    return JSON.stringify({ schemaVersion: CURRENT_SCHEMA_VERSION, items });
  }
  parseJson(text) {
    return this.migrator.migrate(JSON.parse(text)).items;
  }
  exportTrackingCsv(items) {
    const byId = new Map(items.map(item => [item.id, item]));
    const quote = value => `"${String(value).replace(/"/g, '""')}"`;
    const pathOf = item => {
      const titles = [];
      for (let node = item; node; node = byId.get(node.parentId)) titles.unshift(node.title);
      return titles.join(' / ');
    };
    const rows = ['pfad,titel,typ,zeitstempel,wert'];
    items.filter(item => item.trackerType).forEach(item => {
      (item.trackerEntries || []).slice().sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1)).forEach(entry => {
        rows.push([quote(pathOf(item)), quote(item.title), item.trackerType, entry.timestamp, quote(entry.value)].join(','));
      });
    });
    return rows.join('\n');
  }
}

const safeStorage = new SafeStorage((() => { try { return localStorage; } catch (error) { return null; } })());
const schemaMigrator = new SchemaMigrator(createMigrations(), CURRENT_SCHEMA_VERSION);
const itemRepository = new LocalStorageItemRepository(safeStorage, schemaMigrator);
const viewPreferences = new LocalStorageViewPreferences(safeStorage);
const backupService = new BackupService(schemaMigrator);
itemStore.subscribe(items => itemRepository.save(items));

export {
  CURRENT_SCHEMA_VERSION, STORAGE_KEYS, InvalidBackupError, V1_TO_V2_FIELD_NAMES,
  migrateItemFromV1ToV2, migrateItemFromV2ToV3, createMigrations, SchemaMigrator, SafeStorage,
  LocalStorageItemRepository, LocalStorageViewPreferences, BackupService,
  safeStorage, schemaMigrator, itemRepository, viewPreferences, backupService,
};
