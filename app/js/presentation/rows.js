/* ==================== PRESENTATION: Zeilen ====================
   Eine Zeile besteht aus Zellen. Ein Layout legt fest, welche Zellen in welcher Reihenfolge erscheinen. */
import { escapeHtml, uiState } from '../core/state.js';
import { addDays, clock, isoDateOfTimestamp } from '../domain/date.js';
import { itemTree, Postponement, isCategory } from '../domain/tree.js';
import {
  countCompletionsInWeek, hasQuickEntryTracker, isClosed, isCompleted, isSkipped,
  scheduleOf, WeekCalendar,
} from '../domain/schedules.js';
import { pauseRules } from '../domain/agenda.js';
import { parseChoiceOptions } from './tracker-fields.js';

const formatEntryValue = value => (value === true ? 'Ja' : value === false ? 'Nein' : escapeHtml(value));
const latestEntryLabel = item => {
  const latest = (item.trackerEntries || []).reduce((best, entry) => (!best || entry.timestamp > best.timestamp ? entry : best), null);
  return latest ? formatEntryValue(latest.value) : '';
};
const formatShortDate = isoDate => `${isoDate.slice(8)}.${isoDate.slice(5, 7)}.`;
const renderBadge = (text, extraClass = '') => `<span class="bd${extraClass ? ` ${extraClass}` : ''}">${text}</span>`;

const renderSunButton = item => (isCategory(item) ? '' :
  `<button class="sn${item.plannedForDate === clock.todayIsoDate() ? ' on' : ''}" data-a="sun" data-id="${item.id}" aria-label="Für heute markieren">\u2600\ufe0e</button>`);

const renderWeekDots = item => {
  const completed = Math.min(countCompletionsInWeek(item, WeekCalendar.startOf(clock.todayIsoDate())), item.weeklyTarget);
  return renderBadge('\u25cf'.repeat(completed) + '\u25cb'.repeat(item.weeklyTarget - completed), 'dots');
};

const renderScoreBadge = context => {
  const pressure = scheduleOf(context.item).pressure();
  return renderBadge(`${pressure.toFixed(1)}\u00d7`, !context.isDone && pressure >= 1 ? 'od' : '');
};

function renderCompletionControl(item, isDone, labels = {}, isSkipped = false) {
  if (isCategory(item)) return '<span class="ck0"></span>';
  if (hasQuickEntryTracker(item)) {
    if (isSkipped && !isDone) {
      return `<button class="ck no" data-a="unskip" data-id="${item.id}" aria-label="${labels.unskip || 'Überspringen aufheben'}">✗</button>`;
    }
    return `<button class="ck qe" data-a="qe" data-id="${item.id}" aria-label="${labels.quickEntry || 'Wert eintragen'}">${isDone ? '✓' : '+'}</button>`;
  }
  const stateMark = isDone ? '✓' : isSkipped ? '✗' : '';
  return `<button class="${isSkipped && !isDone ? 'ck no' : 'ck'}" data-a="done" data-id="${item.id}" aria-label="${labels.done || 'Erledigt'}">${stateMark}</button>`;
}

function renderQuickEntryInput(item) {
  if (item.trackerType === 'enum') {
    const options = parseChoiceOptions(item);
    return `<select id="qv">${options.map(option => `<option>${escapeHtml(option)}</option>`).join('')}</select>`;
  }
  const attributes = item.trackerType === 'num' ? 'type="number" step="any" inputmode="decimal" placeholder="Wert"' : 'placeholder="Text"';
  return `<input id="qv" ${attributes}>`;
}

function renderQuickEntryRow(item, depth) {
  const indentPx = depth * 16 + 34;
  const todaysEntries = (item.trackerEntries || []).filter(entry => isoDateOfTimestamp(entry.timestamp) === clock.todayIsoDate())
    .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
  const entryRows = todaysEntries.map(entry =>
    `<div class="row" style="padding-left:${indentPx}px"><span style="flex:1">Heute: ${formatEntryValue(entry.value)}</span><button class="bt" data-a="rmq" data-id="${item.id}" data-t="${entry.timestamp}">Löschen</button></div>`).join('');
  const skipLabel = scheduleOf(item).isRecurring ? 'Heute nicht' : 'Überspringen';
  const skipButton = todaysEntries.length ? '' : `<button class="bt" data-a="skip" aria-label="${skipLabel}">${skipLabel}</button>`;
  return `${entryRows}<div class="row" style="padding-left:${indentPx}px">${renderQuickEntryInput(item)}<button class="bt p" data-a="qsave">Speichern</button>${skipButton}<button class="bt" data-a="qcancel" aria-label="Abbrechen">✕</button></div>`;
}

