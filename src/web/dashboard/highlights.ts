export interface Highlight {
  label: string;
  named?: string;
  webUrl?: string;
  figure: string;
}

export type Titled = { private: false; title: string; webUrl: string };
export type Untitled = { private: true };

export const PRIVATELY = 'In a private project';

export const highlightOf = (label: string, record: Titled | Untitled, figure: string): Highlight =>
  record.private ? { label, named: PRIVATELY, figure } : { label, named: record.title, webUrl: record.webUrl, figure };
