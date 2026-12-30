/**
 * How much to draw. Phones and tablets get a lighter version of the same picture: they have a tenth of a laptop's
 * graphics power and heat up, and their screens are too small to show the difference.
 */
const handheld = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false

export const QUALITY = handheld
  ? { handheld: true, mirror: [512, 288], tiles: 700, maxTiles: 56, aloft: [1000, 84] as [number, number], relief: 150, plants: 0.75, traffic: 0.7, crowd: 52 }
  : { handheld: false, mirror: [1024, 576], tiles: 900, maxTiles: 80, aloft: [2300, 260] as [number, number], relief: 210, plants: 1, traffic: 1, crowd: 72 }

/**
 * How much the game itself holds back, from 0 to 2, on a device whose processor cannot keep up: fewer vehicles and people turn
 * up, and what does not show is done less often. `Graphics` decides. Nobody who is in view disappears for it.
 */
export const thrift = { level: 0, get share() { return 1 - 0.22 * thrift.level } }
