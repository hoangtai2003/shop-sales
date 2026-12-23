import { useEffect, useState } from 'react'

/** Giá trị sau khi người dùng ngừng gõ một lúc. */
export function useDebounced(value, delay = 150) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return settled
}
