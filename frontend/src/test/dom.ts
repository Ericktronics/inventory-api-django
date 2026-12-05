// The table row containing `cell`. Fails the test if the cell is not in a row.
export function rowOf(cell: HTMLElement): HTMLElement {
  const row = cell.closest("tr");
  if (!row) throw new Error("element is not inside a table row");
  return row;
}
