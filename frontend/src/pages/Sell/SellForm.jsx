import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { emptyDraft, useDraft } from '../../hooks/useDraft.js'
import { useIsDesktop } from '../../hooks/useMedia.js'
import { reloadAll } from '../../hooks/useVersion.js'
import { allLines, clearTyped, payment, savedMessage, typedLine } from './order.js'
import { saveOrder } from './saveOrder.js'
import { SellDesktop } from './SellDesktop.jsx'
import { SellMobile } from './SellMobile.jsx'

/** Trạng thái và thao tác của một đơn đang nhập, dùng chung cho hai bố cục. */
export function SellForm({ initial, saved, onSaved, onLeaveEdit }) {
  const [draft, change] = useDraft(initial)
  const [remindName, setRemindName] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const busy = useRef(false)
  const client = useQueryClient()
  const navigate = useNavigate()
  const paying = !!useLocation().state?.pay
  const isDesktop = useIsDesktop()
  const pay = payment(draft)
  const refs = {
    name: useRef(null), quantity: useRef(null), price: useRef(null), received: useRef(null), customer: useRef(null),
  }
  const focus = (field) => refs[field].current?.focus()

  // Lưu xong, ô nhập mở khóa trở lại rồi mới đặt được con trỏ
  const refocus = useRef(false)
  useEffect(() => {
    if (!saving && refocus.current && isDesktop) refs.name.current?.focus()
    if (!saving) refocus.current = false
  })

  /** Đưa dòng đang gõ vào đơn. Trả về false nếu còn thiếu tên hoặc giá (FR-06). */
  const addLine = () => {
    if (pay.noName) {
      setRemindName(true)
      focus('name')
      return false
    }
    if (pay.noPrice) {
      focus('price')
      return false
    }
    if (typedLine(draft)) {
      change((d) => ({ lines: allLines(d), ...clearTyped, received: d.method === 'credit' ? d.received : '' }))
      onSaved(null)
    }
    setRemindName(false)
    return true
  }

  const save = async () => {
    if (busy.current) return
    if (pay.blocked) {
      if (pay.noName) addLine()
      return
    }
    busy.current = true
    setSaving(true)
    setError(null)
    try {
      const order = await saveOrder(draft, change)
      client.setQueryData(['orders', 'detail', order.order_code], order)
      const message = savedMessage(order, pay.given, !!draft.code)
      reloadAll(client)
      refocus.current = true
      if (!draft.code) {
        change(emptyDraft())
        if (paying) navigate('/ban-hang', { replace: true })
      }
      onSaved(message)
    } catch (e) {
      setError(e)
    } finally {
      busy.current = false
      setSaving(false)
    }
  }

  const notSaved = error && (error.status === 0 ? 'Chưa lưu được đơn. Kiểm tra mạng rồi bấm Thử lại.'
    : error.status >= 500 ? 'Chưa lưu được đơn. Máy chủ đang bận, hãy bấm Thử lại.' : `Chưa lưu được đơn. ${error.message}`)

  const form = {
    draft, change, pay, refs, focus, addLine, save, saving, notSaved, paying,
    remindName: remindName && pay.noName,
    saveLabel: saving ? 'Đang lưu…' : pay.blocked || (notSaved && (error.status === 0 || error.status >= 500) ? 'Thử lại'
      : draft.code ? 'Lưu thay đổi' : 'Lưu đơn'),
    title: draft.code ? `Sửa đơn ${draft.code}` : 'Khách đang mua',
    saved: saved && (saved.edited || !draft.lines.length) ? saved : null,
    onEditSaved: () => navigate(`/ban-hang?sua=${encodeURIComponent(saved.code)}`),
    onLeaveEdit,
    clearAll: () => { change(emptyDraft()); setError(null) },
    chooseMethod: (method) => {
      change({ method, received: '' })
      if (method === 'credit') setTimeout(() => focus('customer'))
    },
  }
  return isDesktop ? <SellDesktop {...form} /> : <SellMobile {...form} />
}
