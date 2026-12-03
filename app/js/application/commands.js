/* ==================== APPLICATION: Befehle (Commands) ====================
   Alle Änderungen an Items laufen hier durch. Die Befehle kennen kein DOM. */
import { createId, itemStore } from '../core/state.js';
import { addDays, clock, isoDateOfTimestamp, toIsoDate } from '../domain/date.js';
import { itemTree, ItemKind } from '../domain/tree.js';
import {
  completionDatesOf, hasQuickEntryTracker, isPlainTask, latestBooleanAnswerToday, scheduleOf,
} from '../domain/schedules.js';

const INVALID_ENTRY = Object.freeze({ valid: false });

function parseEntryValue(trackerType, rawValue) {
  if (trackerType === 'num') {
    const value = parseFloat(rawValue.replace(',', '.'));
    return Number.isNaN(value) ? INVALID_ENTRY : { valid: true, value };
  }
  if (trackerType === 'bool') return { valid: true, value: rawValue === 'true' };
  return rawValue.trim() ? { valid: true, value: rawValue } : INVALID_ENTRY;
}

class ItemCommands {
  constructor(store, tree, clock) {
    this.store = store;
    this.tree = tree;
    this.clock = clock;
  }
  find(id) { return this.tree.findById(id); }
  commit(item) {
    item.modifiedAt = this.clock.now().toISOString();
    this.store.notifyChanged();
  }

  createItem(title, parentId, kind = ItemKind.TASK) {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return null;
    const siblings = this.tree.childrenOf(parentId);
    const timestamp = this.clock.now().toISOString();
    const item = {
      id: createId(), title: trimmedTitle, parentId, kind,
      order: siblings.length ? siblings[siblings.length - 1].order + 1 : 0,
      note: '', dueDate: '', completed: false, postponedUntil: '', collapsed: false, createdAt: timestamp, modifiedAt: timestamp,
      trackerType: kind === ItemKind.CATEGORY ? '' : 'bool',
    };
    this.store.items.push(item);
    this.store.notifyChanged();
    return item;
  }
  deleteItem(id) {
    const removedIds = new Set([id, ...this.tree.descendantIdsOf(id)]);
    this.store.items = this.store.items.filter(item => !removedIds.has(item.id));
    this.store.notifyChanged();
  }
  replaceAll(items) {
    this.store.items = items;
    this.store.notifyChanged();
  }

  setTitle(id, title) {
    const item = this.find(id);
    if (!item) return;
    item.title = title;
    this.store.notifyChanged();
  }
  setNote(id, note) {
    const item = this.find(id);
    if (!item) return;
    item.note = note;
    this.store.notifyChanged();
  }
  setDueDate(id, isoDate) {
    const item = this.find(id);
    item.dueDate = isoDate;
    this.commit(item);
  }
  togglePlannedForToday(id) {
    const item = this.find(id);
    const todayIsoDate = this.clock.todayIsoDate();
    item.plannedForDate = item.plannedForDate === todayIsoDate ? '' : todayIsoDate;
    this.commit(item);
  }
  toggleCollapsed(id) {
    const item = this.find(id);
    item.collapsed = !item.collapsed;
    this.store.notifyChanged();
  }
  setCollapsed(ids, collapsed) {
    ids.forEach(id => { this.find(id).collapsed = collapsed; });
    this.store.notifyChanged();
  }
  expand(id) {
    const item = this.find(id);
    item.collapsed = false;
    this.commit(item);
  }
  setKind(id, kind) {
    const item = this.find(id);
    if (kind === ItemKind.CATEGORY) {
      Object.assign(item, { kind, dueDate: '', plannedForDate: '', intervalDays: 0, weeklyTarget: 0, trackerType: '', completed: false });
    } else {
      item.kind = ItemKind.TASK;
      if (!item.trackerType) item.trackerType = 'bool';
    }
    this.commit(item);
  }

