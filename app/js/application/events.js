import { uiState } from '../core/state.js';
import { historyNavigator } from './history.js';
import { dispatchAction, closeSheet, inputEditors, changeEditors, onFieldEvent, openSwipeMenu } from './actions.js';
import { longPress, dragSorter, ENTER_KEY_ACTIONS } from './gestures.js';
import { renderApp } from '../presentation/app-view.js';
import { SwipeGestureDetector } from './swipe.js';

function bindEvents() {
const swipeGesture = new SwipeGestureDetector((itemId, mode) => {
  if (openSwipeMenu(itemId, mode)) renderApp();
});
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
  swipeGesture.cancel();
  const dragHandle = event.target.closest('.dh');
  if (dragHandle) {
    dragSorter.begin(event, dragHandle);
    return;
  }
  const rowElement = event.target.closest('.row[data-long]');
  const startsOnControl = event.target.closest('button, input, select, textarea');
  if (rowElement) {
    if (!startsOnControl) {
      longPress.begin(event, () => {
        swipeGesture.cancel();
        dispatchAction(rowElement.dataset.long, rowElement);
      });
    }
    swipeGesture.begin(event, rowElement);
    try { event.target.setPointerCapture(event.pointerId); } catch (error) { /* Browser capture is optional. */ }
  }
});
document.addEventListener('pointermove', event => { longPress.move(event); dragSorter.move(event); swipeGesture.move(event); });
document.addEventListener('pointerup', () => dragSorter.finish());
document.addEventListener('pointercancel', () => { dragSorter.reset(); swipeGesture.cancel(); });
['pointerup', 'pointercancel'].forEach(type => document.addEventListener(type, () => longPress.cancel()));
document.addEventListener('contextmenu', event => { if (event.target.closest('.row[data-long]')) event.preventDefault(); });
document.addEventListener('click', event => {
  const wasLongPress = longPress.consumeClick();
  const wasDrag = dragSorter.consumeClick();
  const wasSwipe = swipeGesture.consumeClick();
  if (wasLongPress || wasDrag || wasSwipe) return;
  if (event.target.id === 'ov') { closeSheet(); return; }
  const element = event.target.closest('[data-a]');
  if (element) dispatchAction(element.dataset.a, element);
});
document.addEventListener('input', onFieldEvent(inputEditors));
document.addEventListener('change', onFieldEvent(changeEditors));
document.addEventListener('change', event => {
  if (event.target.id === 'swipe-date') {
    uiState.swipeMenuDate = event.target.value;
    renderApp();
    return;
  }
  if (event.target.id !== 'statistics-tracker') return;
  uiState.statisticsTrackerId = event.target.value;
  renderApp();
});
document.addEventListener('keydown', event => {
  const action = event.key === 'Enter' && ENTER_KEY_ACTIONS[event.target.id];
  if (action) dispatchAction(action, { dataset: {} });
});
}

export { bindEvents };
