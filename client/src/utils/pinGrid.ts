export interface GridItem {
  row_index: number;
  col_index: number;
}

/**
 * Organizes pins into a 2D matrix [row][visualCol].
 * When `mirrored` is true, columns are flipped horizontally (right-to-left)
 * to represent the mating connector face (versión espejo).
 */
export function buildGridMatrix<T extends GridItem>(
  rows: number,
  cols: number,
  items: T[],
  mirrored: boolean
): Array<Array<T | null>> {
  const matrix: Array<Array<T | null>> = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => null)
  );

  for (const item of items) {
    if (
      item.row_index >= 0 &&
      item.row_index < rows &&
      item.col_index >= 0 &&
      item.col_index < cols
    ) {
      const visualCol = mirrored ? cols - 1 - item.col_index : item.col_index;
      matrix[item.row_index][visualCol] = item;
    }
  }

  return matrix;
}

export function indexToAlpha(index: number): string {
  let n = index;
  let result = '';
  do {
    result = String.fromCharCode(65 + (n % 26)) + result;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return result;
}

export function previewPinLabel(
  rowIndex: number,
  colIndex: number,
  rows: number,
  cols: number,
  numberingType: string,
  numberingDirection: string = 'row_ltr'
): string {
  let seqIndex: number;
  if (numberingDirection === 'row_rtl') {
    seqIndex = rowIndex * cols + (cols - 1 - colIndex);
  } else if (numberingDirection === 'col_ttb') {
    seqIndex = colIndex * rows + rowIndex;
  } else {
    seqIndex = rowIndex * cols + colIndex;
  }

  if (numberingType === 'alpha') return indexToAlpha(seqIndex);
  if (numberingType === 'alphanumeric') return `${indexToAlpha(rowIndex)}${colIndex + 1}`;
  return String(seqIndex + 1);
}
