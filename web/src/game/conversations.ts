/** Everything people talk about, as short scenes: with the player, with each other and on the phone. The latest are in script.json. */
import { chats, halts, local, showers, type Exchange, type Line } from './lines'
import script from './script.json'
import type { Voice } from './voices'

/** When it fits. `bus` and `cart` are places to stand at, `any` is any time and anywhere. */
export type When = 'any' | 'rain' | 'night' | 'morning' | 'evening' | 'bus' | 'cart'
export interface Turn { by: Voice; line: Line; how: string }
export interface Scene {
  id: string
  /** With the player, two strangers, one on the phone, or a way of ending it. */
  kind: 'chat' | 'pair' | 'phone' | 'bye'
  /** The strangers in it. */
  voices: Voice[]
  when: When
  cart?: string
  /** Only in this part of the city. */
  district?: string
  turns: Turn[]
}
export const people: Voice[] = ['man-0', 'man-1', 'woman-0', 'woman-1']

const old = (name: string, list: Exchange[], when: When, district?: string): Scene[] => list.flatMap(([ask, answer], i) => people.map((voice) => ({
  id: `${name}-${i}`, kind: 'chat', voices: [voice], when, district, turns: [{ by: 'hero', line: ask, how: 'casual, friendly' }, { by: voice, line: answer, how: 'casual, friendly' }],
})))
export const scenes: Scene[] = [
  ...old('small-talk', chats, 'any'), ...old('halt', halts, 'bus'), ...old('shower', showers, 'rain'), ...Object.entries(local).flatMap(([district, list]) => old(district, list, 'any', district)),
  ...(script as unknown as (Omit<Scene, 'turns'> & { turns: { by: Voice; si: string; en: string; how: string }[] })[]).map((s) => ({ ...s, turns: s.turns.map(({ by, si, en, how }) => ({ by, line: [si, en] as const, how })) })),
]
const topics = (a: Voice, b: Voice) => scenes.filter((s) => s.kind === 'pair' && s.when === 'any' && s.voices.includes(a) && s.voices.includes(b)).length
/** Whether two people have enough to talk about to walk together. */
export const friends = (a: Voice, b: Voice) => a !== b && topics(a, b) > 1
