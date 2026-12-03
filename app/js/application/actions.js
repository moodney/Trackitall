/* ==================== PRESENTATION: Aktionen und Eingaben ====================
   Jede Aktion ist ein Eintrag in actionHandlers. Ein Handler ändert Zustand über
   Commands und meldet zurück, was neu gezeichnet werden soll. */
import { $, itemStore, uiState } from '../core/state.js';
import { addDays, clock } from '../domain/date.js';
import { itemTree, ItemKind, isCategory } from '../domain/tree.js';
import { isClosed } from '../domain/schedules.js';
import { todayAgenda } from '../domain/agenda.js';
import { commands } from './commands.js';
import { historyNavigator } from './history.js';
import { backupService } from '../infrastructure/storage.js';
import { saveViewPreferences } from './preferences.js';
import { currentAddTarget } from '../presentation/list-views.js';
import { expandableItemsInScope, renderApp } from '../presentation/app-view.js';
import { renderSheet } from '../presentation/sheet-view.js';

const Refresh = Object.freeze({ NONE: 'none', FULL: 'full', SHEET: 'sheet' });

function applyRefresh(refresh) {
  if (refresh === Refresh.FULL) renderApp();
  else if (refresh === Refresh.SHEET) renderSheet();
}
function openItemSheet(id) {
  uiState.resetSwipeMenu();
  if (uiState.sheetMode === 'todo') uiState.resetViewScope();
  if (uiState.sheetMode !== 'item') uiState.sheetSnapshot = JSON.stringify(itemStore.items);
  uiState.editedItemId = id;
  uiState.sheetMode = 'item';
  uiState.deleteConfirmationId = null;
}
function closeSheet() {
  uiState.resetSwipeMenu();
  if (uiState.sheetMode === 'todo') uiState.resetViewScope();
  const item = uiState.editedItemId && itemTree.findById(uiState.editedItemId);
  if (item && !item.title.trim()) commands.setTitle(item.id, 'Ohne Titel');
  uiState.resetSheet();
  historyNavigator.markSheetClosed();
  renderApp();
}
function zoomInto(id) {
  if (uiState.zoomStack[uiState.zoomStack.length - 1] !== id) {
    uiState.zoomStack.push(id);
    historyNavigator.markZoomDepth(uiState.zoomStack.length);
  }
  uiState.resetViewScope();
}
function zoomOut() {
  uiState.zoomStack.pop();
  uiState.resetViewScope();
  historyNavigator.stepBackFromZoom();
}
function copyBackupText() {
  const textarea = $('#bk');
  textarea.select();
  const showManualHint = () => { $('#msg').textContent = 'Text ist markiert, bitte manuell kopieren.'; };
  try {
    navigator.clipboard.writeText(textarea.value).then(() => { $('#msg').textContent = 'Kopiert.'; }, showManualHint);
  } catch (error) {
    showManualHint();
  }
}
function importBackupText(context) {
  if (!uiState.importConfirmed) {
    const backupText = $('#bk').value;
    uiState.importConfirmed = true;
    context.afterRender = () => { $('#bk').value = backupText; };
    return Refresh.SHEET;
  }
  try {
    commands.replaceAll(backupService.parseJson($('#bk').value));
    closeSheet();
  } catch (error) {
    uiState.importConfirmed = false;
    renderSheet();
    $('#msg').textContent = 'Import fehlgeschlagen: kein gültiges Backup.';
  }
  return Refresh.NONE;
}

/* Beantwortete Items (erledigt oder Nein) bleiben in dieser Ansicht an ihrem Platz, bis man die Ansicht wechselt. */
function keepAnsweredItemsInPlace(itemIds) {
  itemIds.map(id => itemTree.findById(id)).filter(Boolean).forEach(item => {
    if (isClosed(item)) uiState.keepInPlaceIds.add(item.id);
  });
}

