/** Every field any of these records carries, which is what a page would publish by handing them over. */
export const carried = (records: object[]): string[] =>
  [...new Set(records.flatMap((record) => Object.keys(record)))].sort();