  moveWithinSiblings(id, direction) {
    const item = this.find(id);
    const siblings = this.tree.childrenOf(item.parentId);
    siblings.forEach((sibling, index) => { sibling.order = index; });
    const from = siblings.indexOf(item);
    const to = from + direction;
    if (to < 0 || to >= siblings.length) return;
    [siblings[from].order, siblings[to].order] = [siblings[to].order, siblings[from].order];
    this.commit(item);
  }
  /* Verschiebt ein Item direkt vor oder hinter ein Geschwister; ausgeblendete Geschwister behalten ihre Reihenfolge. */
  placeNextToSibling(id, referenceId, placeAfter) {
    const item = this.find(id);
    const reference = this.find(referenceId);
    if (!item || !reference || id === referenceId || reference.parentId !== item.parentId) return false;
    const siblings = this.tree.childrenOf(item.parentId).filter(sibling => sibling.id !== id);
    siblings.splice(siblings.findIndex(sibling => sibling.id === referenceId) + (placeAfter ? 1 : 0), 0, item);
    siblings.forEach((sibling, index) => { sibling.order = index; });
    this.commit(item);
    return true;
  }
  reparent(id, newParentId) {
    const item = this.find(id);
    item.parentId = newParentId || null;
    const siblings = this.tree.childrenOf(item.parentId).filter(sibling => sibling !== item);
    item.order = siblings.length ? siblings[siblings.length - 1].order + 1 : 0;
    if (item.parentId) this.find(item.parentId).collapsed = false;
    this.commit(item);
  }

  setPostponeUntil(id, isoDate) {
    const item = this.find(id);
    item.postponedUntil = isoDate;
    this.commit(item);
  }
  postponeByDays(id, dayCount) {
    const item = this.find(id);
    const stillPostponed = item.postponedUntil > this.clock.todayIsoDate();
    item.postponedUntil = addDays(dayCount, stillPostponed ? item.postponedUntil : '');
    this.commit(item);
  }

  setRecurrenceInterval(id, rawValue) {
    const item = this.find(id);
    const days = parseInt(rawValue, 10);
    item.intervalDays = days > 0 ? days : 0;
    if (item.intervalDays > 0) item.weeklyTarget = 0;
    this.commit(item);
  }
  setWeeklyTarget(id, rawValue) {
    const item = this.find(id);
    const target = Math.min(7, parseInt(rawValue, 10) || 0);
    item.weeklyTarget = target > 0 ? target : 0;
    if (item.weeklyTarget > 0) item.intervalDays = 0;
    this.commit(item);
  }
  setTrackerType(id, trackerType) {
    const item = this.find(id);
    item.trackerType = trackerType || 'bool';
    this.commit(item);
  }
  setTrackerTarget(id, rawValue) {
    const item = this.find(id);
    item.trackerTarget = rawValue === '' ? null : parseFloat(rawValue);
    this.commit(item);
  }
  setTrackerOptions(id, optionsText) {
    const item = this.find(id);
    item.trackerOptions = optionsText;
    this.commit(item);
  }

