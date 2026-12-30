export function monthCells(year: number, month: number): Array<{ date: number | null; dateStr: string | null }> {
  const firstDay = new Date(year, month, 1).getDay();
  const days = new Date(year, month + 1, 0).getDate();
  return Array.from({ length: Math.ceil((firstDay + days) / 7) * 7 }, (_, index) => {
    const date = index - firstDay + 1;
    return date < 1 || date > days
      ? { date: null, dateStr: null }
      : { date, dateStr: `${year}-${String(month + 1).padStart(2, '0')}-${String(date).padStart(2, '0')}` };
  });
}
