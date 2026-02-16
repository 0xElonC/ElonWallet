import { useState } from 'react'
import { 
  Trash2, 
  RefreshCw, 
  AlertTriangle, 
  ExternalLink,
  Search,
  Filter,
  ChevronDown,
  Loader2,
  CheckCircle,
  XCircle
} from 'lucide-react'
import { cn, shortenAddress, getRiskColor, getRiskBgColor } from '@/lib/utils'
import { useWalletStore } from '@/lib/store'
import { DEFAULT_NETWORKS, TokenApproval } from '@/lib/chain-service'
import type { Address } from 'viem'

type FilterType = 'all' | 'unlimited' | 'erc20' | 'erc721'

export default function Approvals() {
  const { 
    currentAddress, 
    currentChainId, 
    approvals, 
    approvalsLoading,
    refreshApprovals,
    revokeApproval
  } = useWalletStore()
  
  const [filter, setFilter] = useState<FilterType>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [showFilter, setShowFilter] = useState(false)
  const [revokingIndex, setRevokingIndex] = useState<number | null>(null)
  const [revokeStatus, setRevokeStatus] = useState<{ index: number; status: 'success' | 'error'; message: string } | null>(null)
  const [showConfirmModal, setShowConfirmModal] = useState(false)
  const [pendingRevoke, setPendingRevoke] = useState<{ approval: TokenApproval; index: number } | null>(null)

  const currentNetwork = DEFAULT_NETWORKS.find(n => n.chainId === currentChainId)

  // 过滤授权
  const filteredApprovals = approvals.filter(approval => {
    // 搜索过滤
    if (searchQuery) {
      const query = searchQuery.toLowerCase()
      if (
        !approval.tokenName.toLowerCase().includes(query) &&
        !approval.tokenSymbol.toLowerCase().includes(query) &&
        !approval.spender.toLowerCase().includes(query) &&
        !(approval.spenderName?.toLowerCase().includes(query))
      ) {
        return false
      }
    }

    // 类型过滤
    if (filter === 'unlimited' && approval.amount !== 'unlimited') return false
    if (filter === 'erc20' && approval.type !== 'ERC20') return false
    if (filter === 'erc721' && approval.type !== 'ERC721') return false

    return true
  })

  // 统计
  const stats = {
    total: approvals.length,
    unlimited: approvals.filter(a => a.amount === 'unlimited').length,
    erc20: approvals.filter(a => a.type === 'ERC20').length,
    erc721: approvals.filter(a => a.type === 'ERC721').length,
  }

  const handleRevoke = async (approval: typeof approvals[0], index: number) => {
    // 显示确认弹窗
    setPendingRevoke({ approval, index })
    setShowConfirmModal(true)
  }

  const confirmRevoke = async () => {
    if (!pendingRevoke) return
    
    const { approval, index } = pendingRevoke
    setShowConfirmModal(false)
    setRevokingIndex(index)
    setRevokeStatus(null)

    try {
      const result = await revokeApproval(
        approval.tokenAddress as Address,
        approval.spender as Address
      )
      
      if (result) {
        setRevokeStatus({
          index,
          status: 'success',
          message: `交易已发送: ${result.hash.slice(0, 10)}...`
        })
      }
    } catch (error: any) {
      setRevokeStatus({
        index,
        status: 'error',
        message: error.message || '撤销失败'
      })
    } finally {
      setRevokingIndex(null)
      setPendingRevoke(null)
    }
  }

  const openInExplorer = (address: string) => {
    if (currentNetwork) {
      window.open(`${currentNetwork.explorerUrl}/address/${address}`, '_blank')
    }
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
      {/* 统计卡片 */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-dark-800 rounded-xl p-3 border border-dark-700">
          <div className="text-2xl font-bold text-white">{stats.total}</div>
          <div className="text-xs text-dark-400">总授权数</div>
        </div>
        <div className={cn(
          'rounded-xl p-3 border',
          stats.unlimited > 0 
            ? 'bg-danger-500/10 border-danger-500/30' 
            : 'bg-dark-800 border-dark-700'
        )}>
          <div className={cn(
            'text-2xl font-bold',
            stats.unlimited > 0 ? 'text-danger-400' : 'text-white'
          )}>
            {stats.unlimited}
          </div>
          <div className="text-xs text-dark-400">无限额度</div>
        </div>
      </div>

      {/* 搜索和过滤 */}
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-dark-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索代币或地址..."
            className="w-full bg-dark-800 border border-dark-700 rounded-xl pl-9 pr-4 py-2.5 text-sm text-white focus:outline-none focus:border-primary-500"
          />
        </div>
        <div className="relative">
          <button
            onClick={() => setShowFilter(!showFilter)}
            className={cn(
              'bg-dark-800 border border-dark-700 rounded-xl px-3 py-2.5 flex items-center gap-2 text-sm',
              filter !== 'all' ? 'text-primary-400 border-primary-500/30' : 'text-dark-400'
            )}
          >
            <Filter size={16} />
            <ChevronDown size={14} />
          </button>
          
          {showFilter && (
            <div className="absolute right-0 top-full mt-2 bg-dark-800 border border-dark-700 rounded-xl p-2 z-10 min-w-[140px]">
              {[
                { value: 'all', label: '全部' },
                { value: 'unlimited', label: '无限额度' },
                { value: 'erc20', label: 'ERC20' },
                { value: 'erc721', label: 'NFT' },
              ].map((option) => (
                <button
                  key={option.value}
                  onClick={() => {
                    setFilter(option.value as FilterType)
                    setShowFilter(false)
                  }}
                  className={cn(
                    'w-full text-left px-3 py-2 rounded-lg text-sm transition-colors',
                    filter === option.value
                      ? 'bg-primary-500/20 text-primary-400'
                      : 'text-dark-300 hover:bg-dark-700'
                  )}
                >
                  {option.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <button
          onClick={() => refreshApprovals()}
          disabled={approvalsLoading}
          className="bg-dark-800 border border-dark-700 rounded-xl px-3 py-2.5 text-dark-400 hover:text-dark-200 transition-colors"
        >
          <RefreshCw size={16} className={approvalsLoading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* 授权列表 */}
      {approvalsLoading && approvals.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-12">
          <Loader2 size={32} className="text-primary-400 animate-spin mb-3" />
          <div className="text-dark-400 text-sm">扫描授权中...</div>
        </div>
      ) : filteredApprovals.length === 0 ? (
        <div className="text-center py-12">
          <div className="text-4xl mb-3">🎉</div>
          <div className="text-dark-300 font-medium">
            {searchQuery || filter !== 'all' ? '没有匹配的授权' : '暂无授权记录'}
          </div>
          <div className="text-dark-500 text-sm mt-1">
            {!searchQuery && filter === 'all' && '你的账户很安全'}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredApprovals.map((approval, index) => {
            const isUnlimited = approval.amount === 'unlimited'
            const riskLevel = isUnlimited ? 'danger' : 'safe'
            
            return (
              <div
                key={index}
                className="bg-dark-800 rounded-xl p-4 border border-dark-700"
              >
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-dark-700 flex items-center justify-center text-xl">
                      {approval.type === 'ERC721' ? '🖼️' : '💰'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-dark-200">{approval.tokenSymbol}</span>
                        <span className="text-xs text-dark-500">{approval.type}</span>
                      </div>
                      <div className="text-xs text-dark-500">{approval.tokenName}</div>
                    </div>
                  </div>
                  <span className={cn(
                    'text-xs px-2 py-1 rounded-full',
                    getRiskBgColor(riskLevel),
                    getRiskColor(riskLevel)
                  )}>
                    {isUnlimited ? '无限额' : approval.amount}
                  </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                  <div>
                    <div className="text-dark-500 text-xs mb-1">授权给</div>
                    <div className="flex items-center gap-2">
                      <span className="text-dark-300">
                        {approval.spenderName || shortenAddress(approval.spender)}
                      </span>
                      <button
                        onClick={() => openInExplorer(approval.spender)}
                        className="text-dark-500 hover:text-dark-300"
                      >
                        <ExternalLink size={12} />
                      </button>
                    </div>
                  </div>
                  <button
                    onClick={() => handleRevoke(approval, index)}
                    disabled={revokingIndex === index}
                    className={cn(
                      'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors',
                      revokingIndex === index
                        ? 'bg-dark-700 text-dark-500 cursor-not-allowed'
                        : isUnlimited
                          ? 'bg-danger-500/20 text-danger-400 hover:bg-danger-500/30'
                          : 'bg-dark-700 text-dark-300 hover:bg-dark-600'
                    )}
                  >
                    {revokingIndex === index ? (
                      <>
                        <Loader2 size={12} className="animate-spin" />
                        撤销中...
                      </>
                    ) : (
                      <>
                        <Trash2 size={12} />
                        撤销
                      </>
                    )}
                  </button>
                </div>

                {/* 撤销状态提示 */}
                {revokeStatus && revokeStatus.index === index && (
                  <div className={cn(
                    'mt-3 flex items-center gap-2 text-xs rounded-lg px-3 py-2',
                    revokeStatus.status === 'success'
                      ? 'bg-success-500/10 text-success-400'
                      : 'bg-danger-500/10 text-danger-400'
                  )}>
                    {revokeStatus.status === 'success' ? (
                      <CheckCircle size={14} />
                    ) : (
                      <XCircle size={14} />
                    )}
                    <span>{revokeStatus.message}</span>
                  </div>
                )}

                {isUnlimited && !revokeStatus && (
                  <div className="mt-3 flex items-center gap-2 text-xs text-danger-400 bg-danger-500/10 rounded-lg px-3 py-2">
                    <AlertTriangle size={14} />
                    <span>无限额度授权存在风险，建议撤销</span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* 确认撤销弹窗 */}
      {showConfirmModal && pendingRevoke && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 rounded-2xl p-6 max-w-sm w-full border border-dark-700 animate-scale-in">
            <div className="text-center mb-6">
              <div className="w-16 h-16 rounded-full bg-warning-500/20 flex items-center justify-center mx-auto mb-4">
                <AlertTriangle size={32} className="text-warning-400" />
              </div>
              <h3 className="text-lg font-semibold text-white mb-2">确认撤销授权</h3>
              <p className="text-dark-400 text-sm">
                你确定要撤销 <span className="text-white font-medium">{pendingRevoke.approval.tokenSymbol}</span> 对{' '}
                <span className="text-white font-medium">
                  {pendingRevoke.approval.spenderName || shortenAddress(pendingRevoke.approval.spender)}
                </span>{' '}
                的授权吗？
              </p>
            </div>

            <div className="bg-dark-900 rounded-xl p-4 mb-6 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-dark-500">代币</span>
                <span className="text-dark-200">{pendingRevoke.approval.tokenSymbol}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-dark-500">当前额度</span>
                <span className={cn(
                  pendingRevoke.approval.amount === 'unlimited' ? 'text-danger-400' : 'text-dark-200'
                )}>
                  {pendingRevoke.approval.amount === 'unlimited' ? '无限' : pendingRevoke.approval.amount}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-dark-500">撤销后额度</span>
                <span className="text-success-400">0</span>
              </div>
            </div>

            <div className="text-xs text-dark-500 mb-4 text-center">
              此操作将发送一笔交易，需要支付 Gas 费用
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => {
                  setShowConfirmModal(false)
                  setPendingRevoke(null)
                }}
                className="flex-1 bg-dark-700 text-dark-200 py-3 rounded-xl font-medium hover:bg-dark-600 transition-colors"
              >
                取消
              </button>
              <button
                onClick={confirmRevoke}
                className="flex-1 bg-danger-500 text-white py-3 rounded-xl font-medium hover:bg-danger-600 transition-colors"
              >
                确认撤销
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
