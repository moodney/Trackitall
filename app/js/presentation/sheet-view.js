/* ==================== PRESENTATION: Bearbeiten-Fenster ====================
   Das Fenster besteht aus Abschnitten. Jeder Abschnitt hat Titel, Zusammenfassung und Inhalt. */
import { $, escapeHtml, itemStore, uiState } from '../core/state.js';
import { addDays, clock, formatTimestamp, isoDateOfTimestamp } from '../domain/date.js';
import { itemTree, Postponement, isCategory } from '../domain/tree.js';
import {
  completionDatesOf, countCompletionsInWeek, lastCompletionDateOf, scheduleOf, WeekCalendar,
} from '../domain/schedules.js';
import { pauseRules } from '../domain/agenda.js';
import { backupService } from '../infrastructure/storage.js';
import { historyNavigator } from '../application/history.js';
import { TRACKER_TYPES, TRACKER_TYPE_LABELS, parseChoiceOptions } from './tracker-fields.js';
import { formatEntryValue, formatShortDate, renderBadge } from './rows.js';
import { renderTodayPanel } from './list-views.js';

const shortDateOrEmpty = isoDate => (isoDate ? formatShortDate(isoDate) : '');
const truncateText = (text, maxLength) => `${escapeHtml(text.slice(0, maxLength))}${text.length > maxLength ? '…' : ''}`;

function renderParentOptions(parentId, depth, excludedId, selectedId) {
  return itemTree.childrenOf(parentId).filter(item => item.id !== excludedId).map(item =>
    `<option value="${item.id}"${item.id === selectedId ? ' selected' : ''}>${'\u2007\u2007'.repeat(depth)}${escapeHtml(item.title)}</option>${renderParentOptions(item.id, depth + 1, excludedId, selectedId)}`).join('');
}

function renderWeeklyProgress(item) {
  const todayIsoDate = clock.todayIsoDate();
  const weekStart = WeekCalendar.startOf(todayIsoDate);
  const completed = new Set(item.completionDates || []);
  const dayButtons = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((label, index) => {
    const date = addDays(index, weekStart);
    const classes = `wd${completed.has(date) ? ' x' : ''}${date === todayIsoDate ? ' td' : ''}`;
    return `<button class="${classes}" data-a="wdt" data-d="${date}"${date > todayIsoDate ? ' disabled' : ''}>${label}</button>`;
  }).join('');
  const weekResults = [1, 2, 3, 4, 5, 6, 7, 8].map(weeksAgo => {
    const start = addDays(-7 * weeksAgo, weekStart);
    const end = addDays(7, start);
    const count = [...completed].filter(date => date >= start && date < end).length;
    return renderBadge(`${formatShortDate(start)} ${count}/${item.weeklyTarget}`, count >= item.weeklyTarget ? 'ok' : 'od');
  }).join('');
  return `<div class="cl"><small>Diese Woche: ${countCompletionsInWeek(item, weekStart)} von ${item.weeklyTarget}</small><div class="wk">${dayButtons}</div><small>Letzte 8 Wochen (Wochenstart, Ergebnis)</small><div class="wh">${weekResults}</div></div>`;
}

function renderIntervalHistory(item) {
  const dates = completionDatesOf(item).slice().sort().reverse().slice(0, 8);
  const rows = dates.map(date =>
    `<div class="ln"><span>${date.slice(8)}.${date.slice(5, 7)}.${date.slice(0, 4)}</span><button class="bt" data-a="rmc" data-d="${date}">Entfernen</button></div>`).join('');
  return `<div class="cl"><small>Score ${scheduleOf(item).pressure().toFixed(2)}, letzte Erledigung ${lastCompletionDateOf(item)}</small>${rows}</div>`;
}

function renderNumericEntryHistory(item) {
  const entries = (item.trackerEntries || []).slice()
    .sort((first, second) => second.timestamp.localeCompare(first.timestamp));
  const history = entries.length
    ? `<small>Vergangene Zahlenwerte</small>${entries.map((entry, index) =>
      `<div class="numeric-history-entry"><label>Datum<input id="numeric-date-${index}" type="date" max="${clock.todayIsoDate()}" value="${isoDateOfTimestamp(entry.timestamp)}"></label><label>Wert<input id="numeric-value-${index}" type="number" step="any" value="${escapeHtml(entry.value)}"></label><div class="ln"><button class="bt p" data-a="numeric-entry-save" data-id="${escapeHtml(item.id)}" data-index="${index}" data-t="${escapeHtml(entry.timestamp)}">Speichern</button><button class="bt" data-a="rme" data-id="${escapeHtml(item.id)}" data-t="${escapeHtml(entry.timestamp)}">Löschen</button></div></div>`).join('')}`
    : '';
  return `<div class="cl"><div class="numeric-history-entry"><label>Datum<input id="numeric-new-date" type="date" max="${clock.todayIsoDate()}" required></label><label>Wert<input id="numeric-new-value" type="number" step="any" required></label><button class="bt p" data-a="numeric-entry-add">Nachtragen</button></div><small id="numeric-new-error"></small>${history}</div>`;
}

