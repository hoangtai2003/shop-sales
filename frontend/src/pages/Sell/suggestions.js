import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { api } from '../../api/client.js'
import { useDebounced } from '../../hooks/useDebounced.js'
import { nameKey } from '../../utils/text.js'

/** Gợi ý theo tên đang gõ, hoặc theo giá khi chưa có tên (FR-02, FR-03). */
export function useProductSuggestions({ name, price }) {
  const q = useDebounced(name.trim())
  const samePrice = useDebounced(q ? '' : price)
  const { data } = useQuery({
    queryKey: ['products', 'suggest', q, samePrice],
    queryFn: ({ signal }) => api.suggestProducts(q ? { q } : { price: samePrice }, signal),
    enabled: !!(q || samePrice),
    placeholderData: keepPreviousData,
  })
  if (name.trim()) return q ? (data || []).filter((p) => nameKey(p.name) !== nameKey(name)).slice(0, 6) : []
  return price && samePrice ? (data || []).filter((p) => p.sale_price === Number(price)).slice(0, 3) : []
}

/** Gõ đúng tên có sẵn rồi nhấn Enter thì điền giá, kể cả khi gợi ý chưa kịp hiện. */
export async function findByName(client, name) {
  try {
    const found = await client.fetchQuery({
      queryKey: ['products', 'suggest', name.trim(), ''],
      queryFn: ({ signal }) => api.suggestProducts({ q: name.trim() }, signal),
    })
    return found.find((p) => nameKey(p.name) === nameKey(name))
  } catch {
    return undefined // không có gợi ý thì người bán tự gõ giá
  }
}

export function useCustomerSuggestions(customer, enabled) {
  const q = useDebounced(customer.trim())
  const { data } = useQuery({
    queryKey: ['customers', 'suggest', q],
    queryFn: ({ signal }) => api.suggestCustomers(q, signal),
    enabled,
    placeholderData: keepPreviousData,
  })
  return (data || []).filter((c) => nameKey(c.name) !== nameKey(customer)).slice(0, 4)
}
