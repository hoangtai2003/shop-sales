const icon = (d) => function Icon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.1"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  )
}
export const CrossIcon = icon('M4 4l10 10M14 4L4 14')
export const PreviousIcon = icon('M11 4L6 9l5 5')
export const NextIcon = icon('M7 4l5 5-5 5')
