import { useEffect } from 'react'

/** Press 1, 2, 3... to choose an answer. Ignored while typing somewhere. */
export function useNumberKeys(count: number, onPress: (index: number) => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as HTMLElement).closest('input, textarea, select, .cm-editor, dialog')) return
      const i = Number(e.key) - 1
      if (!Number.isInteger(i) || i < 0 || i >= count) return
      e.preventDefault()
      onPress(i)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
}
