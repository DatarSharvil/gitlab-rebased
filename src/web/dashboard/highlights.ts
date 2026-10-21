export interface Highlight {
  label: string;
  named?: string;
  webUrl?: string;
  figure: string;
}

export type Titled = { private: false; title: string; webUrl: string };
export type Untitled = { private: true };

export const pick = <Record>(
  records: readonly Record[],
  measure: (record: Record) => number | null,
  fewest = false,
): { record: Record; value: number; ties: number } | undefined => {
  let picked: { record: Record; value: number; ties: number } | undefined;

  for (const record of records) {
    const value = measure(record);
    if (value === null) continue;
    if (!picked || (fewest ? value < picked.value : value > picked.value)) {
      picked = { record, value, ties: 1 };
    } else if (value === picked.value) {
      picked.ties += 1;
    }
  }

  return picked;
};

export const highlightOf = (label: string, record: Titled | Untitled, figure: string): Highlight =>
  record.private
    ? { label, named: 'In a private project', figure }
    : { label, named: record.title, webUrl: record.webUrl, figure };
