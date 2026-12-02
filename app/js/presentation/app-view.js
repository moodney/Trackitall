/* ==================== PRESENTATION: Hauptbildschirm ==================== */
import { $, escapeHtml, itemStore, uiState } from '../core/state.js';
import { itemTree } from '../domain/tree.js';
import { currentAddTarget, currentZoomedItem, renderBreadcrumb, renderPlannedDayView, renderScoreView, renderTreeRows, updateTodayBadge } from './list-views.js';
import { renderSheet } from './sheet-view.js';
import { renderStatisticsView } from './statistics.js';

/* Knoten mit Kindern im sichtbaren Bereich: im Fokus der fokussierte Teilbaum, sonst der ganze Baum. */
function expandableItemsInScope() {
  const zoomed = currentZoomedItem();
  const scopeIds = zoomed ? [zoomed.id, ...itemTree.descendantIdsOf(zoomed.id)] : itemTree.depthFirstIds();
  return scopeIds.map(id => itemTree.findById(id)).filter(item => itemTree.childrenOf(item.id).length > 0);
}

function renderTabHighlights() {
  const expandableItems = expandableItemsInScope();
  const isStatisticsView = uiState.activeView === 'history';
  $('#filters').hidden = isStatisticsView;
  $('#pk').hidden = isStatisticsView;
  const expandAllButton = $('#xa');
  expandAllButton.hidden = uiState.activeView !== 'tree' || expandableItems.length === 0;
  expandAllButton.textContent = expandableItems.some(item => item.collapsed) ? 'Alle auf' : 'Alle zu';
  const sortButton = $('#xs');
  sortButton.hidden = uiState.activeView !== 'tree';
  sortButton.classList.toggle('on', uiState.isSortMode);
  document.querySelectorAll('.tab').forEach(button =>
    button.classList.toggle('on', button.dataset.a === 'fp' ? uiState.showPaused : uiState.showCompleted));
  document.querySelectorAll('.tab2').forEach(button => button.classList.toggle('on', button.dataset.id === uiState.activeView));
}

function renderMainList() {
  const zoomed = currentZoomedItem();
  if (uiState.activeView === 'prio') return renderScoreView();
  if (uiState.activeView === 'day') return renderPlannedDayView();
  if (uiState.activeView === 'history') return renderStatisticsView();
  return zoomed ? renderBreadcrumb(zoomed) + renderTreeRows(zoomed.parentId, 0, zoomed.id) : renderTreeRows(null, 0);
}

function describeEmptyList() {
  if (uiState.activeView === 'day') return 'Nichts für heute markiert oder fällig. Tippe auf die Sonne an einem Item.';
  return itemStore.items.length ? 'Keine offenen Aufgaben. Alles erledigt oder pausiert.' : 'Noch leer. Lege oben dein erstes Item an.';
}

/* Eingabezeile oben: Sie zeichnet sich neu, behält aber den getippten Text. */
function renderAddBar() {
  const target = currentAddTarget();
  const typedText = $('#pi') ? $('#pi').value : '';
  const placeholder = uiState.createAsCategory ? 'Neue Kategorie'
    : target ? `Unterelement zu «${escapeHtml(target.title)}»` : 'Neues Item auf oberster Ebene';
  const categoryToggleClass = uiState.createAsCategory ? ' hot' : '';
  $('#pk').innerHTML = `<div class="in"><input id="pi" placeholder="${placeholder}"><button class="bt${categoryToggleClass}" data-a="nc" aria-label="Als Kategorie anlegen">▤</button><button class="bt p" data-a="addpick">Hinzufügen</button></div>`;
  $('#pi').value = typedText;
}

function renderApp() {
  updateTodayBadge();
  renderTabHighlights();
  $('#list').innerHTML = renderMainList() || `<p class="em">${describeEmptyList()}</p>`;
  renderAddBar();
  renderSheet();
}

export { expandableItemsInScope, renderTabHighlights, renderMainList, describeEmptyList, renderAddBar, renderApp };
