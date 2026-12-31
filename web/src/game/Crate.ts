/** The player's own music for the parties. The files stay in this browser: they are never sent anywhere. */
const PLACE = 'colombo-crate'

function shelf<T>(does: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((done, fail) => {
    const open = indexedDB.open('colombo', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('crate')
    open.onerror = () => fail(open.error)
    open.onsuccess = () => {
      const work = open.result.transaction('crate', 'readwrite'), asked = does(work.objectStore('crate'))
      work.oncomplete = () => { open.result.close(); done(asked.result) }
      work.onerror = work.onabort = () => { open.result.close(); fail(work.error) }
    }
  })
}
/** Whether this browser can play it. */
const plays = (file: File) => new Promise<boolean>((done) => {
  const tape = new Audio(), url = URL.createObjectURL(file), end = (ok: boolean) => { URL.revokeObjectURL(url); done(ok) }
  tape.onloadedmetadata = () => end(tape.duration > 1)
  tape.onerror = () => end(false)
  tape.src = url
})

export class Crate {
  files: File[] = []
  /** Which one is on, and how far it is: the next party goes on from there. */
  at = { n: 0, time: 0 }
  /** What is in it by now. */
  readonly ready: Promise<void>
  constructor() {
    this.ready = shelf<File[] | undefined>((s) => s.get('files')).then((files) => {
      if (this.files.length || !files?.length) return
      this.files = files
      const { n = 0, time = 0 } = JSON.parse(localStorage.getItem(PLACE) ?? '{}')
      if (n < files.length) this.at = { n, time }
    }).catch(() => {})
  }
  /** Says how many of them do not play here, and whether the rest will still be here next time. */
  async put(files: File[]) {
    const good = await Promise.all(files.map(plays)), kept = files.filter((_, i) => good[i])
    if (!kept.length) return { bad: files.length, stays: true }
    this.files = kept
    this.at = { n: 0, time: 0 }
    this.save()
    return { bad: files.length - kept.length, stays: await shelf((s) => s.put(kept, 'files')).then(() => true, () => false) }
  }
  async empty() {
    this.files = []
    this.at = { n: 0, time: 0 }
    try { localStorage.removeItem(PLACE) } catch { /* private mode */ }
    await shelf((s) => s.delete('files')).catch(() => {})
  }
  next() { this.at = { n: (this.at.n + 1) % this.files.length, time: 0 }; this.save() }
  save() { try { localStorage.setItem(PLACE, JSON.stringify(this.at)) } catch { /* private mode */ } }
  get title() { return this.files[this.at.n]?.name.replace(/\.\w{2,4}$/, '').replace(/_/g, ' ') ?? '' }
}
