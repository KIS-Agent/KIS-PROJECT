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
