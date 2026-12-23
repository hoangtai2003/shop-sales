import { useEffect } from 'react'
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { useConnected } from './api/connection.js'
import logoMark from './assets/logo-mark.svg'
import logo from './assets/logo.svg'
import { MenuIcon } from './components/Icons.jsx'
import { useAutoReload } from './hooks/useVersion.js'
import { Debts } from './pages/Debts/Debts.jsx'
import { Orders } from './pages/Orders/Orders.jsx'
import { Products } from './pages/Products/Products.jsx'
import { Reports } from './pages/Reports/Reports.jsx'
import { Sell } from './pages/Sell/Sell.jsx'
import { Today } from './pages/Today/Today.jsx'

const SCREENS = [
  { path: '/ban-hang', name: 'Bán hàng', icon: 'M3 4h2l2 10h9l2-7H6M8.5 18h.01M15 18h.01', Page: Sell },
  { path: '/hom-nay', name: 'Hôm nay', icon: 'M4 5h14v13H4zM4 9h14M8 3v4M14 3v4', Page: Today },
  { path: '/bao-cao', name: 'Báo cáo', icon: 'M4 18h14M6 15v-4M11 15V5M16 15V8', Page: Reports },
  { path: '/so-don', name: 'Sổ đơn', icon: 'M5 3h12v16l-3-2-3 2-3-2-3 2zM8 8h6M8 12h6', Page: Orders },
  { path: '/so-no', name: 'Sổ nợ', icon: 'M11 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6M5 18c0-3 2.7-5 6-5s6 2 6 5', Page: Debts },
  { path: '/san-pham', name: 'Sản phẩm', icon: 'M11 3l7 4v8l-7 4-7-4V7zM4 7l7 4 7-4M11 11v8', Page: Products },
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
        {/* Menu hẹp chỉ đủ chỗ cho hình chảo; điện thoại không hiện logo */}
        <picture className="menu__logo">
          <source media="(min-width: 1200px)" srcSet={logo} />
          <img src={logoMark} alt="Hoan Thơm" />
        </picture>
        {SCREENS.map((s) => (
          <NavLink key={s.path} to={s.path} className="menu__item"><MenuIcon d={s.icon} /><span>{s.name}</span></NavLink>
        ))}
      </nav>
      <div className="content">
        {!connected && <div className="offline" role="alert">Mất kết nối. Số liệu đang xem có thể đã cũ.</div>}
        <Routes>
          {SCREENS.map(({ path, Page }) => <Route key={path} path={path} element={<Page />} />)}
          <Route path="*" element={<Navigate to="/ban-hang" replace />} />
        </Routes>
      </div>
    </div>
  )
}
