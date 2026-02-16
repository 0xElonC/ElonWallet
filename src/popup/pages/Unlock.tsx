import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Shield, Eye, EyeOff, AlertCircle, Loader2 } from 'lucide-react'
import { useWalletStore } from '@/lib/store'
import { keyring } from '@/lib/keyring'

export default function Unlock() {
  const navigate = useNavigate()
  const { unlock, isLoading, error, clearError, checkUnlockStatus, unlockExpireTime, lastSelectedAddress } = useWalletStore()
  
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [localError, setLocalError] = useState('')

  // 检查是否在免密期内
  useEffect(() => {
    const checkAndAutoUnlock = async () => {
      if (unlockExpireTime && Date.now() < unlockExpireTime) {
        // 在免密期内，尝试自动恢复解锁状态
        const hasWallet = await keyring.hasWallet()
        if (hasWallet && keyring.getIsUnlocked()) {
          // keyring 仍然解锁状态，直接跳转
          const accounts = keyring.getAccounts()
          if (accounts.length > 0) {
            // 恢复账户状态
            let currentAddress = keyring.getCurrentAddress()
            if (lastSelectedAddress && accounts.some(a => a.address === lastSelectedAddress)) {
              currentAddress = lastSelectedAddress
              keyring.setCurrentAddress(lastSelectedAddress)
            }
            
            useWalletStore.setState({
              isUnlocked: true,
              accounts,
              currentAddress,
            })
            navigate('/')
            return
          }
        }
      }
    }
    
    checkAndAutoUnlock()
  }, [navigate, unlockExpireTime, lastSelectedAddress])

  const handleUnlock = async () => {
    if (!password) {
      setLocalError('请输入密码')
      return
    }

    try {
      clearError()
      setLocalError('')
      await unlock(password)
      navigate('/')
    } catch (e) {
      setLocalError((e as Error).message)
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleUnlock()
    }
  }

  const displayError = localError || error

  // 显示剩余免密时间
  const getRemainingTime = () => {
    if (!unlockExpireTime) return null
    const remaining = unlockExpireTime - Date.now()
    if (remaining <= 0) return null
    const minutes = Math.floor(remaining / 60000)
    const seconds = Math.floor((remaining % 60000) / 1000)
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
  }

  const remainingTime = getRemainingTime()

  return (
    <div className="min-h-[500px] flex flex-col p-4 animate-slide-up">
      <div className="flex-1 flex flex-col items-center justify-center">
        <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center mb-6">
          <Shield size={40} className="text-white" />
        </div>
        <h1 className="text-2xl font-bold text-white mb-2">欢迎回来</h1>
        <p className="text-dark-400 text-center mb-8">
          输入密码解锁钱包
        </p>

        <div className="w-full max-w-xs space-y-4">
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={handleKeyDown}
              className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500 pr-10"
              placeholder="输入密码"
              autoFocus
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-400 hover:text-dark-200"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {displayError && (
            <div className="flex items-center gap-2 text-danger-400 text-sm">
              <AlertCircle size={16} />
              <span>{displayError}</span>
            </div>
          )}

          <button
            onClick={handleUnlock}
            disabled={isLoading}
            className="w-full bg-gradient-to-r from-primary-500 to-primary-600 text-white rounded-xl p-4 font-medium hover:from-primary-600 hover:to-primary-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <Loader2 size={18} className="animate-spin" />
                解锁中...
              </>
            ) : (
              '解锁'
            )}
          </button>
        </div>
      </div>

      <div className="text-center">
        <button
          onClick={() => navigate('/welcome')}
          className="text-dark-500 hover:text-dark-300 text-sm"
        >
          使用其他钱包
        </button>
      </div>
    </div>
  )
}
