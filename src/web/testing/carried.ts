export const carried = (records: object[]): string[] =>
  [...new Set(records.flatMap((record) => Object.keys(record)))].sort();