function describeTodayReason(item) {
  const todayIsoDate = clock.todayIsoDate();
  if (item.dueDate && item.dueDate < todayIsoDate) return 'überfällig';
  if (item.dueDate === todayIsoDate) return 'heute fällig';
  if (item.plannedForDate === todayIsoDate) return '\u2600\ufe0e';
  if (item.weeklyTarget > 0) return `${countCompletionsInWeek(item, WeekCalendar.startOf(todayIsoDate))}/${item.weeklyTarget} diese Woche`;
  return item.intervalDays > 1 ? `${scheduleOf(item).pressure().toFixed(1)}\u00d7` : 'Daily';
}

const rowCells = {
  toggle: ctx => `<button class="tg" data-a="tog" data-id="${ctx.item.id}" aria-label="Ein- oder ausklappen">${ctx.hasVisibleChildren ? (ctx.item.collapsed ? '▸' : '▾') : ''}</button>`,
  completion: ctx => renderCompletionControl(ctx.item, ctx.isDone, ctx.layout.completionLabels, ctx.isSkipped),
  title: ctx => `<span class="tt">${escapeHtml(ctx.item.title)}${ctx.layout.titleSuffix ? ctx.layout.titleSuffix(ctx) : ''}</span>`,
  recurrence: ctx => (ctx.item.weeklyTarget > 0 ? renderWeekDots(ctx.item) : ctx.isRecurring ? renderScoreBadge(ctx) : ''),
  dots: ctx => (ctx.item.weeklyTarget > 0 ? renderWeekDots(ctx.item) : ''),
  score: ctx => renderScoreBadge(ctx),
  trackerValue: ctx => (ctx.item.trackerType && latestEntryLabel(ctx.item) !== '' ? renderBadge(latestEntryLabel(ctx.item)) : ''),
  due: ctx => (ctx.item.dueDate ? renderBadge(formatShortDate(ctx.item.dueDate), ctx.item.dueDate < clock.todayIsoDate() && !ctx.isDone ? 'od' : '') : ''),
  pauseUntil: ctx => (ctx.postponement ? renderBadge(ctx.postponement === Postponement.OWN ? `bis ${formatShortDate(ctx.item.postponedUntil)}` : 'pausiert') : ''),
  pauseLabel: ctx => (ctx.postponement ? renderBadge('pausiert') : ''),
  sun: ctx => renderSunButton(ctx.item),
  sortHandle: () => (uiState.isSortMode ? '<span class="dh" aria-label="Zum Sortieren ziehen">☰</span>' : ''),
  reason: ctx => {
    const reason = describeTodayReason(ctx.item);
    const classes = [
      ctx.item.dueDate && ctx.item.dueDate < clock.todayIsoDate() ? 'od' : '',
      reason === '\u2600\ufe0e' ? 'today' : '',
    ].filter(Boolean).join(' ');
    return renderBadge(reason, classes);
  },
};

const standardRowClasses = ctx =>
  `${ctx.isDone ? ' done' : ''}${ctx.isSkipped ? ' skipped' : ''}${ctx.postponement ? ' post' : ''}${isCategory(ctx.item) ? ' cat' : ''}`;
const noteMarker = ctx => (ctx.item.note ? ' <span class="nt">≡</span>' : '');
const parentHint = ctx => {
  const parent = itemTree.parentOf(ctx.item);
  return parent ? ` <small>${escapeHtml(parent.title)}</small>` : '';
};
/* Tippen auf eine Zeile öffnet den Editor, langes Drücken (1 s) die zweite Aktion. */
const opensEditor = () => 'open';
const flatLayout = cells => ({
  cells, rowClasses: standardRowClasses, indentPx: () => 6, rowAction: opensEditor, longPressAction: opensEditor, titleSuffix: parentHint, isPanel: false,
});

