import { SIZE, TH, TW } from "./types";

/** World px (css px at zoom 1) of a point of the grid. */
export const toX = (i: number, j: number) => ((i - j) * TW) / 2;
export const toY = (i: number, j: number) => ((i + j) * TH) / 2;
export const toI = (x: number, y: number) => x / TW + y / TH;
export const toJ = (x: number, y: number) => y / TH - x / TW;
export const inWorld = (i: number, j: number) => i >= 0 && j >= 0 && i < SIZE && j < SIZE;
export const cellOf = (i: number, j: number) => i * SIZE + j;
