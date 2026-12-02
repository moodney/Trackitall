/* ==================== DOMAIN: Erledigungen und Woche ==================== */
import { addDays, clock, isoDateOfTimestamp, MS_PER_DAY, toIsoDate } from './date.js';
import { isCategory } from './tree.js';

const QUICK_ENTRY_TRACKERS = ['num', 'text', 'enum'];

const hasQuickEntryTracker = item => !isCategory(item) && QUICK_ENTRY_TRACKERS.includes(item.trackerType);
const completionDatesOf = item => item.completionDates || [];
const lastCompletionDateOf = item => {
  const dates = completionDatesOf(item);
  return dates.length ? dates.reduce((latest, date) => (latest > date ? latest : date)) : toIsoDate(new Date(item.createdAt));
};
const WeekCalendar = {
  startOf(isoDate) {
    const date = new Date(`${isoDate}T00:00:00`);
    date.setDate(date.getDate() - ((date.getDay() + 6) % 7));
    return toIsoDate(date);
  },
  daysLeftIncludingToday: clock => 7 - ((clock.now().getDay() + 6) % 7),
};
const countCompletionsInWeek = (item, weekStartIsoDate) => {
  const weekEndIsoDate = addDays(7, weekStartIsoDate);
  return new Set(completionDatesOf(item).filter(date => date >= weekStartIsoDate && date < weekEndIsoDate)).size;
};

/* Ja/Nein-Tracker: die letzte Antwort von heute entscheidet (true = Ja, false = Nein, null = leer). */
const todaysEntriesOf = item => (item.trackerEntries || [])
  .filter(entry => isoDateOfTimestamp(entry.timestamp) === clock.todayIsoDate());
const latestBooleanAnswerToday = item => {
  if (item.trackerType !== 'bool') return null;
  const entries = todaysEntriesOf(item).sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1));
  return entries.length ? entries[0].value : null;
};

/* ==================== DOMAIN: Zeitplan (Strategy) ====================
   Jedes Item hat genau einen Zeitplan. Er bestimmt, wann es erledigt ist,
   wie hoch der Druck ist und ob es heute Aufmerksamkeit braucht. */
class Schedule {
  constructor(item, clock) {
    this.item = item;
    this.clock = clock;
  }
  get isRecurring() { return false; }
  isCompleted() { return false; }
  /* Übersprungen ("heute nicht"): pro Tag über skippedOn, bei Ja/Nein-Trackern gilt die Antwort Nein. */
  isSkipped() {
    if (this.item.trackerType === 'bool') return latestBooleanAnswerToday(this.item) === false;
    return this.item.skippedOn === this.clock.todayIsoDate();
  }
  pressure() { return 0; }
  wantsAttentionToday() { return false; }
  isRankedByPressure() { return false; }
}
class CategorySchedule extends Schedule {
  isSkipped() { return false; }
}
class OnceSchedule extends Schedule {
  isCompleted() { return Boolean(this.item.completed); }
  isSkipped() { return Boolean(this.item.skippedOn); } // einmalige Aufgabe: dauerhaft
}
class EntryTrackedSchedule extends Schedule {
  isCompleted() {
    const todayIsoDate = this.clock.todayIsoDate();
    return (this.item.trackerEntries || []).some(entry => toIsoDate(new Date(entry.timestamp)) === todayIsoDate);
  }
}
class BooleanTrackedSchedule extends Schedule {
  isCompleted() { return latestBooleanAnswerToday(this.item) === true; }
}
class RecurringSchedule extends Schedule {
  get isRecurring() { return true; }
  isCompleted() { return completionDatesOf(this.item).includes(this.clock.todayIsoDate()); }
}
class IntervalSchedule extends RecurringSchedule {
  get intervalDays() { return this.item.intervalDays; }
  pressure() {
    const daysSinceLast = (new Date(this.clock.todayIsoDate()) - new Date(lastCompletionDateOf(this.item))) / MS_PER_DAY;
    return daysSinceLast / this.intervalDays;
  }
  /* Nur Dailys erscheinen automatisch in der Heute-Liste; Intervall-Aufgaben kommen über Fälligkeit oder ☀. */
  wantsAttentionToday() { return this.intervalDays === 1; }
  isRankedByPressure() { return this.intervalDays > 1; }
}
class WeeklyGoalSchedule extends RecurringSchedule {
  get weeklyTarget() { return this.item.weeklyTarget; }
  completionsThisWeek() {
    return countCompletionsInWeek(this.item, WeekCalendar.startOf(this.clock.todayIsoDate()));
  }
  pressure() {
    const stillNeeded = this.weeklyTarget - this.completionsThisWeek();
    return stillNeeded > 0 ? stillNeeded / WeekCalendar.daysLeftIncludingToday(this.clock) : 0;
  }
  wantsAttentionToday() { return this.completionsThisWeek() < this.weeklyTarget; }
  isRankedByPressure() { return true; }
}
function scheduleOf(item) {
  if (isCategory(item)) return new CategorySchedule(item, clock);
  if (item.weeklyTarget > 0) return new WeeklyGoalSchedule(item, clock);
  if (item.intervalDays > 0) return new IntervalSchedule(item, clock);
  if (item.trackerType === 'bool') return new BooleanTrackedSchedule(item, clock);
  if (hasQuickEntryTracker(item)) return new EntryTrackedSchedule(item, clock);
  return new OnceSchedule(item, clock);
}

const isCompleted = item => scheduleOf(item).isCompleted();
const isSkipped = item => scheduleOf(item).isSkipped();
const isClosed = item => isCompleted(item) || isSkipped(item);
const isPlainTask = item => scheduleOf(item) instanceof OnceSchedule;

export {
  QUICK_ENTRY_TRACKERS, hasQuickEntryTracker, completionDatesOf, lastCompletionDateOf,
  WeekCalendar, countCompletionsInWeek, todaysEntriesOf, latestBooleanAnswerToday,
  Schedule, CategorySchedule, OnceSchedule, EntryTrackedSchedule, BooleanTrackedSchedule,
  RecurringSchedule, IntervalSchedule, WeeklyGoalSchedule, scheduleOf, isCompleted,
  isSkipped, isClosed, isPlainTask,
};