/* Datum wählen und bestätigen trägt die Erledigung sofort ein. */
const renderCompletionDateField = item =>
  `<label>Erledigung nachtragen (Datum wählen)<input type="date" data-f="completionDate" max="${clock.todayIsoDate()}"></label>`;

const renderCompletionsBody = ({ item }) =>
  `${item.weeklyTarget > 0 ? renderWeeklyProgress(item) : ''}${item.intervalDays > 0 && item.trackerType !== 'num' ? renderIntervalHistory(item) : ''}${item.trackerType === 'num' ? renderNumericEntryHistory(item) : ''}${hasRecurrence(item) ? renderCompletionDateField(item) : ''}`;

function describeCompletions(item) {
  if (item.weeklyTarget > 0) return `${countCompletionsInWeek(item, WeekCalendar.startOf(clock.todayIsoDate()))}/${item.weeklyTarget} diese Woche`;
  return completionDatesOf(item).length ? `zuletzt ${formatShortDate(lastCompletionDateOf(item))}` : '';
}

function renderTrackerEntryInput(item) {
  if (item.trackerType === 'num') return '<input id="ev" type="number" step="any" inputmode="decimal" placeholder="Wert">';
  if (item.trackerType === 'text') return '<input id="ev" placeholder="Text">';
  if (item.trackerType === 'enum') return `<select id="ev">${parseChoiceOptions(item).map(option => `<option>${escapeHtml(option)}</option>`).join('')}</select>`;
  return '<select id="ev"><option value="true">Ja</option><option value="false">Nein</option></select>';
}

function renderTrackerEntries(item) {
  const entries = item.trackerEntries || [];
  const latestEntries = entries.slice().sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1)).slice(0, 10);
  const targetText = item.trackerType === 'num' && item.trackerTarget != null ? `, Ziel ${item.trackerTarget}` : '';
  const rows = latestEntries.map(entry =>
    `<div class="ln"><span>${formatTimestamp(entry.timestamp)}: ${formatEntryValue(entry.value)}</span><button class="bt" data-a="rme" data-t="${entry.timestamp}">Entfernen</button></div>`).join('');
  return `<div class="cl"><small>${entries.length} Einträge${targetText}</small><span class="ln">${renderTrackerEntryInput(item)}<button class="bt p" data-a="adde">Eintrag speichern</button></span>${rows}</div>`;
}

function describeRecurrence(item) {
  if (item.weeklyTarget > 0) return `${item.weeklyTarget}\u00d7 pro Woche`;
  if (item.intervalDays > 0) return item.intervalDays === 1 ? 'täglich' : `alle ${item.intervalDays} Tage`;
  return '';
}

const renderKindBody = ({ item }) =>
  `<div class="ln"><button class="bt${isCategory(item) ? '' : ' p'}" data-a="settype" data-v="">Aufgabe</button><button class="bt${isCategory(item) ? ' p' : ''}" data-a="settype" data-v="cat">Kategorie</button></div><small>Eine Kategorie dient nur der Ordnung: kein Häkchen, keine Fälligkeit, Wiederholung oder Tracking. Beim Wechsel werden diese Einstellungen zurückgesetzt.</small>`;
const isNotCategory = item => !isCategory(item);
const hasRecurrence = item => !isCategory(item) && scheduleOf(item).isRecurring;

const renderRecurrenceBody = ({ item }) =>
  `<label>Alle X Tage (1 = Daily, leer = einmalig)<input type="number" min="1" inputmode="numeric" data-f="iv" value="${item.intervalDays || ''}"></label><label>Oder: Ziel pro Woche (1 bis 7)<input type="number" min="1" max="7" inputmode="numeric" data-f="wk" value="${item.weeklyTarget || ''}"></label>`;
