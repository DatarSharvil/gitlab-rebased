/**
 * The named fields of each record and nothing else.
 *
 * An island's props are serialised into the page, so a bucket handed over whole is published whole
 * — every field of every record, whether or not the island renders one. A page projects through
 * this on the way to an island, and what reaches the published HTML is what the island reads.
 *
 * Records, not buckets: `population.ts` owns the two buckets of a family, and projects a pair
 * through here.
 */
export const fields = <Item, Key extends keyof Item>(records: readonly Item[], ...keys: Key[]): Pick<Item, Key>[] =>
  records.map((record) => {
    const projected = {} as Pick<Item, Key>;
    for (const key of keys) {
      // Only a key the record has. An optional field the schema left absent would otherwise come
      // back as an explicit undefined, which is a field the record never carried.
      if (key in (record as object)) {
        projected[key] = record[key];
      }
    }
    return projected;
  });
