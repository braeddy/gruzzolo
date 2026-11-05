import { useSyncExternalStore } from 'react'

// «Annulla» dopo un'azione rapida: invece di chiedere conferma prima, si fa subito e si può tornare indietro per qualche secondo.

export interface UndoOffer {
  text: string
  undo: () => unknown
}

let current: UndoOffer | null = null
let timer: ReturnType<typeof setTimeout> | undefined
const listeners = new Set<() => void>()

function set(next: UndoOffer | null) {
  current = next
  listeners.forEach((l) => l())
}

export function offerUndo(text: string, undo: () => unknown, ms = 7000) {
  clearTimeout(timer)
  set({ text, undo })
  timer = setTimeout(() => set(null), ms)
}

export function dismissUndo() {
  clearTimeout(timer)
  set(null)
}

export async function runUndo() {
  const offer = current
  dismissUndo()
  await offer?.undo()
}

export function useUndoOffer() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => current,
  )
}
