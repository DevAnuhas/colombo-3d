/** Where the parties of Port City are. The stage stands at the point and faces along the heading, towards the crowd. */
export interface Venue { x: number; z: number; heading: number }

/** On Golden Beach, with the marina and the towers of Galle Face behind it. */
export const beach: Venue = { x: -1286, z: 116, heading: -Math.PI / 2 }
/** In a shed between containers, among the empty plots of the north. `x` and `z` are its back wall; the gate is at the other end. */
export const yard: Venue = { x: -1412, z: -1420, heading: -Math.PI / 2 }
/** On the lawn of Beach Park, which pipeline/common.py lays out. The stage looks south, towards the street and the lagoon. */
export const lawn: Venue = { x: -1470, z: -118, heading: Math.PI }
/** Metres ahead of that stage: the fence behind it, where the dance floor ends and the yard begins, and the gate. `wide` is from the middle to the fence. */
export const PARK = { wide: 35, back: -17, yard: 58, end: 104, gate: 4.5 }
export const SHED = { wide: 26, deep: 40, high: 7.4, gate: 7 }

/** Metres ahead and to the right of a venue, in the world. */
export const from = ({ x, z, heading }: Venue, ahead: number, right: number): [x: number, z: number] => [x + Math.sin(heading) * ahead + Math.cos(heading) * right, z - Math.cos(heading) * ahead + Math.sin(heading) * right]
