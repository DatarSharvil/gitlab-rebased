export interface Raster {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export interface CardFont {
  family: 'sans' | 'mono';
  weight: 400 | 500 | 600;
  size: number;
}

export type Measure = (text: string, font: CardFont) => number;

export type Stops = readonly (readonly [number, string])[];

export type Blend = 'overlay' | 'soft-light';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Linear {
  from: [number, number];
  to: [number, number];
  stops: Stops;
}

export type Rounded = Box & { r: number };

export type Op =
  | ({ kind: 'fill'; colour: string } & Box)
  | ({ kind: 'rrect'; fill?: string; stroke?: string; lineWidth?: number } & Rounded)
  | ({ kind: 'linear'; from: [number, number]; to: [number, number]; stops: Stops } & Box)
  | ({ kind: 'radial'; cx: number; cy: number; r: number; stops: Stops } & Box)
  | { kind: 'disc'; cx: number; cy: number; r: number; colour: string }
  | ({ kind: 'raster'; raster: Raster; smooth?: boolean } & Box)
  | ({ kind: 'grain'; raster: Raster; alpha: number; blend: Blend } & Box)
  | {
      kind: 'text';
      text: string;
      x: number;
      y: number;
      font: CardFont;
      colour: string;
      spacing: number;
      alpha?: number;
      gradient?: Linear;
    }
  | { kind: 'path'; d: string; x: number; y: number; scale: number; colour: string }
  | { kind: 'group'; x: number; y: number; scale: number; ops: Op[]; clip?: Rounded };

export interface Drawing {
  width: number;
  height: number;
  ops: Op[];
}

export const textWidth = (measure: Measure, text: string, font: CardFont, spacing: number) =>
  [...text].length ? measure(text, font) + spacing * ([...text].length - 1) : 0;
