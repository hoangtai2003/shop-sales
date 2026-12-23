/** Khung chờ khi tải lần đầu, để không hiện số 0 (FR-43). */
export function Skeleton({ rows = 5 }) {
  return (
    <div className="skeleton" role="status">
      <span className="hidden">Đang tải</span>
      {Array.from({ length: rows }, (_, i) => <span key={i} className="skeleton__row" />)}
    </div>
  )
}

/** Lỗi luôn có chữ (FR-50). */
export function ErrorNote({ error, onRetry, children }) {
  if (!error && !children) return null
  return (
    <div className="error-note" role="alert">
      <span>{children || error.message}</span>
      {onRetry && <button type="button" className="btn btn--soft" onClick={onRetry}>Thử lại</button>}
    </div>
  )
}

/** Bọc phần cần dữ liệu: chờ, báo lỗi, hoặc hiện. Đang tải lại thì vẫn hiện số cũ. */
export function Loaded({ query, rows, children }) {
  if (query.data) return children(query.data)
  if (query.error) return <div className="pad-box"><ErrorNote error={query.error} onRetry={() => query.refetch()} /></div>
  return <Skeleton rows={rows} />
}