function openSwipeMenu(id, mode) {
  const item = itemTree.findById(id);
  if (!item || (mode === 'due' && isCategory(item))) return false;
  uiState.quickEntryItemId = null;
  uiState.swipeMenuItemId = id;
  uiState.swipeMenuMode = mode;
  uiState.swipeMenuDate = mode === 'postpone'
    ? (item.postponedUntil > clock.todayIsoDate() ? item.postponedUntil : '')
    : item.dueDate || '';
  return true;
}

const withItem = handler => context => (context.item ? handler(context) : Refresh.NONE);
const focusAfterRender = (context, selector) => { context.afterRender = () => $(selector).focus(); };
const toggleFilter = field => () => { uiState[field] = !uiState[field]; saveViewPreferences(); return Refresh.FULL; };

const actionHandlers = {
  view: ({ id }) => {
    uiState.resetSwipeMenu();
    uiState.activeView = id;
    uiState.resetViewScope();
    saveViewPreferences();
    return Refresh.FULL;
  },
  'statistics-range': ({ id }) => {
    const range = Number(id);
    if (![7, 30, 90].includes(range)) return Refresh.NONE;
    uiState.statisticsRangeDays = range;
    return Refresh.FULL;
  },
  'statistics-mode': ({ id }) => {
    if (!['tasks', 'tracking'].includes(id)) return Refresh.NONE;
    uiState.statisticsMode = id;
    return Refresh.FULL;
  },
  'swipe-offset': ({ id, dataset }) => {
    if (uiState.swipeMenuItemId !== id || !itemTree.findById(id)) return Refresh.NONE;
    const days = Number(dataset.days);
    if (![1, 7, 30].includes(days)) return Refresh.NONE;
    uiState.swipeMenuDate = addDays(days, uiState.swipeMenuDate || clock.todayIsoDate());
    return Refresh.FULL;
  },
  'swipe-apply': ({ id }) => {
    if (uiState.swipeMenuItemId !== id || !uiState.swipeMenuDate || !itemTree.findById(id)) return Refresh.NONE;
    if (uiState.swipeMenuMode === 'postpone') commands.setPostponeUntil(id, uiState.swipeMenuDate);
    else commands.setDueDate(id, uiState.swipeMenuDate);
    uiState.resetSwipeMenu();
    return Refresh.FULL;
  },
  'swipe-cancel': () => { uiState.resetSwipeMenu(); return Refresh.FULL; },
  fp: toggleFilter('showPaused'),
  fd: toggleFilter('showCompleted'),
  todo: () => {
    uiState.resetSwipeMenu();
    uiState.todayPanelOrder = todayAgenda.openItems().map(item => item.id);
    uiState.resetViewScope();
    uiState.sheetMode = 'todo';
    return Refresh.FULL;
  },
  sec: ({ id }) => { uiState.openSections = uiState.openSections || {}; uiState.openSections[id] = !uiState.openSections[id]; return Refresh.SHEET; },
  open: ({ id }) => { openItemSheet(id); return Refresh.FULL; },
  close: () => { closeSheet(); return Refresh.NONE; },
  cancel: () => {
    if (uiState.sheetSnapshot !== null) commands.replaceAll(JSON.parse(uiState.sheetSnapshot));
    closeSheet();
    return Refresh.NONE;
  },
  togglesort: () => { uiState.isSortMode = !uiState.isSortMode; return Refresh.FULL; },
  toggleall: () => {
    const nodes = expandableItemsInScope();
    commands.setCollapsed(nodes.map(node => node.id), !nodes.some(node => node.collapsed));
    return Refresh.FULL;
  },
  zoom: context => { zoomInto(context.id); context.afterRender = () => { $('#sc').scrollTop = 0; }; return Refresh.FULL; },
  zup: () => { zoomOut(); return Refresh.FULL; },
  nc: context => { uiState.createAsCategory = !uiState.createAsCategory; focusAfterRender(context, '#pi'); return Refresh.FULL; },

  tog: ({ id }) => { commands.toggleCollapsed(id); return Refresh.FULL; },
  sun: ({ id }) => { commands.togglePlannedForToday(id); return Refresh.FULL; },
  done: ({ id }) => {
    const answeredIds = [id, ...itemTree.descendantIdsOf(id)];
    if (itemTree.findById(id).trackerType === 'bool') commands.cycleYesNo(id);
    else commands.cycleDoneState(id);
    keepAnsweredItemsInPlace(answeredIds);
    return Refresh.FULL;
  },

  qe: context => { uiState.quickEntryItemId = uiState.quickEntryItemId === context.id ? null : context.id; focusAfterRender(context, '#qv'); return Refresh.FULL; },
  qcancel: () => { uiState.quickEntryItemId = null; return Refresh.FULL; },
  skip: () => {
    const itemId = uiState.quickEntryItemId;
    if (!itemId) return Refresh.NONE;
    commands.skipToday(itemId);
    keepAnsweredItemsInPlace([itemId]);
    uiState.quickEntryItemId = null;
    return Refresh.FULL;
  },
  unskip: ({ id }) => { commands.clearSkip(id); return Refresh.FULL; },
  qsave: () => {
    const input = $('#qv');
    const itemId = uiState.quickEntryItemId;
    if (!itemId || !input || !commands.recordEntry(itemId, input.value)) return Refresh.NONE;
    keepAnsweredItemsInPlace([itemId]);
    uiState.quickEntryItemId = null;
    return Refresh.FULL;
  },
  rmq: ({ id, dataset }) => (commands.removeEntry(id, dataset.t) ? Refresh.FULL : Refresh.NONE),

  addpick: context => {
    const parent = currentAddTarget();
    const input = $('#pi');
    const created = commands.createItem(input.value, parent ? parent.id : null, uiState.createAsCategory ? ItemKind.CATEGORY : ItemKind.TASK);
    if (!created) return Refresh.NONE;
    uiState.createAsCategory = false;
    if (parent) commands.expand(parent.id);
    input.value = '';
    focusAfterRender(context, '#pi');
    return Refresh.FULL;
  },
  addsub: withItem(context => {
    const created = commands.createItem($('#sub').value, context.item.id);
    if (!created) return Refresh.NONE;
    commands.expand(context.item.id);
    focusAfterRender(context, '#sub');
    return Refresh.FULL;
  }),
  del: withItem(({ item }) => {
    if (uiState.deleteConfirmationId !== item.id) {
      uiState.deleteConfirmationId = item.id;
      return Refresh.SHEET;
    }
    commands.deleteItem(item.id);
    closeSheet();
    return Refresh.NONE;
  }),

  cleardue: withItem(({ item }) => { commands.setDueDate(item.id, ''); return Refresh.FULL; }),
  up: withItem(({ item }) => { commands.moveWithinSiblings(item.id, -1); return Refresh.FULL; }),
  down: withItem(({ item }) => { commands.moveWithinSiblings(item.id, 1); return Refresh.FULL; }),
  settype: withItem(({ item, dataset }) => { commands.setKind(item.id, dataset.v === 'cat' ? ItemKind.CATEGORY : ItemKind.TASK); return Refresh.FULL; }),
  pp: withItem(({ item, dataset }) => { commands.postponeByDays(item.id, Number(dataset.d)); return Refresh.FULL; }),
  unpost: withItem(({ item }) => { commands.setPostponeUntil(item.id, ''); return Refresh.FULL; }),
  adde: withItem(({ item }) => (commands.recordEntry(item.id, $('#ev').value) ? Refresh.FULL : Refresh.NONE)),
  rme: withItem(({ item, dataset }) => (commands.removeEntry(item.id, dataset.t) ? Refresh.FULL : Refresh.NONE)),
  'numeric-entry-save': ({ id, dataset }) => {
    const dateInput = $(`#numeric-date-${dataset.index}`);
    const valueInput = $(`#numeric-value-${dataset.index}`);
    return dateInput && valueInput && commands.updateNumericEntry(id, dataset.t, valueInput.value, dateInput.value)
      ? Refresh.FULL : Refresh.NONE;
  },
  'numeric-entry-add': withItem(({ item }) => {
    const dateInput = $('#numeric-new-date');
    const valueInput = $('#numeric-new-value');
    if (dateInput && valueInput && commands.addNumericEntryOn(item.id, valueInput.value, dateInput.value)) return Refresh.FULL;
    const error = $('#numeric-new-error');
    if (error) error.textContent = 'Bitte ein gültiges Datum bis heute und einen Zahlenwert eingeben.';
    return Refresh.NONE;
  }),
  wdt: withItem(({ item, dataset }) => (commands.toggleCompletionOn(item.id, dataset.d) ? Refresh.FULL : Refresh.NONE)),
  rmc: withItem(({ item, dataset }) => { commands.removeCompletion(item.id, dataset.d); return Refresh.FULL; }),

  backup: () => { uiState.resetSwipeMenu(); uiState.sheetMode = 'backup'; uiState.importConfirmed = false; uiState.showCsv = false; return Refresh.SHEET; },
  csv: () => { uiState.showCsv = !uiState.showCsv; return Refresh.SHEET; },
  copy: () => { copyBackupText(); return Refresh.NONE; },
  imp: importBackupText,
};

