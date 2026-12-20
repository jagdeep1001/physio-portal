type PageResult<Row, Error> = {
  data: Row[] | null;
  error: Error | null;
};

export function paginateItems<Item>(
  items: Item[], requestedPage: number, pageSize: number,
): { items: Item[]; page: number; pages: number; total: number } {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new RangeError('Page size must be a positive integer.');
  if (!Number.isInteger(requestedPage)) throw new RangeError('Page must be an integer.');
  const total = items.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(requestedPage, pages));
  const start = (page - 1) * pageSize;
  return { items: items.slice(start, start + pageSize), page, pages, total };
}

export async function loadAllRows<Row, Error>(
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<Row, Error>>,
): Promise<PageResult<Row, Error>> {
  const rows: Row[] = [];
  const pageSize = 1000;

  while (true) {
    const { data, error } = await fetchPage(rows.length, rows.length + pageSize - 1);
    if (error) return { data: null, error };
    if (!data) throw new Error('Database returned no data without an error.');
    if (data.length === 0) return { data: rows, error: null };
    rows.push(...data);
  }
}
