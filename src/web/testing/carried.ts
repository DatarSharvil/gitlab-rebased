// The set a page would publish by handing these records over.
export const carried = (records: object[]): string[] =>
  [...new Set(records.flatMap((record) => Object.keys(record)))].sort();
