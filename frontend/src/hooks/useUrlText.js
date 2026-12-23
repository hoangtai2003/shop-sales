import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

/** Ô tìm nằm trên địa chỉ trang: gõ thì hiện ngay, địa chỉ đổi theo sau khi ngừng gõ. */
export function useUrlText(name, delay = 250) {
  const [params, setParams] = useSearchParams()
  const inUrl = params.get(name) || ''
  const [text, setText] = useState(inUrl)
  const pushed = useRef(inUrl)

  useEffect(() => {
    // Địa chỉ đổi từ nơi khác, ví dụ bấm Quay lại
    if (inUrl !== pushed.current) {
      pushed.current = inUrl
      setText(inUrl)
    }
  }, [inUrl])

  useEffect(() => {
    if (text === pushed.current) return
    const t = setTimeout(() => {
      pushed.current = text
      setParams((p) => {
        if (text) p.set(name, text)
        else p.delete(name)
        return p
      }, { replace: true })
    }, delay)
    return () => clearTimeout(t)
  }, [text, name, delay, setParams])

  return [text, setText, inUrl]
}
