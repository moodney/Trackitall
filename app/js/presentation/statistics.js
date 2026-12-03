import { escapeHtml, itemStore, uiState } from '../core/state.js';
import { addDays, clock, isoDateOfTimestamp } from '../domain/date.js';
import { itemTree, isCategory } from '../domain/tree.js';
import { completionDatesOf, countCompletionsInWeek, WeekCalendar } from '../domain/schedules.js';
import { renderBadge } from './rows.js';

const STATISTICS_RANGES = [7, 30, 90];
const WEEKLY_STATISTICS_WEEKS = 6;
const selectedRange = () => STATISTICS_RANGES.includes(uiState.statisticsRangeDays) ? uiState.statisticsRangeDays : 30;
const entriesOn = (item, date) => (item.trackerEntries || [])
  .filter(entry => isoDateOfTimestamp(entry.timestamp) === date);

function fulfilledRecordOn(item, date, entries = entriesOn(item, date), hasCompletion = completionDatesOf(item).includes(date)) {
  if (isCategory(item)) return null;
  if (item.trackerType === 'bool') {
    const latest = entries.slice().sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0];
    return latest ? (latest.value === true ? [latest] : null) : hasCompletion ? [] : null;
  }
  if (['num', 'text', 'enum'].includes(item.trackerType)) return entries.length ? entries : null;
  if (!hasCompletion) return null;
  return item.intervalDays > 0 || item.weeklyTarget > 0 || item.completed ? [] : null;
}

function renderDailyItem(item, records) {
  const values = records.length
    ? `<span class="stat-values">${records.map(entry => {
      const value = entry.value === true ? 'Ja' : entry.value === false ? 'Nein' : String(entry.value);
      return renderBadge(escapeHtml(value), 'stat-value');
    }).join('')}</span>`
    : '';
  return `<div class="row done" data-a="open" data-id="${escapeHtml(item.id)}" data-long="open"><span class="tt">${escapeHtml(item.title)}</span>${values}</div>`;
}

function dayHeading(date, today) {
  if (date === today) return 'Heute';
  if (date === addDays(-1, today)) return 'Gestern';
  const day = new Date(`${date}T12:00:00`);
  return `${day.toLocaleDateString('de-DE', { weekday: 'long' })}, ${day.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}`;
}

function renderDailyHistory() {
  const today = clock.todayIsoDate();
  const order = new Map(itemTree.depthFirstIds().map((id, index) => [id, index]));
  const groupedItems = new Map();
  for (const item of itemStore.items) {
    if (isCategory(item)) continue;
    const entriesByDate = new Map();
    for (const entry of item.trackerEntries || []) {
      const date = isoDateOfTimestamp(entry.timestamp);
      if (date > today) continue;
      if (!entriesByDate.has(date)) entriesByDate.set(date, []);
      entriesByDate.get(date).push(entry);
    }
    const completionDates = new Set(completionDatesOf(item));
    const dates = new Set([...entriesByDate.keys(), ...completionDates]);
    for (const date of dates) {
      if (date > today) continue;
      const records = fulfilledRecordOn(item, date, entriesByDate.get(date) || [], completionDates.has(date));
      if (records === null) continue;
      if (!groupedItems.has(date)) groupedItems.set(date, []);
      groupedItems.get(date).push({ item, records });
    }
  }
  const dates = [...groupedItems.keys()].sort((a, b) => b.localeCompare(a));
  const groups = dates.map(date => {
    const items = groupedItems.get(date).sort((a, b) => order.get(a.item.id) - order.get(b.item.id));
    return `<section class="stat-day"><h3>${dayHeading(date, today)} <small>${date}</small></h3>${items.map(({ item, records }) => renderDailyItem(item, records)).join('')}</section>`;
  });
  return groups.length ? groups.join('') : '<p class="em">Es wurden noch keine Items erledigt oder Tracking-Werte erfasst.</p>';
}

const numericTrackers = () => itemStore.items.filter(item => item.trackerType === 'num');
const trackedItems = () => itemStore.items.filter(item => !isCategory(item) && item.trackerType);

