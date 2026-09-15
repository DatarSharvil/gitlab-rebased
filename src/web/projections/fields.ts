// An island's props are serialised into the page, so a bucket handed over whole is published whole.
export const fields = <Item, Key extends keyof Item>(records: readonly Item[], ...keys: Key[]): Pick<Item, Key>[] =>
  records.map((record) => {
    const projected = {} as Pick<Item, Key>;
    for (const key of keys) {
      // An absent optional field would otherwise come back as an explicit undefined it never carried.
      if (key in (record as object)) {
        projected[key] = record[key];
      }
    }
    return projected;
  });
