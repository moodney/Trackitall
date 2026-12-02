/* ==================== APPLICATION: Zustand ====================
   ItemStore hält die Daten und meldet Änderungen (Observer).
   UiState hält flüchtigen Anzeigezustand, der nie gespeichert wird. */
class ItemStore {
  constructor() {
    this.items = [];
    this.listeners = [];
  }
  subscribe(listener) {
    this.listeners.push(listener);
  }
  notifyChanged() {
    this.listeners.forEach(listener => listener(this.items));
  }
}

class UiState {
  constructor() {
    this.activeView = 'tree';       // 'tree', 'prio', 'day' oder 'history'
    this.statisticsMode = 'tasks';  // 'tasks' oder 'numbers'
    this.statisticsRangeDays = 30;  // Zeitraum für den Zahlenvergleich
    this.statisticsTrackerId = '';  // ausgewählter Zahlen-Tracker
    this.swipeMenuItemId = null;    // Item mit offenem Wisch-Menü
    this.swipeMenuMode = '';        // 'postpone' oder 'due'
    this.swipeMenuDate = '';        // noch nicht bestätigtes Datum
    this.showPaused = false;        // pausierte Items anzeigen
    this.showCompleted = false;     // erledigte Items anzeigen
    this.zoomStack = [];            // IDs der fokussierten Knoten, zuletzt = aktuell
    this.createAsCategory = false;  // nächstes Item als Kategorie anlegen
    this.quickEntryItemId = null;   // Item mit geöffneter Direkteingabe
    this.editedItemId = null;       // Item im Bearbeiten-Fenster
    this.sheetMode = '';            // offenes Fenster: '', 'item', 'todo' oder 'backup'
    this.openSections = {};         // offene Abschnitte im Bearbeiten-Fenster
    this.openSectionsFor = null;    // Item, zu dem openSections gehört
    this.deleteConfirmationId = null; // Item mit Löschbestätigung
    this.importConfirmed = false;   // Import-Bestätigung
    this.showCsv = false;           // Backup-Fenster zeigt CSV statt JSON
    this.sheetSnapshot = null;      // Stand aller Items beim Öffnen des Bearbeiten-Fensters (für Abbrechen)
    this.isSortMode = false;        // Sortier-Modus: Ziehgriffe an den Zeilen
    this.keepInPlaceIds = new Set(); // beantwortete Items bleiben in dieser Ansicht an ihrem Platz
    this.todayPanelOrder = [];      // Reihenfolge der Heute-Liste beim Öffnen
  }
  resetViewScope() {
    this.keepInPlaceIds = new Set();
  }
  resetSwipeMenu() {
    this.swipeMenuItemId = null;
    this.swipeMenuMode = '';
    this.swipeMenuDate = '';
  }
  resetSheet() {
    this.editedItemId = null;
    this.sheetMode = '';
    this.deleteConfirmationId = null;
    this.importConfirmed = false;
    this.showCsv = false;
    this.sheetSnapshot = null;
    this.quickEntryItemId = null;
    this.openSectionsFor = null;
  }
}
const itemStore = new ItemStore();
const uiState = new UiState();
const $=s=>document.querySelector(s);
const escapeHtml = value => String(value == null ? '' : value)
  .replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]));
const createId = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36);

export { ItemStore, UiState, itemStore, uiState, $, escapeHtml, createId };
