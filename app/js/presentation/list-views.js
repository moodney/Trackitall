/* ==================== PRESENTATION: Ansichten ==================== */
import { $, escapeHtml, itemStore, uiState } from '../core/state.js';
import { clock } from '../domain/date.js';
import { itemTree, Postponement } from '../domain/tree.js';
import {
  completionDatesOf, countCompletionsInWeek, isClosed, isCompleted, scheduleOf, WeekCalendar,
} from '../domain/schedules.js';
import { pauseRules, todayAgenda } from '../domain/agenda.js';
import { renderItemRow, RowLayouts } from './rows.js';

const isKeptInPlace = item => uiState.keepInPlaceIds.has(item.id);
const sinksToBottom = item => isClosed(item) && !isKeptInPlace(item);
const isVisibleByFilters = item =>
  (!isClosed(item) || uiState.showCompleted || isKeptInPlace(item)) && (!pauseRules.pauseOf(item) || uiState.showPaused);

function renderTreeRows(parentId, depth, onlyId) {
  let html = '';
  const siblings = itemTree.childrenOf(parentId).filter(child => !onlyId || child.id === onlyId);
  for (const item of [...siblings.filter(item => !sinksToBottom(item)), ...siblings.filter(sinksToBottom)]) {
    if (!onlyId && !isVisibleByFilters(item)) continue;
    const visibleChildren = itemTree.childrenOf(item.id).filter(isVisibleByFilters);
    html += renderItemRow(RowLayouts.tree, item, { depth, hasVisibleChildren: visibleChildren.length > 0 });
    if (visibleChildren.length && (!item.collapsed || onlyId)) html += renderTreeRows(item.id, depth + 1);
  }
  return html;
}

function renderScoreView() {
  const pressureOf = item => scheduleOf(item).pressure();
  return itemStore.items
    .filter(item => scheduleOf(item).isRecurring && (item.intervalDays > 1 || item.weeklyTarget > 0) && isVisibleByFilters(item))
    .sort((a, b) => Number(sinksToBottom(a)) - Number(sinksToBottom(b)) || pressureOf(b) - pressureOf(a))
    .map(item => renderItemRow(RowLayouts.scoreList, item))
    .join('');
}

function renderPlannedDayView() {
  const treeOrder = itemTree.depthFirstIds();
  const items = itemStore.items.filter(item => todayAgenda.isScheduledForToday(item) && (uiState.showPaused || !pauseRules.pauseOf(item)))
    .sort((a, b) => Number(sinksToBottom(a)) - Number(sinksToBottom(b)) || treeOrder.indexOf(a.id) - treeOrder.indexOf(b.id));
  if (!items.length) return '';
  const header = `<div class="em" style="padding:2px 4px 10px">${items.filter(isCompleted).length} von ${items.length} erledigt</div>`;
  return header + items.map(item => renderItemRow(RowLayouts.plannedDay, item)).join('');
}

function renderHistoryView() {
  const date = uiState.historyDate || clock.todayIsoDate();
  const items = itemStore.items.filter(item => completionDatesOf(item).includes(date));
  const rows = items.map(item => renderItemRow(RowLayouts.history, item)).join('');
  const summary = `${items.length} ${items.length === 1 ? 'Erledigung' : 'Erledigungen'}`;
  return `<label>Erledigt am<input id="history-date" type="date" value="${date}" max="${clock.todayIsoDate()}"></label><div class="em" style="padding:2px 4px">${summary}</div>${rows || '<p class="em">An diesem Tag wurden keine Erledigungen erfasst.</p>'}`;
}

function renderTodayPanel() {
  const open = todayAgenda.openItems();
  const completed = todayAgenda.completedItems();
  const keptItems = [...uiState.keepInPlaceIds].map(id => itemTree.findById(id)).filter(Boolean);
  const byId = new Map([...open, ...keptItems].map(item => [item.id, item]));
  const orderedIds = [
    ...uiState.todayPanelOrder.filter(id => byId.has(id)),
    ...[...byId.keys()].filter(id => !uiState.todayPanelOrder.includes(id)),
  ];
  const openSection = orderedIds.map(id => byId.get(id));
  const completedSection = completed.filter(item => !isKeptInPlace(item));
  const header = `<div class="hd"><b>Heute: ${completed.length} von ${open.length + completed.length} erledigt</b><button class="bt p" data-a="close">Fertig</button></div>`;
  const openRows = openSection.length
    ? openSection.map(item => renderItemRow(RowLayouts.todayOpen, item)).join('')
    : '<p class="em">Für heute ist nichts mehr offen.</p>';
  const completedRows = completedSection.length
    ? `<div class="em" style="padding:12px 4px 4px">Erledigt</div>${completedSection.map(item => renderItemRow(RowLayouts.todayDone, item)).join('')}`
    : '';
  return header + openRows + completedRows;
}

function renderBreadcrumb(node) {
  const titles = [];
  for (let current = node; current; current = itemTree.parentOf(current)) titles.unshift(escapeHtml(current.title));
  return `<div class="bc"><button class="bt" data-a="zup">‹ Zurück</button><span class="bcp">${titles.join(' › ')}</span></div>`;
}
function updateTodayBadge() {
  const openCount = todayAgenda.openItems().length;
  const badge = $('#td');
  if (!badge) return;
  badge.textContent = `\u2691\ufe0e ${openCount}`;
  badge.classList.toggle('hot', openCount > 0);
}
function currentAddTarget() {
  return currentZoomedItem();
}

function currentZoomedItem() {
  uiState.zoomStack = uiState.zoomStack.filter(id => itemTree.findById(id));
  const zoomedId = uiState.activeView === 'tree' ? uiState.zoomStack[uiState.zoomStack.length - 1] : null;
  return zoomedId ? itemTree.findById(zoomedId) : null;
}

export {
  isKeptInPlace, sinksToBottom, isVisibleByFilters, renderTreeRows, renderScoreView,
  renderPlannedDayView, renderHistoryView, renderTodayPanel, renderBreadcrumb, updateTodayBadge,
  currentAddTarget, currentZoomedItem,
};
