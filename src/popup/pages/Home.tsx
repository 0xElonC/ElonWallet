import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { 
  Copy, 
  ExternalLink, 
  Shield, 
  ShieldCheck, 
  ShieldAlert,
  ChevronRight,
  ChevronDown,
  Zap,
  AlertTriangle,
  RefreshCw,
  CheckCircle,
  Check,
  User
} from 'lucide-react'
import { cn, shortenAddress, formatAmount, getRiskLevel, getRiskColor, getRiskBgColor } from '@/lib/utils'
import { useWalletStore } from '@/lib/store'
import { DEFAULT_NETWORKS } from '@/lib/chain-service'

export default function Home() {
  const navigate = useNavigate()
  const {
    accounts,
    currentAddress,
    currentChainId,
    balanceFormatted,
    delegationStatus,
    approvals,
    approvalsLoading,
    refreshAll,
    switchAccount,
  } = useWalletStore()

  const [copied, setCopied] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [showAccountDropdown, setShowAccountDropdown] = useState(false)

  const currentNetwork = DEFAULT_NETWORKS.find(n => n.chainId === currentChainId)
  const currentAccount = accounts.find(a => a.address === currentAddress)
  const is7702 = delegationStatus?.isDelegated

  // 计算安全评分
  const calculateSecurityScore = () => {
    let score = 100
    
    // 有高风险授权扣分
    const highRiskApprovals = approvals.filter(a => a.amount === 'unlimited')
    score -= highRiskApprovals.length * 10

    // 7702 委托需要注意
    if (is7702) {
      score -= 15
    }

    return Math.max(0, Math.min(100, score))
  }

  const securityScore = calculateSecurityScore()
  const securityLevel = getRiskLevel(securityScore)

  const handleCopyAddress = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (currentAddress) {
      navigator.clipboard.writeText(currentAddress)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  const handleRefresh = async () => {
    setRefreshing(true)
    await refreshAll()
    setRefreshing(false)
  }

  const openExplorer = () => {
    if (currentAddress && currentNetwork) {
      window.open(`${currentNetwork.explorerUrl}/address/${currentAddress}`, '_blank')
    }
  }

  const handleAccountChange = (address: string) => {
    switchAccount(address as `0x${string}`)
    setShowAccountDropdown(false)
  }

  if (!currentAddress) {
    return (
      <div className="p-4 text-center text-dark-400">
        请先创建或导入钱包
      </div>
    )
  }

  return (
    <div className="p-4 space-y-4 animate-slide-up">
      {/* 账户卡片 */}
      <div className={cn(
        "rounded-2xl p-4 border",
        is7702 
          ? "bg-gradient-to-br from-warning-500/10 to-dark-900 border-warning-500/30" 
          : "bg-gradient-to-br from-dark-800 to-dark-900 border-dark-700"
      )}>
        {/* 地址和网络 - 可点击切换账户 */}
        <div className="flex items-center justify-between mb-4">
          <div className="relative">
            <button
              onClick={() => setShowAccountDropdown(!showAccountDropdown)}
              className="flex items-center gap-2 hover:bg-dark-700/50 rounded-xl p-1 -m-1 transition-colors"
            >
              <div className={cn(
                "w-10 h-10 rounded-full flex items-center justify-center",
                is7702 
                  ? "bg-gradient-to-br from-warning-500 to-warning-700" 
                  : "bg-gradient-to-br from-primary-500 to-primary-700"
              )}>
                <span className="text-lg">{is7702 ? '⚡' : '🛡️'}</span>
              </div>
              <div className="text-left">
                <div className="flex items-center gap-2">
                  <span className={cn(
                    "address-text",
                    is7702 ? "text-warning-300" : "text-dark-200"
                  )}>
                    {shortenAddress(currentAddress)}
                  </span>
                  <ChevronDown size={14} className={cn(
                    "transition-transform",
                    showAccountDropdown && "rotate-180",
                    is7702 ? "text-warning-400" : "text-dark-400"
                  )} />
                </div>
                <div className="flex items-center gap-1 mt-1">
                  <span className="text-xs text-dark-500">{currentNetwork?.name}</span>
                  {is7702 && (
                    <span className="badge-7702 flex items-center gap-1 ml-1">
                      <Zap size={10} />
                      7702
                    </span>
                  )}
                </div>
              </div>
            </button>

            {/* 账户下拉菜单 */}
            {showAccountDropdown && (
              <div className="absolute top-full left-0 mt-2 w-64 bg-dark-800 border border-dark-700 rounded-xl p-2 z-50 shadow-xl">
                {accounts.map((account) => (
                  <button
                    key={account.address}
                    onClick={() => handleAccountChange(account.address)}
                    className={cn(
                      'w-full flex items-center justify-between px-3 py-2.5 rounded-lg transition-colors',
                      account.address === currentAddress
                        ? 'bg-primary-500/20 text-primary-400'
                        : 'text-dark-300 hover:bg-dark-700'
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <User size={16} />
                      <div className="text-left">
                        <div className="text-sm">{account.name}</div>
                        <div className="text-xs text-dark-500 font-mono">
                          {shortenAddress(account.address)}
                        </div>
                      </div>
                    </div>
                    {account.address === currentAddress && <Check size={16} />}
                  </button>
                ))}
                
                <div className="border-t border-dark-700 mt-2 pt-2">
                  <button
                    onClick={() => {
                      setShowAccountDropdown(false)
                      navigate('/welcome')
                    }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-dark-400 hover:bg-dark-700 hover:text-dark-200"
                  >
                    <span className="text-sm">+ 添加账户</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button 
              onClick={handleCopyAddress}
              className="text-dark-400 hover:text-dark-200 transition-colors p-2"
            >
              {copied ? <CheckCircle size={18} className="text-primary-400" /> : <Copy size={18} />}
            </button>
            <button 
              onClick={handleRefresh}
              className={cn(
                "text-dark-400 hover:text-dark-200 transition-colors p-2",
                refreshing && "animate-spin"
              )}
            >
              <RefreshCw size={18} />
            </button>
            <button 
              onClick={openExplorer}
              className="text-dark-400 hover:text-dark-200 transition-colors p-2"
            >
              <ExternalLink size={18} />
            </button>
          </div>
        </div>

        {/* 余额显示 */}
        <div className="text-center py-4">
          <div className={cn(
            "text-3xl font-bold mb-1",
            is7702 ? "text-warning-300" : "text-white"
          )}>
            {formatAmount(balanceFormatted)} {currentNetwork?.nativeCurrency.symbol}
          </div>
        </div>

        {/* 7702 委托信息 */}
        {is7702 && (
          <div className="bg-warning-500/10 border border-warning-500/30 rounded-xl p-3 mt-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-warning-500/20 flex items-center justify-center">
                  <Zap size={16} className="text-warning-400" />
                </div>
                <div>
                  <div className="text-xs text-warning-400 font-medium">EIP-7702 委托账户</div>
                  <div className="text-sm text-dark-200">
                    {delegationStatus?.delegatedContract || shortenAddress(delegationStatus?.delegatedTo || '')}
                  </div>
                </div>
              </div>
              <ChevronRight size={16} className="text-dark-500" />
            </div>
          </div>
        )}
      </div>

      {/* 7702 警告提示 */}
      {is7702 && (
        <div className="bg-warning-500/10 border border-warning-500/30 rounded-xl p-3 flex items-center gap-3">
          <AlertTriangle size={20} className="text-warning-400 flex-shrink-0" />
          <div className="flex-1">
            <div className="text-sm font-medium text-warning-300">此账户已启用 EIP-7702</div>
            <div className="text-xs text-dark-400">账户行为由委托合约控制，请确认合约安全性</div>
          </div>
        </div>
      )}

      {/* 安全评分卡片 */}
      <div className={cn(
        'rounded-2xl p-4 border',
        securityLevel === 'safe' && 'bg-primary-500/10 border-primary-500/30',
        securityLevel === 'warning' && 'bg-warning-500/10 border-warning-500/30',
        securityLevel === 'danger' && 'bg-danger-500/10 border-danger-500/30',
      )}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={cn(
              'w-12 h-12 rounded-full flex items-center justify-center',
              securityLevel === 'safe' && 'bg-primary-500/20 security-pulse',
              securityLevel === 'warning' && 'bg-warning-500/20',
              securityLevel === 'danger' && 'bg-danger-500/20 danger-pulse',
            )}>
              {securityLevel === 'safe' && <ShieldCheck size={24} className="text-primary-400" />}
              {securityLevel === 'warning' && <Shield size={24} className="text-warning-400" />}
              {securityLevel === 'danger' && <ShieldAlert size={24} className="text-danger-400" />}
            </div>
            <div>
              <div className="text-sm text-dark-400">安全评分</div>
              <div className={cn('text-2xl font-bold', getRiskColor(securityLevel))}>
                {securityScore}/100
              </div>
            </div>
          </div>
          <div className="text-right">
            <div className={cn('text-sm font-medium', getRiskColor(securityLevel))}>
              {securityLevel === 'safe' && '安全'}
              {securityLevel === 'warning' && '需注意'}
              {securityLevel === 'danger' && '高风险'}
            </div>
            <div className="text-xs text-dark-500">
              {approvals.length} 个活跃授权
            </div>
          </div>
        </div>
      </div>

      {/* 风险授权提醒 */}
      {approvals.some(a => a.amount === 'unlimited') && (
        <div 
          className="bg-danger-500/10 border border-danger-500/30 rounded-xl p-3 flex items-center gap-3 cursor-pointer hover:bg-danger-500/20 transition-colors"
          onClick={() => navigate('/approvals')}
        >
          <AlertTriangle size={20} className="text-danger-400 flex-shrink-0" />
          <div className="flex-1">
            <div className="text-sm font-medium text-danger-300">发现无限额度授权</div>
            <div className="text-xs text-dark-400">建议检查并撤销不必要的授权</div>
          </div>
          <ChevronRight size={16} className="text-dark-500" />
        </div>
      )}

      {/* 授权列表 */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-dark-300">活跃授权</h3>
          <div className="flex items-center gap-2">
            {approvalsLoading && (
              <RefreshCw size={14} className="text-dark-500 animate-spin" />
            )}
            <button 
              onClick={() => navigate('/approvals')}
              className="text-xs text-primary-400 hover:text-primary-300"
            >
              查看全部
            </button>
          </div>
        </div>
        
        {approvals.length === 0 ? (
          <div className="text-center py-6 text-dark-500 text-sm">
            {approvalsLoading ? '扫描中...' : '暂无授权记录'}
          </div>
        ) : (
          <div className="space-y-2">
            {approvals.slice(0, 5).map((approval, index) => {
              const isUnlimited = approval.amount === 'unlimited'
              const riskLevel = isUnlimited ? 'danger' : 'safe'
              
              return (
                <div
                  key={index}
                  onClick={() => navigate('/approvals')}
                  className="bg-dark-800 rounded-xl p-3 flex items-center gap-3 card-hover cursor-pointer border border-dark-700"
                >
                  <div className="w-10 h-10 rounded-full bg-dark-700 flex items-center justify-center text-xl">
                    💰
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-dark-200">{approval.tokenSymbol}</span>
                      <span className={cn(
                        'text-xs px-2 py-0.5 rounded-full',
                        getRiskBgColor(riskLevel),
                        getRiskColor(riskLevel)
                      )}>
                        {isUnlimited ? '无限额' : approval.amount}
                      </span>
                    </div>
                    <div className="text-xs text-dark-500 truncate">
                      {approval.spenderName || shortenAddress(approval.spender)}
                    </div>
                  </div>
                  <div className={cn(
                    'w-2 h-2 rounded-full',
                    riskLevel === 'safe' && 'bg-primary-400',
                    riskLevel === 'danger' && 'bg-danger-400',
                  )} />
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* 点击空白处关闭下拉菜单 */}
      {showAccountDropdown && (
        <div 
          className="fixed inset-0 z-40" 
          onClick={() => setShowAccountDropdown(false)}
        />
      )}
    </div>
  )
}
