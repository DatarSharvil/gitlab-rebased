export const sum = (numbers: readonly number[]): number => numbers.reduce((total, number) => total + number, 0);

export const sumBy = <Record, Key>(
  records: Iterable<Record>,
  keyOf: (record: Record) => Key | null | undefined,
  amountOf: (record: Record) => number = () => 1,
): Map<Key, number> => {
  const sums = new Map<Key, number>();

  for (const record of records) {
    const key = keyOf(record);
    if (key !== null && key !== undefined) {
      sums.set(key, (sums.get(key) ?? 0) + amountOf(record));
    }
  }

  return sums;
};