const renderTrackingBody = ({ item }) => {
  const typeOptions = TRACKER_TYPES.map(([value, label]) => `<option value="${value}"${item.trackerType === value ? ' selected' : ''}>${label}</option>`).join('');
  const targetField = item.trackerType === 'num' ? `<label>Zielwert (optional)<input type="number" step="any" data-f="tg" value="${item.trackerTarget == null ? '' : item.trackerTarget}"></label>` : '';
  const optionsField = item.trackerType === 'enum' ? `<label>Optionen, mit Komma getrennt<input data-f="en" value="${escapeHtml(item.trackerOptions || '')}"></label>` : '';
  return `<label>Typ<select data-f="tk"><option value="">Kein Tracking</option>${typeOptions}</select></label>${targetField}${optionsField}${item.trackerType ? renderTrackerEntries(item) : ''}`;
};
const renderPostponeBody = ({ item, postponement }) =>
  `<label>Bis (dann erscheint es wieder)<input type="date" data-f="post" value="${item.postponedUntil || ''}" min="${addDays(1)}"></label><div class="ln"><button class="bt" data-a="pp" data-d="1">+1 Tag</button><button class="bt" data-a="pp" data-d="7">+1 Woche</button><button class="bt" data-a="pp" data-d="30">+1 Monat</button></div>${postponement === Postponement.OWN ? '<button class="bt w" data-a="unpost">Postpone aufheben</button>' : ''}${postponement === Postponement.INHERITED ? '<small>Pausiert, weil ein übergeordnetes Item postponed ist oder wartet.</small>' : ''}${postponement === Postponement.WAITING ? '<small>Wartet bis zur nächsten Fälligkeit der Wiederholung (Score unter 1).</small>' : ''}`;
const renderMoveBody = ({ item }) =>
  `<label>Übergeordnetes Item<select data-f="parent"><option value="">Oberste Ebene</option>${renderParentOptions(null, 0, item.id, item.parentId)}</select></label><div class="ln"><button class="bt" data-a="up">↑ Nach oben</button><button class="bt" data-a="down">↓ Nach unten</button></div>`;
const renderMoreBody = ({ item, descendantCount }) => {
  const deleteLabel = uiState.deleteConfirmationId === item.id ? `Wirklich löschen${descendantCount ? ` (mit ${descendantCount} Unterelementen)` : ''}` : 'Löschen';
  return `<button class="bt dn w" data-a="del">${deleteLabel}</button><small>Erstellt ${formatTimestamp(item.createdAt)}, geändert ${formatTimestamp(item.modifiedAt)}</small>`;
};

/* Reihenfolge = Reihenfolge im Fenster. Neue Abschnitte werden hier eingetragen. */
const ItemSheetSections = [
  { key: 'typ', title: 'Typ', summary: ({ item }) => (isCategory(item) ? 'Kategorie' : 'Aufgabe'), body: renderKindBody },
  { key: 'note', title: 'Notiz', summary: ({ item }) => truncateText(item.note || '', 22),
    body: ({ item }) => `<textarea data-f="note" rows="4">${escapeHtml(item.note)}</textarea>` },
  { key: 'due', title: 'Fällig', appliesTo: isNotCategory, summary: ({ item }) => shortDateOrEmpty(item.dueDate),
    body: ({ item }) => `<span class="ln"><input type="date" data-f="due" value="${item.dueDate}"><button class="bt" data-a="cleardue">Entfernen</button></span>` },
  { key: 'rep', title: 'Wiederholung', appliesTo: isNotCategory, summary: ({ item }) => describeRecurrence(item), body: renderRecurrenceBody },
  { key: 'comp', title: 'Erledigungen', appliesTo: item => hasRecurrence(item) || item.trackerType === 'num',
    summary: ({ item }) => item.trackerType === 'num' && !hasRecurrence(item) ? `${(item.trackerEntries || []).length} Zahlenwerte` : describeCompletions(item), body: renderCompletionsBody },
  { key: 'trk', title: 'Tracking', appliesTo: isNotCategory, summary: ({ item }) => TRACKER_TYPE_LABELS[item.trackerType] || '', body: renderTrackingBody },
  { key: 'post', title: 'Postpone',
    summary: ({ item, postponement }) => (postponement === Postponement.OWN ? `bis ${shortDateOrEmpty(item.postponedUntil)}` : postponement === Postponement.INHERITED ? 'geerbt' : postponement === Postponement.WAITING ? 'wartet' : ''),
    body: renderPostponeBody },
  { key: 'mv', title: 'Verschieben', summary: ({ item }) => { const parent = itemTree.parentOf(item); return parent ? escapeHtml(parent.title) : 'Oberste Ebene'; }, body: renderMoveBody },
  { key: 'sub', title: 'Unterelement hinzufügen', summary: () => '',
    body: () => '<span class="ln"><input id="sub" placeholder="Titel"><button class="bt" data-a="addsub">Hinzufügen</button></span>' },
  { key: 'more', title: 'Mehr', summary: () => '', body: renderMoreBody },
];

