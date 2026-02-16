import { Outlet, NavLink, useLocation } from 'react-router-dom'
import { Home, Shield, Settings } from 'lucide-react'
import { cn } from '@/lib/utils'

const navItems = [
  { path: '/', icon: Home, label: '首页' },
  { path: '/approvals', icon: Shield, label: '授权' },
  { path: '/settings', icon: Settings, label: '设置' },
]

export default function Layout() {
  const location = useLocation()

  return (
    <div className="h-[600px] flex flex-col bg-dark-900">
      {/* 主内容区 */}
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>

      {/* 底部导航 - 固定在底部 */}
      <nav className="flex-shrink-0 bg-dark-800 border-t border-dark-700 px-4 py-2">
        <div className="flex items-center justify-around">
          {navItems.map(({ path, icon: Icon, label }) => {
            const isActive = location.pathname === path
            return (
              <NavLink
                key={path}
                to={path}
                className={cn(
                  'flex flex-col items-center gap-1 px-4 py-2 rounded-xl transition-all',
                  isActive
                    ? 'text-primary-400'
                    : 'text-dark-500 hover:text-dark-300'
                )}
              >
                <Icon size={20} />
                <span className="text-xs">{label}</span>
              </NavLink>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
