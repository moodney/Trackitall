import { $ } from '../core/state.js';
import { itemTree } from '../domain/tree.js';
import { commands } from './commands.js';
import { dispatchAction } from './actions.js';
import { renderApp } from '../presentation/app-view.js';

class LongPressDetector {
  constructor(delayMs, moveTolerancePx) {
    this.delayMs = delayMs;
    this.moveTolerancePx = moveTolerancePx;
    this.timer = null;
    this.firedLongPress = false;
    this.startX = 0;
    this.startY = 0;
  }
  begin(event, onLongPress) {
    this.reset();
    this.startX = event.clientX;
    this.startY = event.clientY;
    this.timer = setTimeout(() => { this.firedLongPress = true; onLongPress(); }, this.delayMs);
  }
  move(event) {
    if (this.timer && Math.hypot(event.clientX - this.startX, event.clientY - this.startY) > this.moveTolerancePx) this.cancel();
  }
  cancel() {
    clearTimeout(this.timer);
    this.timer = null;
  }
  reset() {
    this.cancel();
    this.firedLongPress = false;
  }
  consumeClick() {
    const wasLongPress = this.firedLongPress;
    this.firedLongPress = false;
    return wasLongPress;
  }
}
const longPress = new LongPressDetector(1000, 10);

/* Sortieren per Ziehen: Aus den Zeilen der Geschwister ergibt sich, neben welchem Geschwister das Item landet. */
function findDropTarget(siblingRows, pointerY) {
  for (let index = 0; index < siblingRows.length; index++) {
    const row = siblingRows[index];
    const nextTop = index + 1 < siblingRows.length ? siblingRows[index + 1].top : Infinity;
    if (pointerY < nextTop) return { referenceId: row.id, placeAfter: pointerY >= row.top + row.height / 2 };
  }
  return null;
}

class DragSorter {
  constructor(measureSiblingRows, scrollElement, onDrop) {
    this.measureSiblingRows = measureSiblingRows;
    this.scrollElement = scrollElement;
    this.onDrop = onDrop;
    this.row = null;
    this.target = null;
    this.startY = 0;
    this.suppressNextClick = false;
  }
  begin(event, handle) {
    this.reset();
    this.row = handle.closest('.row[data-id]');
    if (!this.row) return;
    this.startY = event.clientY;
    this.suppressNextClick = true;
    try { handle.setPointerCapture(event.pointerId); } catch (error) { /* ohne Pointer Capture weiter */ }
    this.row.classList.add('dragging');
  }
  move(event) {
    if (!this.row) return;
    this.scrollNearEdges(event.clientY);
    this.row.style.transform = `translateY(${event.clientY - this.startY}px)`;
    this.clearIndicator();
    this.target = findDropTarget(this.measureSiblingRows(this.row.dataset.id), event.clientY);
    const targetRow = this.target && document.querySelector(`#list .row[data-id="${this.target.referenceId}"]`);
    if (targetRow) targetRow.classList.add(this.target.placeAfter ? 'drop-after' : 'drop-before');
  }
  finish() {
    if (!this.row) return;
    const itemId = this.row.dataset.id;
    const target = this.target;
    this.cleanup();
    if (target) this.onDrop(itemId, target);
  }
  scrollNearEdges(pointerY) {
    const box = this.scrollElement.getBoundingClientRect();
    if (pointerY < box.top + 50) this.scrollElement.scrollTop -= 12;
    else if (pointerY > box.bottom - 50) this.scrollElement.scrollTop += 12;
  }
  clearIndicator() {
    document.querySelectorAll('.drop-before, .drop-after').forEach(row => row.classList.remove('drop-before', 'drop-after'));
  }
  cleanup() {
    this.clearIndicator();
    if (this.row) {
      this.row.classList.remove('dragging');
      this.row.style.transform = '';
    }
    this.row = null;
    this.target = null;
  }
  reset() {
    this.cleanup();
    this.suppressNextClick = false;
  }
  consumeClick() {
    const wasDrag = this.suppressNextClick;
    this.suppressNextClick = false;
    return wasDrag;
  }
}

const measureSiblingRows = itemId => {
  const parentId = itemTree.findById(itemId).parentId;
  return [...document.querySelectorAll('#list .row[data-id]')]
    .filter(row => row.dataset.id !== itemId && itemTree.findById(row.dataset.id).parentId === parentId)
    .map(row => { const box = row.getBoundingClientRect(); return { id: row.dataset.id, top: box.top, height: box.height }; });
};
const dragSorter = new DragSorter(measureSiblingRows, $('#sc'), (itemId, target) => {
  commands.placeNextToSibling(itemId, target.referenceId, target.placeAfter);
  renderApp();
});
const ENTER_KEY_ACTIONS = { sub: 'addsub', pi: 'addpick', qv: 'qsave' };

export { LongPressDetector, longPress, findDropTarget, DragSorter, dragSorter, ENTER_KEY_ACTIONS };
