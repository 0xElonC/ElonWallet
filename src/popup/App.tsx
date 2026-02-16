import { useEffect, useState } from 'react'
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import Layout from './components/Layout'
import Home from './pages/Home'
import Approvals from './pages/Approvals'
import Sign from './pages/Sign'
import Settings from './pages/Settings'
import Welcome from './pages/Welcome'
import Connect from './pages/Connect'
import Unlock from './pages/Unlock'
import { useWalletStore } from '@/lib/store'
import { keyring } from '@/lib/keyring'

function App() {
  const navigate = useNavigate()
  const { isInitialized, isUnlocked, initialize } = useWalletStore()
  const [hasWallet, setHasWallet] = useState<boolean | null>(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    const init = async () => {
      await initialize()
      const exists = await keyring.hasWallet()
      setHasWallet(exists)
      setChecking(false)
    }
    init()
  }, [initialize])

  // 检查是否需要重定向
  useEffect(() => {
    if (checking) return

    const path = window.location.hash.slice(1) || '/'
    
    // 如果是签名或连接页面，不重定向
    if (path.startsWith('/sign') || path.startsWith('/connect')) {
      return
    }

    // 没有钱包，去创建
    if (!hasWallet) {
      navigate('/welcome')
      return
    }

    // 有钱包但未解锁，去解锁
    if (hasWallet && !isUnlocked) {
      navigate('/unlock')
      return
    }
  }, [checking, hasWallet, isUnlocked, navigate])

  if (checking) {
    return (
      <div className="min-h-[500px] flex items-center justify-center bg-dark-900">
        <Loader2 size={32} className="text-primary-400 animate-spin" />
      </div>
    )
  }

  return (
    <Routes>
      {/* 公开页面 */}
      <Route path="/welcome" element={<Welcome />} />
      <Route path="/unlock" element={<Unlock />} />
      
      {/* 签名和连接弹窗 */}
      <Route path="/sign" element={<Sign />} />
      <Route path="/connect" element={<Connect />} />
      
      {/* 需要解锁的页面 */}
      <Route element={<Layout />}>
        <Route path="/" element={<Home />} />
        <Route path="/approvals" element={<Approvals />} />
        <Route path="/settings" element={<Settings />} />
      </Route>
      
      {/* 默认重定向 */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

export default App