function dispatchAction(name, element) {
  const handler = actionHandlers[name];
  if (!handler) return;
  if (!name.startsWith('swipe-') && uiState.swipeMenuItemId) uiState.resetSwipeMenu();
  const context = { id: element.dataset.id, dataset: element.dataset, item: uiState.editedItemId ? itemTree.findById(uiState.editedItemId) : null };
  applyRefresh(handler(context) || Refresh.NONE);
  if (context.afterRender) context.afterRender();
}

/* Eingabefelder im Bearbeiten-Fenster: "input" speichert beim Tippen, "change" nach Abschluss. */
const inputEditors = {
  title: (id, value) => commands.setTitle(id, value),
  note: (id, value) => commands.setNote(id, value),
  due: (id, value) => commands.setDueDate(id, value),
};
const changeEditors = {
  due: (id, value) => { commands.setDueDate(id, value); return Refresh.FULL; },
  iv: (id, value) => { commands.setRecurrenceInterval(id, value); return Refresh.FULL; },
  wk: (id, value) => { commands.setWeeklyTarget(id, value); return Refresh.FULL; },
  tk: (id, value) => { commands.setTrackerType(id, value); return Refresh.FULL; },
  tg: (id, value) => { commands.setTrackerTarget(id, value); return Refresh.FULL; },
  en: (id, value) => { commands.setTrackerOptions(id, value); return Refresh.FULL; },
  post: (id, value) => { commands.setPostponeUntil(id, value); return Refresh.FULL; },
  completionDate: (id, value) => (commands.addCompletion(id, value) ? Refresh.FULL : Refresh.NONE),
  parent: (id, value) => { commands.reparent(id, value); return Refresh.NONE; },
};
const onFieldEvent = editors => event => {
  const field = event.target.dataset && event.target.dataset.f;
  const editor = field && editors[field];
  if (!editor || !uiState.editedItemId) return;
  applyRefresh(editor(uiState.editedItemId, event.target.value, event.target.dataset) || Refresh.NONE);
};

export {
  Refresh, applyRefresh, openItemSheet, closeSheet, zoomInto, zoomOut, copyBackupText,
  importBackupText, keepAnsweredItemsInPlace, openSwipeMenu, actionHandlers, dispatchAction,
  inputEditors, changeEditors, onFieldEvent,
};

/* Langes Drücken (1 Sekunde) öffnet das Bearbeiten-Fenster; Bewegen oder Loslassen bricht ab. */