const RowLayouts = {
  tree: {
    cells: ['toggle', 'completion', 'title', 'recurrence', 'trackerValue', 'due', 'pauseUntil', 'sun', 'sortHandle'],
    rowClasses: standardRowClasses, indentPx: ctx => ctx.depth * 16, titleSuffix: noteMarker, isPanel: false,
    rowAction: ctx => (isCategory(ctx.item) ? 'zoom' : 'open'),
    longPressAction: ctx => (isCategory(ctx.item) ? 'open' : 'zoom'),
  },
  scoreList: flatLayout(['completion', 'title', 'trackerValue', 'dots', 'score', 'pauseLabel', 'sun']),
  plannedDay: flatLayout(['completion', 'title', 'trackerValue', 'dots', 'pauseLabel', 'sun']),
  todayOpen: { cells: ['completion', 'title', 'reason'], rowClasses: ctx => `${ctx.isDone ? ' done' : ''}${ctx.isSkipped ? ' skipped' : ''}`, indentPx: () => 6, rowAction: opensEditor, longPressAction: opensEditor, isPanel: true },
  todayDone: {
    cells: ['completion', 'title'], rowClasses: () => ' done', indentPx: () => 6, rowAction: opensEditor, longPressAction: opensEditor, isPanel: true,
    completionLabels: { quickEntry: 'Weiteren Wert eintragen', done: 'Zurücknehmen' },
  },
  history: {
    cells: ['title'], rowClasses: () => ' done', indentPx: () => 6, rowAction: opensEditor, longPressAction: opensEditor, isPanel: false,
  },
};

function renderItemRow(layout, item, { depth = 0, hasVisibleChildren = false } = {}) {
  const context = {
    item, layout, depth, hasVisibleChildren,
    isDone: isCompleted(item), isRecurring: scheduleOf(item).isRecurring, postponement: pauseRules.pauseOf(item), isSkipped: isSkipped(item),
  };
  const cells = layout.cells.map(name => rowCells[name](context)).join('');
  const row = `<div class="row${layout.rowClasses(context)}" data-a="${layout.rowAction(context)}" data-id="${item.id}" data-long="${layout.longPressAction(context)}" style="padding-left:${layout.indentPx(context)}px">${cells}</div>`;
  const showsQuickEntry = uiState.quickEntryItemId === item.id && (layout.isPanel || uiState.sheetMode !== 'todo');
  const quickEntry = showsQuickEntry ? renderQuickEntryRow(item, depth) : '';
  const swipeMenu = uiState.swipeMenuItemId === item.id ? renderSwipeMenu(item) : '';
  return row + quickEntry + swipeMenu;
}

function renderSwipeMenu(item) {
  const isPostpone = uiState.swipeMenuMode === 'postpone';
  const dateLabel = isPostpone ? 'Pausieren bis' : 'Fällig am';
  const title = isPostpone ? 'Pausieren' : 'Fälligkeit setzen';
  const minimum = isPostpone ? ` min="${addDays(1)}"` : '';
  const offsets = [[1, '1 Tag'], [7, '1 Woche'], [30, '1 Monat']].map(([days, label]) =>
    `<button class="bt" data-a="swipe-offset" data-id="${escapeHtml(item.id)}" data-days="${days}">+${label}</button>`).join('');
  const canApply = Boolean(uiState.swipeMenuDate);
  return `<div class="swipe-menu"><b>${title}</b><label>${dateLabel}<input id="swipe-date" type="date" value="${uiState.swipeMenuDate}"${minimum}></label><div class="swipe-offsets">${offsets}</div><div class="swipe-actions"><button class="bt" data-a="swipe-cancel">Abbrechen</button><button class="bt p" data-a="swipe-apply" data-id="${escapeHtml(item.id)}"${canApply ? '' : ' disabled'}>OK</button></div></div>`;
}

export {
  formatEntryValue, formatShortDate, renderBadge, renderSunButton, renderWeekDots,
  renderScoreBadge, renderCompletionControl, renderQuickEntryInput, renderQuickEntryRow,
  describeTodayReason, rowCells, standardRowClasses, RowLayouts, renderItemRow, renderSwipeMenu,
};
