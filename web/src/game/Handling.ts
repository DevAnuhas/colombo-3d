export const handling = {
  // Metres as built by pipeline/models: a vehicle is `2 * (radius + span)` long and `2 * radius` wide. `grip` is how many g
  // of cornering the tyres hold, `tall` where the roof is, `tough` how much of a beating it takes.
  tuktuk: { label: 'Tuk-tuk', mass: 430, force: 2300, max: 19, base: 1.98, radius: 0.7, span: 0.62, lock: 0.6, grip: 1.15, tall: 1.75, tough: 0.8 },
  hatch: { label: 'Hatchback', mass: 1080, force: 7400, max: 38, base: 2.42, radius: 0.86, span: 1.06, lock: 0.6, grip: 1.45, tall: 1.45, tough: 1 },
  sedan: { label: 'Sedan', mass: 1320, force: 9900, max: 44, base: 2.73, radius: 0.86, span: 1.38, lock: 0.59, grip: 1.5, tall: 1.45, tough: 1.1 },
  van: { label: 'Van', mass: 1000, force: 5400, max: 30, base: 1.85, radius: 0.76, span: 0.92, lock: 0.55, grip: 1.2, tall: 1.85, tough: 1 },
  'ctb-bus': { label: 'CTB bus', mass: 9700, force: 33000, max: 24, base: 5.6, radius: 1.26, span: 4.17, lock: 0.74, grip: 0.95, tall: 3, tough: 3.2 },
  scooter: { label: 'Scooter', mass: 175, force: 1150, max: 27, base: 1.34, radius: 0.37, span: 0.53, lock: 0.55, grip: 1.3, tall: 1.1, tough: 0.5 },
  police: { label: 'Police bike', mass: 300, force: 2700, max: 46, base: 1.54, radius: 0.42, span: 0.53, lock: 0.55, grip: 1.55, tall: 1.2, tough: 0.7 },
  // Built in code by render/helicopter. The capsule is its cabin; game/Helicopter knows about the tail and the blades.
  helicopter: { label: 'Helicopter', mass: 1400, force: 0, max: 58, base: 2.2, radius: 1.1, span: 1.5, lock: 0.5, grip: 1, tall: 2.6, tough: 1.3 },
}
export type Kind = keyof typeof handling
/** How well tyres hold, from 0 to 1: less in the rain. */
export const road = { hold: 1 }
/** On two wheels: it leans into a bend, and whoever rides it shows. */
/** The others are open at the sides. */
export const hasDoors = (kind: Kind) => kind === 'hatch' || kind === 'sedan' || kind === 'van'
export const bike = (kind: Kind) => kind === 'scooter' || kind === 'police'
/** It leaves the ground. */
export const flies = (kind: Kind | null) => kind === 'helicopter'
export type Spec = (typeof handling)[Kind]
export interface Driver {
  x: number
  /** Height of the bridge or flyover it is on. */
  y?: number
  z: number
  heading: number
  speed: number
  steer: number
  braking: boolean
  /** Only for what flies: then `y` is where its skids are. */
  air?: { pitch: number; roll: number; rotor: number; angle: number; landed: boolean }
}
/**
 * What is under a point: how far a bridge lifts the street, and how much higher the ground is than the street. `near` is
 * how high the thing itself is: on a flyover it stands on the deck, below one on the street.
 */
export interface Ground { rise(x: number, z: number, near: number | undefined): number; height(x: number, z: number, near: number | undefined): number }
export type Car = Driver & { kind: Kind; color: string }
export const paint = '#cb241f'
