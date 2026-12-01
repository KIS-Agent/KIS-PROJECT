/**
 * Date helper utilities that format and calculate date ranges using local time
 * (avoids UTC timezone shift issues where .toISOString() sets date back by 1 day)
 */

export function toLocalDateString(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export type DatePeriodPreset = 'today' | 'last7' | 'thisMonth' | 'prevMonth' | 'custom';

export function getDateRangeForPreset(preset: DatePeriodPreset): { startDate: string; endDate: string } {
  const now = new Date();
  const todayStr = toLocalDateString(now);

  if (preset === 'today') {
    return { startDate: todayStr, endDate: todayStr };
  }

  if (preset === 'last7') {
    const past = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    return { startDate: toLocalDateString(past), endDate: todayStr };
  }

  if (preset === 'thisMonth') {
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    return { startDate: toLocalDateString(firstDay), endDate: todayStr };
  }

  if (preset === 'prevMonth') {
    const firstDay = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth(), 0);
    return { startDate: toLocalDateString(firstDay), endDate: toLocalDateString(lastDay) };
  }

  return { startDate: todayStr, endDate: todayStr };
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function getMonthYearRanges(month: number | 'ALL', year: number): {
  startDate: string;
  endDate: string;
  prevStart: string;
  prevEnd: string;
  compareLabel: string;
} {
  if (month === 'ALL') {
    const prevYear = year - 1;
    return {
      startDate: `${year}-01-01`,
      endDate: `${year}-12-31`,
      prevStart: `${prevYear}-01-01`,
      prevEnd: `${prevYear}-12-31`,
      compareLabel: `vs ${prevYear}`,
    };
  }
  const firstDay = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0);
  const prevFirst = new Date(year, month - 1, 1);
  const prevLast = new Date(year, month, 0);
  return {
    startDate: toLocalDateString(firstDay),
    endDate: toLocalDateString(lastDay),
    prevStart: toLocalDateString(prevFirst),
    prevEnd: toLocalDateString(prevLast),
    compareLabel: `vs ${SHORT_MONTHS[prevFirst.getMonth()]} ${prevFirst.getFullYear()}`,
  };
}

export function calcPercentChange(current: number, previous: number): { pct: number; direction: 'up' | 'down' | 'flat' } {
  if (current === previous) return { pct: 0, direction: 'flat' };
  if (previous === 0) return { pct: 100, direction: current > 0 ? 'up' : 'down' };
  const pct = ((current - previous) / Math.abs(previous)) * 100;
  return {
    pct: Math.abs(pct),
    direction: pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat',
  };
}
