export const TANUKI = [
  '.XX......XX.',
  '.XXX....XXX.',
  'XXXXXXXXXXXX',
  'XXXXXXXXXXXX',
  'XXXXXXXXXXXX',
  '.XXXXXXXXXX.',
  '..XXXXXXXX..',
  '....XXXX....',
] as const;

export const TANUKI_EYES = { row: 4, columns: [3, 8] } as const;

export const tanukiEye = (row: number, column: number): boolean =>
  row === TANUKI_EYES.row && TANUKI_EYES.columns.some((at) => at === column);
