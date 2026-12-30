/** Speech bubbles over the heads of whoever is talking: always for those who like captions, and for anybody else when there is no voice to hear. */
import { Vector3, type PerspectiveCamera } from 'three'
import type { Sandbox } from '../game/Sandbox'
import type { Speech } from '../game/Talk'
import type { Settings } from '../game/Save'

const at = new Vector3(), EDGE = 12

export function createSpeech(root: HTMLElement, settings: Settings) {
  const box = document.createElement('div'), bubbles = new Map<Speech, HTMLElement>()
  box.className = 'speech'
  root.prepend(box) // under everything else
  const write = ({ line: [si, en] }: Speech) => {
    const bubble = document.createElement('div'), words = settings.captions === 'Off' ? 'Both' : settings.captions
    for (const [lang, text] of [['si', si], ['en', en]] as const) {
      if (words === (lang === 'si' ? 'English' : 'Sinhala')) continue
      const p = document.createElement('p')
      p.lang = lang
      p.textContent = text
      bubble.append(p)
    }
    return box.appendChild(bubble)
  }
  return {
    update(game: Sandbox, camera: PerspectiveCamera) {
      const { talk, fields, over } = game, { clientWidth: wide, clientHeight: high } = root
      for (const [speech, bubble] of bubbles) if (over || !talk.now.includes(speech)) { bubble.remove(); bubbles.delete(speech) }
      if (over) return
      for (const speech of talk.now) {
        let bubble = bubbles.get(speech)
        if (!bubble && settings.captions === 'Off' && (speech.heard ?? speech.time < 1)) continue
        if (!bubble) bubbles.set(speech, (bubble = write(speech)))
        const { who, lift, time, lasts } = speech
        at.set(who.x, fields.rise(who.x, who.z, who.y) + fields.height(who.x, who.z, who.y) + lift, who.z)
        const far = at.distanceTo(camera.position)
        at.project(camera)
        const hidden = at.z > 1 || Math.abs(at.x) > 1.15 || Math.abs(at.y) > 1.3
        if (bubble.hidden !== hidden) bubble.hidden = hidden
        if (hidden) continue
        const scale = Math.max(0.72, Math.min(1, 9 / far)), { offsetWidth: w, offsetHeight: h } = bubble, half = (w * scale) / 2 + EDGE
        const x = Math.max(half, Math.min(wide - half, (at.x * 0.5 + 0.5) * wide)), y = Math.max(h * scale + EDGE, Math.min(high - EDGE, (0.5 - at.y * 0.5) * high))
        bubble.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%) scale(${scale.toFixed(3)})`
        bubble.style.opacity = Math.max(0, Math.min(1, time * 8, (lasts - time) * 4)).toFixed(2)
      }
    },
  }
}