  /* Erledigen in drei Schritten: offen, erledigt, übersprungen, wieder offen. */
  cycleDoneState(id) {
    const item = this.find(id);
    const schedule = scheduleOf(item);
    if (schedule.isCompleted()) {
      this.markNotCompleted(item, schedule);
      item.skippedOn = this.clock.todayIsoDate();
      this.skipDescendants(id);
    } else if (schedule.isSkipped()) {
      item.skippedOn = '';
    } else {
      this.markCompleted(item, schedule);
      item.skippedOn = '';
    }
    this.commit(item);
  }
  markCompleted(item, schedule) {
    if (schedule.isRecurring) {
      const todayIsoDate = this.clock.todayIsoDate();
      item.completionDates = [...completionDatesOf(item).filter(date => date !== todayIsoDate), todayIsoDate];
    } else {
      item.completed = true;
      this.recordCompletionDate(item, this.clock.todayIsoDate());
      this.completeDescendants(item.id);
    }
  }
  recordCompletionDate(item, isoDate) {
    const dates = completionDatesOf(item);
    if (!dates.includes(isoDate)) item.completionDates = dates.concat(isoDate);
  }
  markNotCompleted(item, schedule) {
    if (schedule.isRecurring) {
      const todayIsoDate = this.clock.todayIsoDate();
      item.completionDates = completionDatesOf(item).filter(date => date !== todayIsoDate);
    } else {
      item.completed = false;
    }
  }
  skipDescendants(id) {
    const todayIsoDate = this.clock.todayIsoDate();
    this.tree.descendantIdsOf(id).map(childId => this.find(childId)).forEach(child => {
      if (isPlainTask(child) && !child.completed && !child.skippedOn) {
        child.skippedOn = todayIsoDate;
        child.modifiedAt = this.clock.now().toISOString();
      }
    });
  }
  skipToday(id) {
    const item = this.find(id);
    item.skippedOn = this.clock.todayIsoDate();
    this.commit(item);
  }
  clearSkip(id) {
    const item = this.find(id);
    item.skippedOn = '';
    this.commit(item);
  }
  /* Wiederholungen ersetzen die heutige Antwort; einmalige Items behalten ihren Drei-Zustands-Status. */
  cycleYesNo(id) {
    const item = this.find(id);
    const schedule = scheduleOf(item);
    const todayIsoDate = this.clock.todayIsoDate();
    const recordedAnswer = latestBooleanAnswerToday(item);
    let answer = recordedAnswer;
    if (answer === null && schedule.isRecurring) {
      if (schedule.isCompleted()) answer = true;
      else if (schedule.isSkipped()) answer = false;
    }
    if (!schedule.isRecurring) {
      if (item.completed) {
        item.completed = false;
        item.skippedOn = todayIsoDate;
        item.trackerEntries = (item.trackerEntries || []).filter(entry => isoDateOfTimestamp(entry.timestamp) !== todayIsoDate);
        this.appendEntry(item, false);
        this.skipDescendants(id);
      } else if (item.skippedOn) {
        const skippedDate = item.skippedOn;
        item.skippedOn = '';
        item.trackerEntries = (item.trackerEntries || []).filter(entry =>
          isoDateOfTimestamp(entry.timestamp) !== skippedDate || entry.value !== false);
      } else {
        item.completed = true;
        item.skippedOn = '';
        this.recordCompletionDate(item, todayIsoDate);
        this.appendEntry(item, true);
        this.completeDescendants(id);
      }
      this.commit(item);
      return;
    }
    item.trackerEntries = (item.trackerEntries || []).filter(entry => isoDateOfTimestamp(entry.timestamp) !== todayIsoDate);
    item.skippedOn = '';
    if (answer === null) this.appendEntry(item, true);
    else if (answer === true) this.appendEntry(item, false);
    if (scheduleOf(item).isRecurring) {
      const otherDates = completionDatesOf(item).filter(date => date !== todayIsoDate);
      item.completionDates = answer === null ? [...otherDates, todayIsoDate] : otherDates;
    }
    this.commit(item);
  }
  completeDescendants(id) {
    this.tree.descendantIdsOf(id).map(childId => this.find(childId)).forEach(child => {
      if (!child.completed && isPlainTask(child)) {
        child.completed = true;
        child.skippedOn = '';
        this.recordCompletionDate(child, this.clock.todayIsoDate());
        if (child.trackerType === 'bool') this.appendEntry(child, true);
        child.modifiedAt = this.clock.now().toISOString();
      }
    });
  }
  flipCompletion(item, isoDate) {
    item.completionDates = item.completionDates || [];
    const index = item.completionDates.indexOf(isoDate);
    if (index >= 0) item.completionDates.splice(index, 1);
    else item.completionDates.push(isoDate);
  }
  toggleCompletionOn(id, isoDate) {
    if (isoDate > this.clock.todayIsoDate()) return false;
    const item = this.find(id);
    this.flipCompletion(item, isoDate);
    this.commit(item);
    return true;
  }
  addCompletion(id, isoDate) {
    const item = this.find(id);
    const dates = completionDatesOf(item);
    if (!isoDate || isoDate > this.clock.todayIsoDate() || dates.includes(isoDate)) return false;
    item.completionDates = dates.concat(isoDate);
    this.commit(item);
    return true;
  }
  removeCompletion(id, isoDate) {
    const item = this.find(id);
    item.completionDates = completionDatesOf(item).filter(date => date !== isoDate);
    this.commit(item);
  }

