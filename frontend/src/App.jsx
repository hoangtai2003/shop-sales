import { useEffect } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useConnected } from './api/connection.js'
import { useAutoReload } from './hooks/useVersion.js'
import { Debts } from './pages/Debts/Debts.jsx'
import { Orders } from './pages/Orders/Orders.jsx'
import { Products } from './pages/Products/Products.jsx'
import { Reports } from './pages/Reports/Reports.jsx'
import { Sell } from './pages/Sell/Sell.jsx'
import { Today } from './pages/Today/Today.jsx'

const SCREENS = [
  { path: '/ban-hang', name: 'Bán hàng', Page: Sell },
  { path: '/hom-nay', name: 'Hôm nay', Page: Today },
  { path: '/bao-cao', name: 'Báo cáo', Page: Reports },
  { path: '/so-don', name: 'Sổ đơn', Page: Orders },
  { path: '/so-no', name: 'Sổ nợ', Page: Debts },
  { path: '/san-pham', name: 'Sản phẩm', Page: Products },
]

export function App() {
  useAutoReload()
  const connected = useConnected()
  const { pathname, state } = useLocation()
  const screen = SCREENS.find((s) => s.path === pathname)

  useEffect(() => {
    document.title = screen ? `${screen.name} · Sổ bán hàng` : 'Sổ bán hàng'
  }, [screen])

  return (
    <div className={`app ${state?.pay ? 'app--paying' : ''}`}>
      <nav className="menu" aria-label="Màn hình">
        {SCREENS.map((s) => <NavLink key={s.path} to={s.path} className="menu__item">{s.name}</NavLink>)}
      </nav>
      {!connected && <div className="offline" role="alert">Mất kết nối. Số liệu đang xem có thể đã cũ.</div>}
      <Routes>
        {SCREENS.map(({ path, Page }) => <Route key={path} path={path} element={<Page />} />)}
        <Route path="*" element={<Navigate to="/ban-hang" replace />} />
      </Routes>
    </div>
  )
}
