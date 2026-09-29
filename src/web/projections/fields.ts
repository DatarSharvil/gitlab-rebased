export const fields = <Item, Key extends keyof Item>(records: readonly Item[], ...keys: Key[]): Pick<Item, Key>[] =>
  records.map((record) => {
    const projected = {} as Pick<Item, Key>;
    for (const key of keys) {
      if (key in (record as object)) {
        projected[key] = record[key];
      }
    }
    return projected;
  });