function dailyNumericValues(item, startDate, dayCount) {
  const byDate = new Map();
  for (const entry of item.trackerEntries || []) {
    const date = isoDateOfTimestamp(entry.timestamp);
    if (date < startDate || date >= addDays(dayCount, startDate)) continue;
    const rawValue = String(entry.value).trim();
    const value = rawValue ? Number(rawValue) : Number.NaN;
    if (!Number.isFinite(value)) continue;
    byDate.set(date, [...(byDate.get(date) || []), value]);
  }
  return new Map([...byDate].map(([date, values]) => [date, values.reduce((sum, value) => sum + value, 0) / values.length]));
}

function periodNumericSummary(item, startDate, dayCount) {
  const values = dailyNumericValues(item, startDate, dayCount);
  const entries = [...values.entries()]
    .sort(([firstDate], [secondDate]) => firstDate.localeCompare(secondDate))
    .map(([, value]) => value);
  if (!entries.length) return null;
  return {
    average: entries.reduce((sum, value) => sum + value, 0) / entries.length,
    minimum: Math.min(...entries),
    maximum: Math.max(...entries),
    latest: entries[entries.length - 1],
  };
}

const periodAverage = (item, startDate, dayCount) =>
  periodNumericSummary(item, startDate, dayCount)?.average ?? null;

const shortDate = date => `${date.slice(8)}.${date.slice(5, 7)}.`;
const displayNumber = value => new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 }).format(value);

function integerAxisTicks(values) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const padding = max === min ? Math.max(Math.abs(max) * 0.1, 1) : (max - min) * 0.12;
  const paddedMin = min - padding;
  const paddedMax = max + padding;
  const roughStep = (paddedMax - paddedMin) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(roughStep, 1)));
  const normalizedStep = roughStep / magnitude;
  const step = magnitude * (normalizedStep <= 1 ? 1 : normalizedStep <= 2 ? 2 : normalizedStep <= 5 ? 5 : 10);
  const lower = Math.floor(paddedMin / step) * step;
  const upper = Math.ceil(paddedMax / step) * step;
  const count = Math.round((upper - lower) / step);
  return Array.from({ length: count + 1 }, (_, index) => lower + index * step);
}

function renderNumericChart(item, rangeDays) {
  const today = clock.todayIsoDate();
  const start = addDays(1 - rangeDays, today);
  const actual = dailyNumericValues(item, start, rangeDays);
  if (!actual.size) return '<p class="em">In diesem Zeitraum gibt es keine Zahlenwerte.</p>';

  const days = Array.from({ length: rangeDays }, (_, index) => addDays(index, start));
  const known = days.map((date, index) => actual.has(date) ? { index, value: actual.get(date) } : null).filter(Boolean);
  const values = known.map(point => point.value);
  const axisTicks = integerAxisTicks(values);
  const lower = axisTicks[0];
  const upper = axisTicks[axisTicks.length - 1];
  const x = index => 48 + (index / Math.max(1, rangeDays - 1)) * 300;
  const y = value => 145 - ((value - lower) / (upper - lower)) * 125;

  const linePoints = [];
  for (let index = known[0].index; index <= known[known.length - 1].index; index++) {
    if (actual.has(days[index])) {
      linePoints.push({ index, value: actual.get(days[index]) });
      continue;
    }
    let before = null;
    let after = null;
    for (const point of known) {
      if (point.index < index) before = point;
      else if (point.index > index) { after = point; break; }
    }
    if (before && after) {
      const progress = (index - before.index) / (after.index - before.index);
      linePoints.push({ index, value: before.value + (after.value - before.value) * progress });
    }
  }
  const path = linePoints.map((point, index) => `${index ? 'L' : 'M'}${x(point.index).toFixed(1)},${y(point.value).toFixed(1)}`).join(' ');
  const dots = known.map(point => `<circle class="stat-dot" cx="${x(point.index).toFixed(1)}" cy="${y(point.value).toFixed(1)}" r="3"><title>${days[point.index]}: ${displayNumber(point.value)}</title></circle>`).join('');
  const tickIndexes = [...new Set([0, Math.round((rangeDays - 1) / 3), Math.round((rangeDays - 1) * 2 / 3), rangeDays - 1])];
  const labels = tickIndexes.map(index => `<text class="stat-axis" x="${x(index).toFixed(1)}" y="169" text-anchor="middle">${shortDate(days[index])}</text>`).join('');
  const gridLines = axisTicks.map(value => `M48 ${y(value).toFixed(1)}H348`).join(' ');
  const axisLabels = axisTicks.map(value =>
    `<text class="stat-axis" x="42" y="${(y(value) + 3).toFixed(1)}" text-anchor="end">${Math.round(value)}</text>`).join('');
  return `<svg class="stat-chart" viewBox="0 0 376 180" role="img" aria-label="Messwerte von ${start} bis ${today}"><path class="stat-grid" d="${gridLines}"/><path class="stat-line" d="${path}"/>${dots}${labels}${axisLabels}</svg>`;
}

