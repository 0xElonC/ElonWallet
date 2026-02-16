import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Globe, Shield, CheckCircle, XCircle, Loader2 } from 'lucide-react'
import { cn, shortenAddress } from '@/lib/utils'
import { useWalletStore } from '@/lib/store'

export default function Connect() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { currentAddress, isUnlocked } = useWalletStore()
  
  const requestId = searchParams.get('requestId')
  const origin = searchParams.get('origin')
  
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!requestId || !origin) {
      navigate('/')
    }
  }, [requestId, origin, navigate])

  const handleApprove = () => {
    if (!requestId || !origin) return
    
    setLoading(true)
    chrome.runtime.sendMessage({
      type: 'APPROVE_CONNECTION',
      payload: {
        requestId,
        origin,
        name: new URL(origin).hostname,
        icon: '',
      },
    }, () => {
      window.close()
    })
  }

  const handleReject = () => {
    if (!requestId) return
    
    chrome.runtime.sendMessage({
      type: 'REJECT_CONNECTION',
      payload: { requestId },
    }, () => {
      window.close()
    })
  }

  if (!isUnlocked || !currentAddress) {
    return (
      <div className="min-h-[500px] flex items-center justify-center text-dark-400">
        请先解锁钱包
      </div>
    )
  }

  return (
    <div className="min-h-[500px] flex flex-col p-4 animate-slide-up">
      {/* 头部 */}
      <div className="text-center mb-6">
        <div className="w-16 h-16 rounded-full bg-primary-500/20 mx-auto mb-3 flex items-center justify-center">
          <Globe size={32} className="text-primary-400" />
        </div>
        <h2 className="text-lg font-bold text-white">连接请求</h2>
        <p className="text-sm text-dark-400 mt-1">{origin}</p>
      </div>

      {/* 连接信息 */}
      <div className="flex-1">
        <div className="bg-dark-800 rounded-xl p-4 border border-dark-700 mb-4">
          <div className="text-sm text-dark-400 mb-3">此网站请求连接你的钱包</div>
          
          <div className="flex items-center gap-3 bg-dark-900 rounded-lg p-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
              <span className="text-lg">🛡️</span>
            </div>
            <div>
              <div className="text-sm text-dark-200">Account 1</div>
              <div className="text-xs text-dark-500 font-mono">
                {shortenAddress(currentAddress)}
              </div>
            </div>
          </div>
        </div>

        {/* 权限说明 */}
        <div className="bg-dark-800 rounded-xl p-4 border border-dark-700">
          <div className="text-sm text-dark-400 mb-3">连接后，该网站可以：</div>
          <ul className="space-y-2 text-sm">
            <li className="flex items-center gap-2 text-dark-300">
              <CheckCircle size={14} className="text-primary-400" />
              查看你的钱包地址
            </li>
            <li className="flex items-center gap-2 text-dark-300">
              <CheckCircle size={14} className="text-primary-400" />
              请求交易签名（需要你确认）
            </li>
            <li className="flex items-center gap-2 text-dark-500">
              <XCircle size={14} className="text-danger-400" />
              无法直接转移你的资产
            </li>
          </ul>
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="flex gap-3 mt-4">
        <button
          onClick={handleReject}
          disabled={loading}
          className="flex-1 bg-dark-800 text-dark-200 rounded-xl p-4 font-medium hover:bg-dark-700 transition-all border border-dark-700 flex items-center justify-center gap-2"
        >
          <XCircle size={18} />
          拒绝
        </button>
        <button
          onClick={handleApprove}
          disabled={loading}
          className="flex-1 bg-gradient-to-r from-primary-500 to-primary-600 text-white rounded-xl p-4 font-medium hover:from-primary-600 hover:to-primary-700 transition-all flex items-center justify-center gap-2"
        >
          {loading ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              连接中...
            </>
          ) : (
            <>
              <CheckCircle size={18} />
              连接
            </>
          )}
        </button>
      </div>
    </div>
  )
}
