const icon = (d) => function Icon() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.1"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  )
}
export const CrossIcon = icon('M4 4l10 10M14 4L4 14')
export const MinusIcon = icon('M4 9h10')
export const PlusIcon = icon('M9 4v10M4 9h10')
export const PreviousIcon = icon('M11 4L6 9l5 5')
export const NextIcon = icon('M7 4l5 5-5 5')

export function BackspaceIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 5h11v14H9l-6-7zM12 9.5l5 5M17 9.5l-5 5" /></svg>
  )
}

export function MenuIcon({ d }) {
  return (
    <svg className="menu__icon" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
  )
}