function renderNumericStatistics(selected, rangeDays) {
  const today = clock.todayIsoDate();
  const currentStart = addDays(1 - rangeDays, today);
  const previousStart = addDays(1 - (2 * rangeDays), today);
  const current = periodNumericSummary(selected, currentStart, rangeDays);
  const previous = periodNumericSummary(selected, previousStart, rangeDays);
  const delta = !current || !previous ? ''
    : ` · Veränderung ${current.average - previous.average >= 0 ? '+' : ''}${displayNumber(current.average - previous.average)}`;
  const comparison = !current
    ? 'Keine Zahlenwerte in diesem Zeitraum.'
    : `Ø ${displayNumber(current.average)} · Min ${displayNumber(current.minimum)} · Max ${displayNumber(current.maximum)} · letzter Wert ${displayNumber(current.latest)}${!previous ? ' · kein Vergleichswert im vorherigen Zeitraum' : ` · vorher Ø ${displayNumber(previous.average)}${delta}`}`;
  return `<p class="stat-summary">${comparison}</p>${renderNumericChart(selected, rangeDays)}<small>Kurvenlücken zwischen Messwerten sind linear interpoliert. Kennzahlen verwenden ausschließlich erfasste Werte.</small>`;
}

function weeklyGoalWeeks(item, weekCount = WEEKLY_STATISTICS_WEEKS, today = clock.todayIsoDate()) {
  const currentWeek = WeekCalendar.startOf(today);
  return Array.from({ length: weekCount }, (_, index) => {
    const start = addDays((index - weekCount + 1) * 7, currentWeek);
    return { start, count: countCompletionsInWeek(item, start) };
  });
}

function renderWeeklyGoalChart(item) {
  const weeks = weeklyGoalWeeks(item);
  const target = item.weeklyTarget;
  const x = index => 52 + index * 54;
  const y = point => 134 - point * 14;
  const gridLines = Array.from({ length: target + 1 }, (_, count) =>
    `<path class="stat-grid" d="M42 ${y(count)}H332"/>`).join('');
  const points = weeks.map(({ start, count }, index) => {
    const visibleCount = Math.min(count, target);
    const circles = Array.from({ length: target }, (_, point) =>
      `<circle class="stat-week-dot${point < visibleCount ? ' done' : ''}" cx="${x(index)}" cy="${y(point + 1)}" r="4"><title>${start}: ${count}/${target} erledigt</title></circle>`).join('');
    return `${circles}<text class="stat-axis" x="${x(index)}" y="153" text-anchor="middle">${shortDate(start)}</text>`;
  }).join('');
  const axisLabels = [0, target].map(count =>
    `<text class="stat-axis" x="36" y="${y(count) + 3}" text-anchor="end">${count}</text>`).join('');
  return `<h4>Wochenziel · letzte ${WEEKLY_STATISTICS_WEEKS} Kalenderwochen</h4><svg class="stat-chart stat-week-chart" viewBox="0 0 360 166" role="img" aria-label="${escapeHtml(item.title)}: Erledigungen je Kalenderwoche, letzte sechs Wochen">${gridLines}${axisLabels}${points}</svg><small>Jede Spalte zeigt die Wochenziel-Punkte aus dem Baum; aktuelle Woche rechts.</small>`;
}

