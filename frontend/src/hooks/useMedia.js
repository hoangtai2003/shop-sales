import { useSyncExternalStore } from 'react'

const wide = window.matchMedia('(min-width: 900px)')
const subscribe = (f) => {
  wide.addEventListener('change', f)
  return () => wide.removeEventListener('change', f)
}

/** Từ 900 px dùng bố cục máy tính (FR-42). */
export const useIsDesktop = () => useSyncExternalStore(subscribe, () => wide.matches)
