import { useState, useEffect } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { 
  Shield, 
  ShieldAlert, 
  AlertTriangle, 
  CheckCircle, 
  XCircle,
  Zap,
  FileText,
  ArrowRight,
  Loader2,
  ExternalLink
} from 'lucide-react'
import { cn, shortenAddress, getRiskColor, getRiskBgColor } from '@/lib/utils'
import { useWalletStore } from '@/lib/store'
import { keyring } from '@/lib/keyring'
import type { Hex, Address } from 'viem'

// 签名类型
type SignType = 'transaction' | 'message' | 'typedData'

// 风险等级
type RiskLevel = 'safe' | 'warning' | 'danger'

interface SignatureAnalysis {
  type: SignType
  riskLevel: RiskLevel
  warnings: string[]
  isEIP7702: boolean
  description: string
}

export default function Sign() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { currentAddress } = useWalletStore()
  
  const requestId = searchParams.get('requestId')
  const signType = searchParams.get('type') as SignType
  
  const [loading, setLoading] = useState(true)
  const [signing, setSigning] = useState(false)
  const [requestData, setRequestData] = useState<{
    method: string
    params: unknown[]
    origin: string
  } | null>(null)
  const [analysis, setAnalysis] = useState<SignatureAnalysis | null>(null)

  // 获取请求数据
  useEffect(() => {
    if (!requestId) {
      navigate('/')
      return
    }

    chrome.runtime.sendMessage({
      type: 'GET_PENDING_REQUEST',
      payload: { requestId },
    }, (response) => {
      if (response?.found) {
        setRequestData({
          method: response.method,
          params: response.params,
          origin: response.origin,
        })
        analyzeRequest(response.method, response.params)
      } else {
        navigate('/')
      }
      setLoading(false)
    })
  }, [requestId, navigate])

  // 分析签名请求
  const analyzeRequest = (method: string, params: unknown[]) => {
    const warnings: string[] = []
    let riskLevel: RiskLevel = 'safe'
    let isEIP7702 = false
    let description = ''

    if (method === 'eth_sendTransaction') {
      const tx = params[0] as { to?: Address; data?: Hex; value?: string }
      description = '发送交易'

      // 检查是否是合约交互
      if (tx.data && tx.data !== '0x') {
        description = '合约交互'
        
        // 检查是否是 approve
        if (tx.data.startsWith('0x095ea7b3')) {
          description = '代币授权'
          
          // 检查是否是无限授权
          const amountHex = tx.data.slice(74)
          if (amountHex.includes('ffffffff')) {
            warnings.push('检测到无限额度授权')
            riskLevel = 'danger'
          }
        }
        
        // 检查是否是 7702 相关
        if (tx.data.startsWith('0x05f7')) {
          isEIP7702 = true
          warnings.push('这是 EIP-7702 委托交易')
          riskLevel = 'warning'
        }
      }

      // 检查转账金额
      if (tx.value && BigInt(tx.value) > 0n) {
        const ethValue = Number(BigInt(tx.value)) / 1e18
        if (ethValue > 1) {
          warnings.push(`将转出 ${ethValue.toFixed(4)} ETH`)
          if (ethValue > 10) {
            riskLevel = 'warning'
          }
        }
      }
    } else if (method === 'personal_sign') {
      description = '签名消息'
      const message = params[0] as string
      
      // 检查是否包含可疑内容
      if (message.toLowerCase().includes('approve') || message.toLowerCase().includes('transfer')) {
        warnings.push('消息中包含敏感关键词')
        riskLevel = 'warning'
      }
    } else if (method.includes('signTypedData')) {
      description = 'EIP-712 签名'
      const typedData = typeof params[1] === 'string' ? JSON.parse(params[1]) : params[1]
      
      // 检查是否是 Permit
      if (typedData?.primaryType === 'Permit') {
        description = 'Permit 授权签名'
        warnings.push('这是链下授权签名，签名后对方可以转移你的代币')
        riskLevel = 'warning'
        
        // 检查是否是无限授权
        if (typedData?.message?.value?.includes('ffffffff')) {
          warnings.push('检测到无限额度授权')
          riskLevel = 'danger'
        }
      }

      // 检查是否是 7702 授权
      if (typedData?.primaryType === 'Authorization' || typedData?.types?.Authorization) {
        isEIP7702 = true
        description = 'EIP-7702 委托授权'
        warnings.push('这将把你的账户委托给智能合约')
        riskLevel = 'danger'
      }
    }

    setAnalysis({
      type: signType,
      riskLevel,
      warnings,
      isEIP7702,
      description,
    })
  }

  // 确认签名
  const handleApprove = async () => {
    if (!requestData || !currentAddress) return

    setSigning(true)
    try {
      let signature: Hex

      if (requestData.method === 'eth_sendTransaction') {
        // 交易签名
        const tx = requestData.params[0] as any
        signature = await keyring.signTransaction(tx, currentAddress)
      } else if (requestData.method === 'personal_sign') {
        // 消息签名
        const message = requestData.params[0] as string
        signature = await keyring.signMessage(message, currentAddress)
      } else {
        // TypedData 签名
        const typedData = typeof requestData.params[1] === 'string' 
          ? JSON.parse(requestData.params[1]) 
          : requestData.params[1]
        signature = await keyring.signTypedData(typedData, currentAddress)
      }

      // 发送结果
      chrome.runtime.sendMessage({
        type: 'APPROVE_SIGN',
        payload: { requestId, signature },
      })

      window.close()
    } catch (error) {
      console.error('Sign error:', error)
      setSigning(false)
    }
  }

  // 拒绝签名
  const handleReject = () => {
    chrome.runtime.sendMessage({
      type: 'REJECT_SIGN',
      payload: { requestId },
    })
    window.close()
  }

  if (loading) {
    return (
      <div className="min-h-[500px] flex items-center justify-center">
        <Loader2 size={32} className="text-primary-400 animate-spin" />
      </div>
    )
  }

  if (!requestData || !analysis) {
    return (
      <div className="min-h-[500px] flex items-center justify-center text-dark-400">
        请求不存在
      </div>
    )
  }

  return (
    <div className="min-h-[500px] flex flex-col p-4 animate-slide-up">
      {/* 头部 */}
      <div className="text-center mb-4">
        <div className={cn(
          'w-16 h-16 rounded-full mx-auto mb-3 flex items-center justify-center',
          analysis.riskLevel === 'safe' && 'bg-primary-500/20',
          analysis.riskLevel === 'warning' && 'bg-warning-500/20',
          analysis.riskLevel === 'danger' && 'bg-danger-500/20 danger-pulse',
        )}>
          {analysis.riskLevel === 'safe' && <Shield size={32} className="text-primary-400" />}
          {analysis.riskLevel === 'warning' && <AlertTriangle size={32} className="text-warning-400" />}
          {analysis.riskLevel === 'danger' && <ShieldAlert size={32} className="text-danger-400" />}
        </div>
        <h2 className="text-lg font-bold text-white">{analysis.description}</h2>
        <p className="text-sm text-dark-400">{requestData.origin}</p>
      </div>

      {/* 7702 标识 */}
      {analysis.isEIP7702 && (
        <div className="bg-violet-500/10 border border-violet-500/30 rounded-xl p-3 mb-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-violet-500/20 flex items-center justify-center">
            <Zap size={20} className="text-violet-400" />
          </div>
          <div>
            <div className="text-sm font-medium text-violet-300">EIP-7702 签名</div>
            <div className="text-xs text-dark-400">此签名将影响账户委托状态</div>
          </div>
        </div>
      )}

      {/* 风险警告 */}
      {analysis.warnings.length > 0 && (
        <div className={cn(
          'rounded-xl p-3 mb-4 space-y-2',
          analysis.riskLevel === 'warning' && 'bg-warning-500/10 border border-warning-500/30',
          analysis.riskLevel === 'danger' && 'bg-danger-500/10 border border-danger-500/30',
        )}>
          {analysis.warnings.map((warning, index) => (
            <div key={index} className="flex items-start gap-2">
              <AlertTriangle size={16} className={cn(
                'flex-shrink-0 mt-0.5',
                analysis.riskLevel === 'warning' ? 'text-warning-400' : 'text-danger-400'
              )} />
              <span className={cn(
                'text-sm',
                analysis.riskLevel === 'warning' ? 'text-warning-300' : 'text-danger-300'
              )}>
                {warning}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* 请求详情 */}
      <div className="flex-1 bg-dark-800 rounded-xl p-4 border border-dark-700 overflow-auto">
        <div className="flex items-center gap-2 mb-3">
          <FileText size={16} className="text-dark-400" />
          <span className="text-sm text-dark-400">请求详情</span>
        </div>
        
        <div className="space-y-3 text-sm">
          <div>
            <div className="text-dark-500 mb-1">方法</div>
            <div className="text-dark-200 font-mono">{requestData.method}</div>
          </div>
          
          {requestData.method === 'eth_sendTransaction' && (
            <>
              <div>
                <div className="text-dark-500 mb-1">接收地址</div>
                <div className="text-dark-200 font-mono">
                  {(requestData.params[0] as any)?.to || '-'}
                </div>
              </div>
              <div>
                <div className="text-dark-500 mb-1">金额</div>
                <div className="text-dark-200">
                  {(requestData.params[0] as any)?.value 
                    ? `${(Number(BigInt((requestData.params[0] as any).value)) / 1e18).toFixed(6)} ETH`
                    : '0 ETH'
                  }
                </div>
              </div>
            </>
          )}

          {requestData.method === 'personal_sign' && (
            <div>
              <div className="text-dark-500 mb-1">消息内容</div>
              <div className="text-dark-200 break-all bg-dark-900 rounded-lg p-2 max-h-32 overflow-auto">
                {(() => {
                  const msg = requestData.params[0] as string
                  try {
                    // 尝试解码 hex
                    if (msg.startsWith('0x')) {
                      const bytes = new Uint8Array(
                        msg.slice(2).match(/.{1,2}/g)?.map(byte => parseInt(byte, 16)) || []
                      )
                      return new TextDecoder().decode(bytes)
                    }
                    return msg
                  } catch {
                    return msg
                  }
                })()}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 操作按钮 */}
      <div className="flex gap-3 mt-4">
        <button
          onClick={handleReject}
          disabled={signing}
          className="flex-1 bg-dark-800 text-dark-200 rounded-xl p-4 font-medium hover:bg-dark-700 transition-all border border-dark-700 flex items-center justify-center gap-2"
        >
          <XCircle size={18} />
          拒绝
        </button>
        <button
          onClick={handleApprove}
          disabled={signing}
          className={cn(
            'flex-1 rounded-xl p-4 font-medium transition-all flex items-center justify-center gap-2',
            analysis.riskLevel === 'danger'
              ? 'bg-danger-500 hover:bg-danger-600 text-white'
              : 'bg-gradient-to-r from-primary-500 to-primary-600 hover:from-primary-600 hover:to-primary-700 text-white'
          )}
        >
          {signing ? (
            <>
              <Loader2 size={18} className="animate-spin" />
              签名中...
            </>
          ) : (
            <>
              <CheckCircle size={18} />
              {analysis.riskLevel === 'danger' ? '仍然签名' : '确认签名'}
            </>
          )}
        </button>
      </div>
    </div>
  )
}
