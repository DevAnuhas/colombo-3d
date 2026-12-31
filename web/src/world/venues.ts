/** Where the parties of Port City are. The stage stands at the point and faces along the heading, towards the crowd. */
export interface Venue { x: number; z: number; heading: number }

/** On Golden Beach, with the marina and the towers of Galle Face behind it. */
export const beach: Venue = { x: -1286, z: 116, heading: -Math.PI / 2 }
/** In a shed between containers, among the empty plots of the north. `x` and `z` are its back wall; the gate is at the other end. */
export const yard: Venue = { x: -1412, z: -1420, heading: -Math.PI / 2 }
export const SHED = { wide: 26, deep: 40, high: 7.4, gate: 7 }

/** Metres ahead and to the right of a venue, in the world. */
export const from = ({ x, z, heading }: Venue, ahead: number, right: number): [x: number, z: number] => [x + Math.sin(heading) * ahead + Math.cos(heading) * right, z - Math.cos(heading) * ahead + Math.sin(heading) * right]
