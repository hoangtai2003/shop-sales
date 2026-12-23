import { useSyncExternalStore } from 'react'

// Còn nối được với máy chủ không, theo kết quả của yêu cầu gần nhất (FR-44)
let connected = true
const listeners = new Set()

export function reportConnection(ok) {
  if (ok === connected) return
  connected = ok
  listeners.forEach((f) => f())
}

const subscribe = (f) => {
  listeners.add(f)
  return () => listeners.delete(f)
}

export const useConnected = () => useSyncExternalStore(subscribe, () => connected)
