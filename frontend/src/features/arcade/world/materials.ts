import type { Material } from "./Construction";

/** The colors of the robot city: white shells, dark joints and gold. */
export const pearl = 0xdcd8e6;
export const porcelain = 0xbfc6dc;
export const graphite = 0x2b3147;
export const steel = 0x8f9ab8;
export const gold = 0xf0b545;
export const violet = 0x6f52ee;
export const teal = 0x25b8b4;
export const coral = 0xff7560;
export const orange = 0xff9340;
export const lamp = 0xfff0cc;
/** For what is switched on. Only on small things, because it shines. */
export const signal = 0x8ff0ff;
export const leaves = [0x3aa66f, 0x57bf7b, 0x2c8a68, 0x86cf72] as const;

/** Only the robots shine. Everything around them is rather matte. */
export const metal: Material = { gloss: 0.38 };
export const satin: Material = { gloss: 0.16 };
export const matte: Material = { gloss: 0.05 };
export const lit: Material = { gloss: 0.1, glow: 0.6 };

/** @param density more plates for each meter on small things */
export const createPlating = (density = 1, gloss = 0.12): Material => ({
  covering: "PLATES",
  density,
  gloss,
});
