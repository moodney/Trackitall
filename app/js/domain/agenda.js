/* ==================== DOMAIN: Pause ====================
   Pausiert ist ein Item, wenn es (oder ein Vorfahre) per Datum postponed ist oder wenn eine
   Intervall-Aufgabe noch wartet: schon einmal erledigt, heute nicht erledigt, Score unter 1. */
import { clock } from './date.js';
import { itemStore } from '../core/state.js';
import { itemTree, Postponement } from './tree.js';
import { completionDatesOf, isClosed, scheduleOf, IntervalSchedule } from './schedules.js';

class PauseRules {
  constructor(itemTree) {
    this.itemTree = itemTree;
  }
  isWaitingForNextDue(item) {
    const schedule = scheduleOf(item);
    return schedule instanceof IntervalSchedule && schedule.intervalDays > 1 && completionDatesOf(item).length > 0
      && !schedule.isCompleted() && schedule.pressure() < 1;
  }
  pauseOf(item) {
    const datePause = this.itemTree.postponementOf(item);
    if (datePause === Postponement.OWN) return Postponement.OWN;
    if (this.isWaitingForNextDue(item)) return Postponement.WAITING;
    if (datePause === Postponement.INHERITED) return Postponement.INHERITED;
    for (let ancestor = this.itemTree.parentOf(item); ancestor; ancestor = this.itemTree.parentOf(ancestor)) {
      if (this.isWaitingForNextDue(ancestor)) return Postponement.INHERITED;
    }
    return Postponement.NONE;
  }
}
const pauseRules = new PauseRules(itemTree);

/* ==================== DOMAIN: Tagesagenda ====================
   Regeln für "Heute": was ist heute dran, in welcher Reihenfolge. */
class TodayAgenda {
  constructor(readItems, pauseRules, clock) {
    this.readItems = readItems;
    this.pauseRules = pauseRules;
    this.clock = clock;
  }
  isPostponed(item) {
    return this.pauseRules.pauseOf(item) !== Postponement.NONE;
  }
  isScheduledForToday(item) {
    const todayIsoDate = this.clock.todayIsoDate();
    const isOverdueAndOpen = Boolean(item.dueDate) && item.dueDate < todayIsoDate && !isClosed(item);
    return item.plannedForDate === todayIsoDate || item.dueDate === todayIsoDate || isOverdueAndOpen;
  }
  isOpenToday(item) {
    const todayIsoDate = this.clock.todayIsoDate();
    const schedule = scheduleOf(item);
    const isDueByToday = Boolean(item.dueDate) && item.dueDate <= todayIsoDate;
    return !isClosed(item) && !this.isPostponed(item)
      && (isDueByToday || item.plannedForDate === todayIsoDate || schedule.wantsAttentionToday());
  }
  priorityGroup(item) {
    const todayIsoDate = this.clock.todayIsoDate();
    if (item.dueDate && item.dueDate < todayIsoDate) return 0;
    if (item.dueDate === todayIsoDate) return 1;
    if (item.plannedForDate === todayIsoDate) return 2;
    return scheduleOf(item).isRankedByPressure() ? 3 : 4;
  }
  openItems() {
    const pressureOf = item => scheduleOf(item).pressure() || 0;
    return this.readItems().filter(item => this.isOpenToday(item))
      .sort((a, b) => this.priorityGroup(a) - this.priorityGroup(b) || pressureOf(b) - pressureOf(a));
  }
  completedItems() {
    const todayIsoDate = this.clock.todayIsoDate();
    return this.readItems().filter(item => {
      const schedule = scheduleOf(item);
      return schedule.isCompleted() && !this.isPostponed(item)
        && (schedule.isRecurring || item.plannedForDate === todayIsoDate || item.dueDate === todayIsoDate);
    });
  }
}
const todayAgenda = new TodayAgenda(() => itemStore.items, pauseRules, clock);

export { PauseRules, pauseRules, TodayAgenda, todayAgenda };