function renderSheetSection(section, context) {
  if (section.appliesTo && !section.appliesTo(context.item)) return '';
  const summary = section.summary(context);
  const isOpen = Boolean(uiState.openSections[section.key]);
  return `<div class="ac"><button class="ah" data-a="sec" data-id="${section.key}"><span>${section.title}</span><span class="sm">${summary ? `${summary} ` : ''}${isOpen ? '▾' : '▸'}</span></button>${isOpen ? `<div class="ab">${section.body(context)}</div>` : ''}</div>`;
}

function renderItemSheet(item) {
  if (uiState.openSectionsFor !== item.id) {
    uiState.openSections = {};
    uiState.openSectionsFor = item.id;
  }
  const context = { item, postponement: pauseRules.pauseOf(item), descendantCount: itemTree.descendantIdsOf(item.id).length };
  const isPlannedToday = item.plannedForDate === clock.todayIsoDate();
  const sunButton = isCategory(item) ? '' : `<button class="bt${isPlannedToday ? ' hot' : ''}" data-a="sun" data-id="${item.id}">\u2600\ufe0e ${isPlannedToday ? 'Heute' : 'Für heute'}</button>`;
  return [
    '<div class="hd"><b>Item</b><span class="hdb"><button class="bt" data-a="cancel">Abbrechen</button><button class="bt p" data-a="close">Fertig</button></span></div>',
    `<div class="ln"><input data-f="title" value="${escapeHtml(item.title)}" aria-label="Titel">${sunButton}</div>`,
    ...ItemSheetSections.map(section => renderSheetSection(section, context)),
  ].filter(html => html !== '').join('\n');
}

function renderBackupPanel() {
  const text = uiState.showCsv ? backupService.exportTrackingCsv(itemStore.items) : backupService.exportJson(itemStore.items);
  const importButton = uiState.showCsv ? '' : `<button class="bt dn w" data-a="imp">${uiState.importConfirmed ? 'Wirklich ersetzen' : 'Importieren'}</button>`;
  return `<div class="hd"><b>Backup und Import</b><button class="bt" data-a="close">Fertig</button></div><small>Kopiere den Text und speichere ihn an einem sicheren Ort. Ein Import ersetzt alle aktuellen Daten.</small><textarea id="bk" rows="8">${escapeHtml(text)}</textarea><div class="ln"><button class="bt" data-a="copy">Kopieren</button><button class="bt" data-a="csv">${uiState.showCsv ? 'Backup-Ansicht' : 'Tracking als CSV'}</button></div>${importButton}<small id="msg"></small>`;
}

/* Wählt den Inhalt des Fensters nach uiState.sheetMode und zeigt oder versteckt es. */
function renderSheetContent() {
  if (uiState.sheetMode === 'todo') return renderTodayPanel();
  if (uiState.sheetMode === 'backup') return renderBackupPanel();
  const item = uiState.editedItemId && itemTree.findById(uiState.editedItemId);
  return item ? renderItemSheet(item) : null;
}
function renderSheet() {
  const overlay = $('#ov');
  const panel = $('#pn');
  const content = renderSheetContent();
  if (content === null) {
    overlay.hidden = true;
    panel.innerHTML = '';
    return;
  }
  overlay.hidden = false;
  historyNavigator.markSheetOpen();
  panel.innerHTML = content;
}

export {
  renderParentOptions, renderWeeklyProgress, renderIntervalHistory, renderCompletionDateField,
  renderCompletionsBody, describeCompletions, renderTrackerEntryInput, renderTrackerEntries,
  describeRecurrence, renderKindBody, renderRecurrenceBody, renderTrackingBody,
  renderPostponeBody, renderMoveBody, renderMoreBody, ItemSheetSections,
  renderSheetSection, renderItemSheet, renderBackupPanel, renderSheetContent, renderSheet,
};
