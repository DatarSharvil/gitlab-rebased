const bayer = (size: number): number[][] => {
  if (size === 1) return [[0]];
  const half = size / 2;
  const inner = bayer(half);
  const offsets = [
    [0, 2],
    [3, 1],
  ];
  return Array.from({ length: size }, (_, y) =>
    Array.from(
      { length: size },
      (_, x) => (inner[y % half]?.[x % half] ?? 0) * 4 + (offsets[y >= half ? 1 : 0]?.[x >= half ? 1 : 0] ?? 0),
    ),
  );
};

const BAYER8 = Float32Array.from(bayer(8).flat(), (value) => (value + 0.5) / 64);

export const threshold = (x: number, y: number): number => BAYER8[((y & 7) << 3) | (x & 7)] ?? 0.5;
