type PageResult<Row, Error> = {
  data: Row[] | null;
  error: Error | null;
};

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
