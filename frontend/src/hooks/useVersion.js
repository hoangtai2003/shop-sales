import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { api } from '../api/client.js'
import { useConnected } from '../api/connection.js'
import { deviceToday } from '../utils/dates.js'

const EVERY = 3000

const versionQuery = {
  queryKey: ['version'],
  queryFn: ({ signal }) => api.version(signal),
  refetchInterval: EVERY, // trang bị ẩn thì tự dừng
  refetchOnWindowFocus: 'always',
}

/** Hỏi /version; số đếm đổi, sang ngày mới hoặc vừa có mạng lại thì tải lại màn hình đang mở (NFR-02, FR-44). */
export function useAutoReload() {
  const client = useQueryClient()
  const connected = useConnected()
  const { data } = useQuery(versionQuery)
  const seen = data && `${data.version} ${data.today}`
  const wasConnected = useRef(true)

  useEffect(() => {
    // Cả lần đầu cũng tải lại: dữ liệu có thể đã đổi giữa lúc tải màn hình và lúc nhận số đếm
    if (seen) reloadAll(client)
  }, [seen, client])

  useEffect(() => {
    if (connected && !wasConnected.current) reloadAll(client)
    wasConnected.current = connected
  }, [connected, client])
}

/** Màn hình đang mở tải lại ngay; màn hình khác tải lại khi được mở. */
export const reloadAll = (client) =>
  client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'version' })

/** Hôm nay theo máy chủ. */
export function useToday() {
  const { data } = useQuery({ ...versionQuery, refetchInterval: false, refetchOnMount: false, refetchOnWindowFocus: false })
  return data?.today || deviceToday()
}
