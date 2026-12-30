/** Who speaks with which voice, and where the recording of a line is. pipeline/voices.mjs makes them. */
import { persona, type Look, type Role } from '../render/wardrobe'

export type Voice = 'hero' | 'officer' | 'man-0' | 'man-1' | 'woman-0' | 'woman-1'

/** Whose clothes say how old they are: the older voice for a sarong or a saree. The others may have either. */
const dressed: Record<Look, readonly Voice[]> = {
  office: ['man-0'], casual: ['man-0', 'man-1'], polo: ['man-1', 'man-0'], sarong: ['man-1'], player: ['hero'], officer: ['officer'],
  saree: ['woman-1'], frock: ['woman-0'], kurta: ['woman-0', 'woman-1'], abaya: ['woman-1', 'woman-0'],
}
/** Always the same voice for the same person. */
export function voiceOf(as: number, role: Role | 'officer'): Voice {
  if (role === 'officer') return 'officer'
  const list = dressed[persona(as, role).look]
  return list[as % list.length]
}
/** The name of a recording. It comes from the words, so a line that was changed has none until it is spoken again. */
export function recording(voice: Voice, words: string) {
  let n = 0x811c9dc5
  for (let i = 0; i < words.length; i++) n = Math.imul(n ^ words.charCodeAt(i), 0x01000193)
  return `${voice}-${(n >>> 0).toString(36)}`
}
