import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../api/client.js'
import { ErrorNote, Skeleton } from '../../components/Status.jsx'
import { clearEdit, draftFromOrder, readEdit, readNew } from '../../hooks/useDraft.js'
import { SellForm } from './SellForm.jsx'

/** Chọn đơn để nhập: đơn mới, hoặc đơn trong ?sua=. Đơn mới đang dở vẫn được cất trong lúc sửa (FR-48). */
export function Sell() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [saved, setSaved] = useState(null)
  const code = params.get('sua')
  const editing = readEdit()

  const order = useQuery({
    queryKey: ['orders', 'detail', code],
    queryFn: ({ signal }) => api.order(code, signal),
    enabled: !!code,
  })

  const leaveEdit = () => {
    clearEdit()
    navigate('/ban-hang', { replace: true })
  }

  if (!code) {
    // Đang sửa dở mà sang màn khác rồi quay lại
    if (editing) return <Navigate to={`/ban-hang?sua=${encodeURIComponent(editing.code)}`} replace />
    return <SellForm key="new" initial={readNew} saved={saved} onSaved={setSaved} />
  }

  const blocked = order.data && !order.data.editable
    ? `Đơn ${code} ${order.data.cancelled_at ? 'đã hủy' : 'là đơn của ngày trước'} nên không sửa được.`
    : order.error && order.error.status === 404 ? `Không tìm thấy đơn ${code}.` : null
  const mine = editing?.code === code ? editing : null
  if (blocked || (order.error && !mine)) {
    return (
      <main className="page notice">
        <ErrorNote onRetry={blocked ? null : () => order.refetch()}>{blocked || order.error.message}</ErrorNote>
        <button type="button" className="btn btn--main" onClick={leaveEdit}>Về đơn đang nhập</button>
      </main>
    )
  }
  // Bắt đầu sửa thì phải chờ bản mới nhất, không lấy bản cũ trong bộ nhớ đệm kẻo lưu đè lên thay đổi sau đó
  if (!mine && (!order.data || order.isFetching)) return <main className="page"><Skeleton /></main>
  return (
    <SellForm key={code} initial={() => mine || draftFromOrder(order.data)} saved={null}
      onSaved={(message) => { setSaved(message); leaveEdit() }} onLeaveEdit={leaveEdit} />
  )
}
