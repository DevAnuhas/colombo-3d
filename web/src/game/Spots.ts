/** Places that are always there: cash machines, ammunition, and where one wakes up after things went wrong. */
import type { Markers } from '../render/Markers'
import type { Collision } from '../ride/Collision'
import type { Folk } from './Folk'
import type { Blip } from './Jobs'
import { along, bearing, distance, type Point, type Roads } from './Roads'

export const ROUNDS = 24, PRICE = 600
const tills: Point[] = [{ x: 98, z: 470 }, { x: -190, z: -560 }, { x: 655, z: -1010 }, { x: 640, z: 470 }, { x: 1500, z: 60 }, { x: 400, z: 1190 }, { x: 1090, z: 1000 }, { x: 640, z: 1720 }, { x: 1996, z: 1164 }, { x: 2050, z: 1852 }, { x: 840, z: 2500 }, { x: 2430, z: 2451 }, { x: 1658, z: 3260 }, { x: 1048, z: 3640 }]
const counters: Point[] = [{ x: 860, z: -1120 }, { x: 760, z: 600 }, { x: 900, z: 2700 }, { x: 1700, z: 2100 }]
export const hospital: Point = { x: 1006, z: 829 }, station: Point = { x: -110, z: -873 }
/** Where a helicopter waits, and its colour. */
export const pads: (Point & { heading: number; color: string })[] = [
  { x: 40, z: 432, heading: 0.35, color: '#b3202a' }, { x: -234, z: -541, heading: 2.4, color: '#1d4f86' }, { x: 1545, z: 155, heading: 1.2, color: '#5b2a86' }, { x: 1153, z: 660, heading: 3.6, color: '#137a63' },
  { x: 1742, z: 1728, heading: 5.5, color: '#b3202a' }, { x: 2194, z: 2382, heading: 0.9, color: '#1d4f86' }, { x: 993, z: 3370, heading: 4.4, color: '#c46a12' },
]
type Spot = Point & { kind: 'atm' | 'ammo'; heading: number; ready: boolean }

export class Spots {
  readonly list: Spot[]
  constructor(private roads: Roads, private folk: Folk, private collision: Collision, private markers: Markers) {
    const put = (kind: Spot['kind']) => (p: Point): Spot => ({ ...roads.kerb(p), kind, ready: false })
    this.list = [...tills.map(put('atm')), ...counters.map(put('ammo'))]
  }
  /** The pavement is only known where the map has loaded. */
  settle(player: Point) {
    let changed = false
    for (const spot of this.list) {
      if (spot.ready || distance(spot, player) > 260) continue
      for (let i = 0; i < 14 && !spot.ready; i++) {
        const road = this.roads.kerb(along(spot, spot.heading, (i % 2 ? -4 : 4) * Math.ceil(i / 2))), at = this.folk.waitingSpot(road, road.heading)
        if (at === road || this.collision.circle(at.x, at.z, 0.7)) continue
        Object.assign(spot, { x: at.x, z: at.z, heading: bearing(at, road), ready: true })
      }
      if (!spot.ready) continue
      if (spot.kind === 'atm') this.collision.addPosts('tills', [spot.x, spot.z, 0.42])
      changed = true
    }
    if (changed) this.markers.machines(this.list.filter((s) => s.ready && s.kind === 'atm'))
  }
  /** Within arm's reach. */
  at(p: Point & { y?: number }) { return (p.y ?? 0) > 3 ? undefined : this.list.find((s) => s.ready && distance(s, p) < (s.kind === 'atm' ? 1.5 : 1.2)) }
  get blips(): Blip[] {
    return [
      ...pads.map(({ x, z }) => ({ x, z, icon: 'helicopter' as const, label: 'Helicopter' })),
      ...this.list.map(({ x, z, kind }) => ({ x, z, icon: kind, label: kind === 'atm' ? 'Cash machine' : 'Ammunition' })),
      { ...hospital, icon: 'hospital', label: 'Hospital' }, { ...station, icon: 'station', label: 'Police station' },
    ]
  }
}