function renderTrackedHistory(item) {
  const groupedEntries = new Map();
  for (const entry of item.trackerEntries || []) {
    const date = isoDateOfTimestamp(entry.timestamp);
    if (date > clock.todayIsoDate()) continue;
    if (!groupedEntries.has(date)) groupedEntries.set(date, []);
    groupedEntries.get(date).push(entry);
  }
  const dates = [...groupedEntries.keys()].sort((first, second) => second.localeCompare(first));
  if (!dates.length) return '<p class="em">Für diesen Tracker gibt es noch keine Einträge.</p>';
  return dates.map(date => {
    const values = groupedEntries.get(date)
      .sort((first, second) => first.timestamp.localeCompare(second.timestamp))
      .map(entry => {
        const value = entry.value === true ? 'Ja' : entry.value === false ? 'Nein' : String(entry.value);
        return renderBadge(escapeHtml(value), 'stat-value');
      }).join('');
    return `<section class="stat-day"><h3>${dayHeading(date, clock.todayIsoDate())} <small>${date}</small></h3><span class="stat-values">${values}</span></section>`;
  }).join('');
}

function renderTrackingStatistics(rangeDays) {
  const statisticsItems = itemStore.items.filter(item => !isCategory(item) && (item.trackerType || item.weeklyTarget > 0));
  if (!statisticsItems.length) return '<section class="stat-section"><h2>Tracking</h2><p class="em">Noch keine Tracking-Items oder Wochenziele vorhanden.</p></section>';
  const selected = statisticsItems.find(item => item.id === uiState.statisticsTrackerId) || statisticsItems[0];
  uiState.statisticsTrackerId = selected.id;
  const options = statisticsItems.map(item => {
    const type = item.trackerType === 'num' ? 'Zahl' : item.trackerType === 'bool' ? 'Ja/Nein' : item.trackerType === 'enum' ? 'Auswahl' : item.trackerType === 'text' ? 'Text' : 'Wochenziel';
    const goal = item.weeklyTarget > 0 ? ` · Ziel ${item.weeklyTarget}×/Woche` : '';
    return `<option value="${escapeHtml(item.id)}"${item.id === selected.id ? ' selected' : ''}>${escapeHtml(item.title)} · ${type}${goal}</option>`;
  }).join('');
  const rangeControls = selected.trackerType === 'num'
    ? `<div class="stat-controls"><b>Zeitraum</b><div class="ln">${STATISTICS_RANGES.map(days => `<button class="bt${days === rangeDays ? ' p' : ''}" data-a="statistics-range" data-id="${days}">${days} Tage</button>`).join('')}</div></div>`
    : '';
  const history = [
    selected.trackerType === 'num' ? renderNumericStatistics(selected, rangeDays)
      : selected.trackerType ? renderTrackedHistory(selected) : '',
    selected.weeklyTarget > 0 ? renderWeeklyGoalChart(selected) : '',
  ].filter(Boolean).join('');
  return `<section class="stat-section"><h2>Tracking</h2><label>Tracker<select id="statistics-tracker">${options}</select></label>${rangeControls}<h3>${escapeHtml(selected.title)}</h3>${history}</section>`;
}

function renderStatisticsView() {
  const mode = uiState.statisticsMode === 'tracking' ? 'tracking' : 'tasks';
  const modeButtons = [
    ['tasks', 'Tasks'],
    ['tracking', 'Tracking'],
  ].map(([id, label]) => `<button class="bt${mode === id ? ' p' : ''}" data-a="statistics-mode" data-id="${id}" aria-pressed="${mode === id}">${label}</button>`).join('');
  const selector = `<div class="stat-modes" role="group" aria-label="Statistik auswählen">${modeButtons}</div>`;
  if (mode === 'tasks') {
    return `${selector}<section class="stat-section"><h2>Tasks · erledigt und erfasst</h2>${renderDailyHistory()}</section>`;
  }
  return `${selector}${renderTrackingStatistics(selectedRange())}`;
}

export {
  STATISTICS_RANGES, WEEKLY_STATISTICS_WEEKS, fulfilledRecordOn, renderDailyHistory, numericTrackers,
  trackedItems, dailyNumericValues, periodNumericSummary, periodAverage, renderNumericChart,
  renderNumericStatistics, weeklyGoalWeeks, renderWeeklyGoalChart, renderTrackedHistory, renderTrackingStatistics, renderStatisticsView,
};