  appendEntry(item, value) {
    (item.trackerEntries = item.trackerEntries || []).push({ timestamp: this.clock.now().toISOString(), value });
  }
  recordEntry(id, rawValue) {
    const item = this.find(id);
    const parsed = parseEntryValue(item.trackerType, rawValue);
    if (!parsed.valid) return false;
    this.appendEntry(item, parsed.value);
    item.skippedOn = '';
    if (scheduleOf(item).isRecurring) {
      const todayIsoDate = this.clock.todayIsoDate();
      item.completionDates = completionDatesOf(item);
      if (parsed.value !== false && !item.completionDates.includes(todayIsoDate)) item.completionDates.push(todayIsoDate);
      if (item.trackerType === 'bool' && parsed.value === false) item.completionDates = item.completionDates.filter(date => date !== todayIsoDate);
    } else if (item.trackerType === 'bool' && parsed.value === false) {
      item.completed = false;
      item.skippedOn = this.clock.todayIsoDate();
    } else {
      item.completed = true;
      this.recordCompletionDate(item, this.clock.todayIsoDate());
    }
    this.commit(item);
    return true;
  }
  removeEntry(id, timestamp) {
    const item = this.find(id);
    if (!item) return false;
    const removedEntry = (item.trackerEntries || []).find(entry => entry.timestamp === timestamp);
    if (!removedEntry) return false;
    item.trackerEntries = (item.trackerEntries || []).filter(entry => entry.timestamp !== timestamp);
    const todayIsoDate = this.clock.todayIsoDate();
    const entryDate = isoDateOfTimestamp(removedEntry.timestamp);
    const remainingEntriesOnDate = item.trackerEntries.filter(entry => isoDateOfTimestamp(entry.timestamp) === entryDate);
    const stillCompleted = item.trackerType === 'bool'
      ? remainingEntriesOnDate.some(entry => entry.value === true)
      : remainingEntriesOnDate.length > 0;
    if (scheduleOf(item).isRecurring && (hasQuickEntryTracker(item) || item.trackerType === 'bool') && !stillCompleted) {
      item.completionDates = completionDatesOf(item).filter(date => date !== entryDate);
    } else if (!scheduleOf(item).isRecurring && item.completed && item.trackerEntries.length === 0) {
      item.completed = false;
      item.completionDates = completionDatesOf(item).filter(date => date !== entryDate);
    } else if (!scheduleOf(item).isRecurring && item.trackerType === 'bool' && item.skippedOn === entryDate) {
      item.skippedOn = '';
    }
    this.commit(item);
    return true;
  }
  updateNumericEntry(id, timestamp, rawValue, rawDate) {
    const item = this.find(id);
    if (!item || item.trackerType !== 'num') return false;
    const entry = (item.trackerEntries || []).find(candidate => candidate.timestamp === timestamp);
    if (!entry) return false;
    const parsed = parseEntryValue('num', rawValue);
    if (!parsed.valid || !/^\d{4}-\d{2}-\d{2}$/.test(rawDate) || rawDate > this.clock.todayIsoDate()) return false;
    const newDate = new Date(`${rawDate}T12:00:00`);
    if (Number.isNaN(newDate.getTime()) || toIsoDate(newDate) !== rawDate) return false;
    const oldDate = isoDateOfTimestamp(entry.timestamp);
    const oldTimestamp = new Date(entry.timestamp);
    newDate.setHours(oldTimestamp.getHours(), oldTimestamp.getMinutes(), oldTimestamp.getSeconds(), oldTimestamp.getMilliseconds());
    const newTimestamp = newDate.toISOString();
    if ((item.trackerEntries || []).some(candidate => candidate !== entry && candidate.timestamp === newTimestamp)) return false;

    entry.value = parsed.value;
    entry.timestamp = newTimestamp;
    const remainingOnOldDate = item.trackerEntries.some(candidate =>
      candidate !== entry && isoDateOfTimestamp(candidate.timestamp) === oldDate);
    const dates = completionDatesOf(item).filter(date => date !== oldDate || remainingOnOldDate);
    if (!dates.includes(rawDate)) dates.push(rawDate);
    item.completionDates = dates;
    this.commit(item);
    return true;
  }
  addNumericEntryOn(id, rawValue, rawDate) {
    const item = this.find(id);
    if (!item || item.trackerType !== 'num') return false;
    const parsed = parseEntryValue('num', rawValue);
    if (!parsed.valid || !/^\d{4}-\d{2}-\d{2}$/.test(rawDate) || rawDate > this.clock.todayIsoDate()) return false;
    const date = new Date(`${rawDate}T12:00:00`);
    if (Number.isNaN(date.getTime()) || toIsoDate(date) !== rawDate) return false;
    while ((item.trackerEntries || []).some(entry => entry.timestamp === date.toISOString())) {
      date.setMilliseconds(date.getMilliseconds() + 1);
    }
    (item.trackerEntries = item.trackerEntries || []).push({ timestamp: date.toISOString(), value: parsed.value });
    item.skippedOn = '';
    if (scheduleOf(item).isRecurring) this.recordCompletionDate(item, rawDate);
    else {
      item.completed = true;
      this.recordCompletionDate(item, rawDate);
    }
    this.commit(item);
    return true;
  }
}
const commands = new ItemCommands(itemStore, itemTree, clock);

export { INVALID_ENTRY, parseEntryValue, ItemCommands, commands };

