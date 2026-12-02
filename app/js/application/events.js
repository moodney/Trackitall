import { uiState } from '../core/state.js';
import { historyNavigator } from './history.js';
import { dispatchAction, closeSheet, inputEditors, changeEditors, onFieldEvent } from './actions.js';
import { longPress, dragSorter, ENTER_KEY_ACTIONS } from './gestures.js';
import { renderApp } from '../presentation/app-view.js';
import { clock } from '../domain/date.js';

function bindEvents() {
addEventListener('hashchange', () => {
  const place = historyNavigator.describePlace();
  const isSheetOpen = uiState.editedItemId || uiState.sheetMode === 'backup' || uiState.sheetMode === 'todo';
  if (place.kind !== 'sheet' && isSheetOpen) closeSheet();
  if (place.kind === 'zoom') {
    if (place.depth < uiState.zoomStack.length) {
      uiState.zoomStack.length = place.depth;
      uiState.resetViewScope();
      renderApp();
    }
  } else if (place.kind !== 'sheet' && uiState.zoomStack.length) {
    uiState.zoomStack = [];
    uiState.resetViewScope();
    renderApp();
  }
});
document.addEventListener('pointerdown', event => {
  longPress.reset();
  dragSorter.reset();
  const dragHandle = event.target.closest('.dh');
  if (dragHandle) {
    dragSorter.begin(event, dragHandle);
    return;
  }
  const rowElement = event.target.closest('.row[data-long]');
  const startsOnControl = event.target.closest('button, input, select, textarea');
  if (rowElement && !startsOnControl) longPress.begin(event, () => dispatchAction(rowElement.dataset.long, rowElement));
});
document.addEventListener('pointermove', event => { longPress.move(event); dragSorter.move(event); });
document.addEventListener('pointerup', () => dragSorter.finish());
document.addEventListener('pointercancel', () => dragSorter.reset());
['pointerup', 'pointercancel'].forEach(type => document.addEventListener(type, () => longPress.cancel()));
document.addEventListener('contextmenu', event => { if (event.target.closest('.row[data-long]')) event.preventDefault(); });
document.addEventListener('click', event => {
  const wasLongPress = longPress.consumeClick();
  const wasDrag = dragSorter.consumeClick();
  if (wasLongPress || wasDrag) return;
  if (event.target.id === 'ov') { closeSheet(); return; }
  const element = event.target.closest('[data-a]');
  if (element) dispatchAction(element.dataset.a, element);
});
document.addEventListener('input', onFieldEvent(inputEditors));
document.addEventListener('change', onFieldEvent(changeEditors));
document.addEventListener('change', event => {
  if (event.target.id !== 'history-date') return;
  uiState.historyDate = event.target.value || clock.todayIsoDate();
  renderApp();
});
document.addEventListener('keydown', event => {
  const action = event.key === 'Enter' && ENTER_KEY_ACTIONS[event.target.id];
  if (action) dispatchAction(action, { dataset: {} });
});
}

export { bindEvents };
