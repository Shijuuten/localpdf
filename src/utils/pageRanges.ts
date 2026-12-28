/** "1-3, 5" -> [[0,1,2],[4]] (zero-based). Returns null on bad syntax or out-of-range pages. */
export function parseRanges(input: string, pageCount: number): number[][] | null {
  const groups: number[][] = [];
  for (const part of input.split(',')) {
    const m = /^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(part);
    if (!m) return null;
    const from = Number(m[1]);
    const to = Number(m[2] ?? m[1]);
    if (from < 1 || to < from || to > pageCount) return null;
    groups.push(Array.from({ length: to - from + 1 }, (_, i) => from - 1 + i));
  }
  return groups;
}
