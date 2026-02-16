import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { 
  ChevronRight, 
  Globe, 
  Trash2, 
  Key,
  LogOut,
  ChevronDown,
  Check,
  Plus,
  User,
  AlertTriangle,
  X,
  Loader2,
  Link,
  Edit3,
  RotateCcw
} from 'lucide-react'
import { cn, shortenAddress } from '@/lib/utils'
import { useWalletStore } from '@/lib/store'
import { DEFAULT_NETWORKS, type CustomNetworkInput } from '@/lib/chain-service'
import type { Address } from 'viem'

interface ConnectedSite {
  origin: string
  name: string
  icon: string
  connectedAt: number
}

export default function Settings() {
  const navigate = useNavigate()
  const { 
    accounts,
    currentAddress, 
    currentChainId,
    customNetworks,
    customRpcUrls,
    customExplorerApis,
    covalentApiKey,
    switchNetwork,
    switchAccount,
    addCustomNetwork,
    removeCustomNetwork,
    getAllNetworks,
    setCustomRpc,
    getCustomRpc,
    resetRpcToDefault,
    setCustomExplorerApi,
    removeCustomExplorerApi,
    setCovalentApiKey,
    lock,
    resetWallet,
    isUnlocked 
  } = useWalletStore()
  
  const [connectedSites, setConnectedSites] = useState<ConnectedSite[]>([])
  const [showNetworkDropdown, setShowNetworkDropdown] = useState(false)
  const [showAccountDropdown, setShowAccountDropdown] = useState(false)
  const [showResetConfirm, setShowResetConfirm] = useState(false)
  const [showAddNetwork, setShowAddNetwork] = useState(false)
  const [showEditRpc, setShowEditRpc] = useState(false)
  const [showApiSettings, setShowApiSettings] = useState(false)
  const [tempCovalentKey, setTempCovalentKey] = useState('')
  const [editingNetworkId, setEditingNetworkId] = useState<number | null>(null)
  const [editRpcUrl, setEditRpcUrl] = useState('')
  const [editExplorerApiUrl, setEditExplorerApiUrl] = useState('')
  const [editExplorerApiKey, setEditExplorerApiKey] = useState('')
  const [addingNetwork, setAddingNetwork] = useState(false)
  const [savingRpc, setSavingRpc] = useState(false)
  const [networkError, setNetworkError] = useState('')
  const [rpcError, setRpcError] = useState('')
  
  // 新网络表单
  const [newNetwork, setNewNetwork] = useState<CustomNetworkInput>({
    chainId: 0,
    name: '',
    rpcUrl: '',
    explorerUrl: '',
    symbol: 'ETH',
  })

  const allNetworks = getAllNetworks()
  const currentNetwork = allNetworks.find(n => n.chainId === currentChainId)
  const currentAccount = accounts.find(a => a.address === currentAddress)

  // 获取已连接站点
  useEffect(() => {
    chrome.runtime.sendMessage({ type: 'GET_CONNECTED_SITES' }, (sites) => {
      if (sites) {
        setConnectedSites(sites)
      }
    })
  }, [])

  const handleDisconnect = (origin: string) => {
    chrome.runtime.sendMessage({
      type: 'DISCONNECT_SITE',
      payload: { origin },
    }, () => {
      setConnectedSites(sites => sites.filter(s => s.origin !== origin))
    })
  }

  const handleNetworkChange = async (chainId: number) => {
    await switchNetwork(chainId)
    setShowNetworkDropdown(false)
    
    chrome.runtime.sendMessage({
      type: 'SET_CHAIN_ID',
      payload: { chainId },
    })
  }

  const handleAccountChange = (address: Address) => {
    switchAccount(address)
    setShowAccountDropdown(false)
  }

  const handleLock = () => {
    lock()
    navigate('/unlock')
  }

  const handleReset = async () => {
    await resetWallet()
    navigate('/welcome')
  }

  const handleAddNetwork = async () => {
    if (!newNetwork.chainId || !newNetwork.name || !newNetwork.rpcUrl) {
      setNetworkError('请填写完整信息')
      return
    }

    setAddingNetwork(true)
    setNetworkError('')

    try {
      await addCustomNetwork(newNetwork)
      setShowAddNetwork(false)
      setNewNetwork({
        chainId: 0,
        name: '',
        rpcUrl: '',
        explorerUrl: '',
        symbol: 'ETH',
      })
    } catch (error) {
      setNetworkError((error as Error).message)
    } finally {
      setAddingNetwork(false)
    }
  }

  const handleRemoveNetwork = (chainId: number) => {
    removeCustomNetwork(chainId)
  }

  const handleEditRpc = (chainId: number) => {
    const network = DEFAULT_NETWORKS.find(n => n.chainId === chainId)
    if (network) {
      setEditingNetworkId(chainId)
      setEditRpcUrl(customRpcUrls[chainId] || network.rpcUrl)
      // 加载浏览器 API 配置
      const explorerConfig = customExplorerApis[chainId]
      setEditExplorerApiUrl(explorerConfig?.apiUrl || '')
      setEditExplorerApiKey(explorerConfig?.apiKey || '')
      setShowEditRpc(true)
      setRpcError('')
    }
  }

  const handleSaveRpc = async () => {
    if (!editingNetworkId || !editRpcUrl) return

    setSavingRpc(true)
    setRpcError('')

    try {
      await setCustomRpc(editingNetworkId, editRpcUrl)
      
      // 保存浏览器 API 配置
      if (editExplorerApiUrl && editExplorerApiKey) {
        setCustomExplorerApi(editingNetworkId, editExplorerApiUrl, editExplorerApiKey)
      } else if (!editExplorerApiUrl && !editExplorerApiKey && customExplorerApis[editingNetworkId]) {
        // 如果清空了，则移除自定义配置
        removeCustomExplorerApi(editingNetworkId)
      }
      
      setShowEditRpc(false)
      setEditingNetworkId(null)
      setEditRpcUrl('')
      setEditExplorerApiUrl('')
      setEditExplorerApiKey('')
    } catch (error) {
      setRpcError((error as Error).message)
    } finally {
      setSavingRpc(false)
    }
  }

  const handleResetRpc = (chainId: number) => {
    resetRpcToDefault(chainId)
    removeCustomExplorerApi(chainId)
    setShowEditRpc(false)
    setEditingNetworkId(null)
  }

  if (!isUnlocked || !currentAddress) {
    return (
      <div className="p-4 text-center text-dark-400">
        请先解锁钱包
      </div>
    )
  }

  return (
    <div className="p-4 space-y-4 animate-slide-up">
      {/* 账户选择 */}
      <div className="bg-dark-800 rounded-xl border border-dark-700">
        <button
          onClick={() => setShowAccountDropdown(!showAccountDropdown)}
          className="w-full p-4 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center">
              <span className="text-lg">🛡️</span>
            </div>
            <div className="text-left">
              <div className="text-sm text-dark-400">当前账户</div>
              <div className="text-white font-medium">{currentAccount?.name || 'Account'}</div>
              <div className="text-xs text-dark-500 font-mono">
                {shortenAddress(currentAddress)}
              </div>
            </div>
          </div>
          <ChevronDown size={20} className={cn(
            'text-dark-400 transition-transform',
            showAccountDropdown && 'rotate-180'
          )} />
        </button>

        {showAccountDropdown && (
          <div className="border-t border-dark-700 p-2">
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
            
            <button
              onClick={() => navigate('/welcome')}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-dark-400 hover:bg-dark-700 hover:text-dark-200 mt-1 border-t border-dark-700 pt-3"
            >
              <Plus size={16} />
              <span className="text-sm">添加/导入账户</span>
            </button>
          </div>
        )}
      </div>

      {/* 网络选择 */}
      <div className="bg-dark-800 rounded-xl border border-dark-700">
        <button
          onClick={() => setShowNetworkDropdown(!showNetworkDropdown)}
          className="w-full p-4 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-dark-700 flex items-center justify-center">
              <Globe size={20} className="text-primary-400" />
            </div>
            <div className="text-left">
              <div className="text-sm text-dark-400">当前网络</div>
              <div className="flex items-center gap-2">
                <span className="text-white font-medium">{currentNetwork?.name}</span>
                {customRpcUrls[currentChainId] && (
                  <span className="text-xs bg-warning-500/20 text-warning-400 px-1.5 py-0.5 rounded">自定义节点</span>
                )}
                {currentNetwork?.isCustom && (
                  <span className="text-xs bg-primary-500/20 text-primary-400 px-1.5 py-0.5 rounded">自定义网络</span>
                )}
              </div>
              {customRpcUrls[currentChainId] && (
                <div className="text-xs text-dark-500 truncate max-w-[200px]">
                  {customRpcUrls[currentChainId]}
                </div>
              )}
            </div>
          </div>
          <ChevronDown size={20} className={cn(
            'text-dark-400 transition-transform',
            showNetworkDropdown && 'rotate-180'
          )} />
        </button>

        {showNetworkDropdown && (
          <div className="border-t border-dark-700 p-2 max-h-64 overflow-auto">
            {/* 默认网络 */}
            <div className="text-xs text-dark-500 px-3 py-1">默认网络</div>
            {DEFAULT_NETWORKS.map((network) => {
              const hasCustomRpc = !!customRpcUrls[network.chainId]
              const hasCustomApi = !!customExplorerApis[network.chainId]
              return (
                <div
                  key={network.chainId}
                  className={cn(
                    'flex items-center justify-between px-3 py-2.5 rounded-lg transition-colors',
                    network.chainId === currentChainId
                      ? 'bg-primary-500/20'
                      : 'hover:bg-dark-700'
                  )}
                >
                  <button
                    onClick={() => handleNetworkChange(network.chainId)}
                    className={cn(
                      'flex-1 text-left',
                      network.chainId === currentChainId ? 'text-primary-400' : 'text-dark-300'
                    )}
                  >
                    <div className="flex items-center gap-2 flex-wrap">
                      <span>{network.name}</span>
                      {hasCustomRpc && (
                        <span className="text-xs bg-warning-500/20 text-warning-400 px-1.5 py-0.5 rounded">自定义 RPC</span>
                      )}
                      {hasCustomApi && (
                        <span className="text-xs bg-primary-500/20 text-primary-400 px-1.5 py-0.5 rounded">自定义 API</span>
                      )}
                    </div>
                    {hasCustomRpc && (
                      <div className="text-xs text-dark-500 truncate max-w-[180px]">
                        {customRpcUrls[network.chainId]}
                      </div>
                    )}
                  </button>
                  <div className="flex items-center gap-1">
                    {network.chainId === currentChainId && <Check size={16} className="text-primary-400" />}
                    <button
                      onClick={(e) => {
                        e.stopPropagation()
                        handleEditRpc(network.chainId)
                      }}
                      className="text-dark-500 hover:text-primary-400 p-1"
                      title="修改 RPC"
                    >
                      <Edit3 size={14} />
                    </button>
                  </div>
                </div>
              )
            })}

            {/* 自定义网络 */}
            {customNetworks.length > 0 && (
              <>
                <div className="text-xs text-dark-500 px-3 py-1 mt-2 border-t border-dark-700 pt-2">自定义网络</div>
                {customNetworks.map((network) => (
                  <div
                    key={network.chainId}
                    className={cn(
                      'flex items-center justify-between px-3 py-2.5 rounded-lg transition-colors',
                      network.chainId === currentChainId
                        ? 'bg-primary-500/20'
                        : 'hover:bg-dark-700'
                    )}
                  >
                    <button
                      onClick={() => handleNetworkChange(network.chainId)}
                      className={cn(
                        'flex-1 text-left',
                        network.chainId === currentChainId ? 'text-primary-400' : 'text-dark-300'
                      )}
                    >
                      <div>{network.name}</div>
                      <div className="text-xs text-dark-500">Chain ID: {network.chainId}</div>
                    </button>
                    <div className="flex items-center gap-2">
                      {network.chainId === currentChainId && <Check size={16} className="text-primary-400" />}
                      <button
                        onClick={(e) => {
                          e.stopPropagation()
                          handleRemoveNetwork(network.chainId)
                        }}
                        className="text-dark-500 hover:text-danger-400 p-1"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </>
            )}

            {/* 添加网络按钮 */}
            <button
              onClick={() => {
                setShowNetworkDropdown(false)
                setShowAddNetwork(true)
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-primary-400 hover:bg-dark-700 mt-2 border-t border-dark-700 pt-3"
            >
              <Plus size={16} />
              <span className="text-sm">添加自定义 RPC</span>
            </button>
          </div>
        )}
      </div>

      {/* 已连接站点 */}
      <div className="bg-dark-800 rounded-xl border border-dark-700">
        <div className="p-4 border-b border-dark-700">
          <div className="flex items-center justify-between">
            <div className="text-white font-medium">已连接站点</div>
            <div className="text-sm text-dark-400">{connectedSites.length} 个</div>
          </div>
        </div>

        {connectedSites.length === 0 ? (
          <div className="p-4 text-center text-dark-500 text-sm">
            暂无已连接的站点
          </div>
        ) : (
          <div className="p-2 max-h-40 overflow-auto">
            {connectedSites.map((site) => (
              <div
                key={site.origin}
                className="flex items-center justify-between px-3 py-2.5 rounded-lg hover:bg-dark-700"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-dark-600 flex items-center justify-center">
                    {site.icon ? (
                      <img src={site.icon} alt="" className="w-5 h-5" />
                    ) : (
                      <Globe size={16} className="text-dark-400" />
                    )}
                  </div>
                  <div>
                    <div className="text-sm text-dark-200">{site.name}</div>
                    <div className="text-xs text-dark-500">{new URL(site.origin).hostname}</div>
                  </div>
                </div>
                <button
                  onClick={() => handleDisconnect(site.origin)}
                  className="text-dark-500 hover:text-danger-400 p-2"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* API 设置 */}
      <div className="bg-dark-800 rounded-xl border border-dark-700">
        <button
          onClick={() => {
            setShowApiSettings(!showApiSettings)
            setTempCovalentKey(covalentApiKey || '')
          }}
          className="w-full p-4 flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-dark-700 flex items-center justify-center">
              <Key size={20} className="text-warning-400" />
            </div>
            <div className="text-left">
              <div className="text-white font-medium">API 配置</div>
              <div className="text-sm text-dark-400">
                {covalentApiKey ? '已配置 Covalent API' : '配置 API 以获取完整授权列表'}
              </div>
            </div>
          </div>
          <ChevronDown size={18} className={cn(
            'text-dark-500 transition-transform',
            showApiSettings && 'rotate-180'
          )} />
        </button>

        {showApiSettings && (
          <div className="p-4 border-t border-dark-700 space-y-4">
            <div>
              <label className="block text-sm text-dark-400 mb-2">
                Covalent API Key（推荐）
              </label>
              <div className="text-xs text-dark-500 mb-2">
                免费注册获取：<a href="https://www.covalenthq.com/" target="_blank" rel="noopener noreferrer" className="text-primary-400">covalenthq.com</a>
                <br />每月 100,000 次免费请求，可获取完整授权列表
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={tempCovalentKey}
                  onChange={(e) => setTempCovalentKey(e.target.value)}
                  className="flex-1 bg-dark-900 border border-dark-700 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:border-primary-500"
                  placeholder="cqt_xxx..."
                />
                <button
                  onClick={() => {
                    if (tempCovalentKey) {
                      setCovalentApiKey(tempCovalentKey)
                    }
                  }}
                  className="bg-primary-500 text-white px-4 py-2 rounded-lg text-sm hover:bg-primary-600 transition-colors"
                >
                  保存
                </button>
              </div>
              {covalentApiKey && (
                <div className="mt-2 flex items-center gap-2 text-success-400 text-xs">
                  <Check size={14} />
                  <span>已配置</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 其他设置 */}
      <div className="bg-dark-800 rounded-xl border border-dark-700 divide-y divide-dark-700">
        <button className="w-full p-4 flex items-center justify-between hover:bg-dark-700/50 transition-colors">
          <div className="flex items-center gap-3">
            <Key size={20} className="text-dark-400" />
            <span className="text-dark-200">导出私钥</span>
          </div>
          <ChevronRight size={18} className="text-dark-500" />
        </button>

        <button
          onClick={handleLock}
          className="w-full p-4 flex items-center justify-between hover:bg-dark-700/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <LogOut size={20} className="text-warning-400" />
            <span className="text-warning-400">锁定钱包</span>
          </div>
        </button>

        <button
          onClick={() => setShowResetConfirm(true)}
          className="w-full p-4 flex items-center justify-between hover:bg-dark-700/50 transition-colors"
        >
          <div className="flex items-center gap-3">
            <Trash2 size={20} className="text-danger-400" />
            <span className="text-danger-400">重置钱包</span>
          </div>
        </button>
      </div>

      {/* 版本信息 */}
      <div className="text-center text-dark-500 text-xs">
        ElonWallet v0.1.0
      </div>

      {/* 添加网络弹窗 */}
      {showAddNetwork && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 rounded-2xl p-4 w-full max-w-sm border border-dark-700 max-h-[90vh] overflow-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">添加自定义网络</h3>
              <button
                onClick={() => {
                  setShowAddNetwork(false)
                  setNetworkError('')
                }}
                className="text-dark-400 hover:text-dark-200"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm text-dark-400 mb-2">网络名称 *</label>
                <input
                  type="text"
                  value={newNetwork.name}
                  onChange={(e) => setNewNetwork({ ...newNetwork, name: e.target.value })}
                  className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500"
                  placeholder="例如: My Network"
                />
              </div>

              <div>
                <label className="block text-sm text-dark-400 mb-2">RPC URL *</label>
                <input
                  type="text"
                  value={newNetwork.rpcUrl}
                  onChange={(e) => setNewNetwork({ ...newNetwork, rpcUrl: e.target.value })}
                  className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500"
                  placeholder="https://rpc.example.com"
                />
              </div>

              <div>
                <label className="block text-sm text-dark-400 mb-2">Chain ID *</label>
                <input
                  type="number"
                  value={newNetwork.chainId || ''}
                  onChange={(e) => setNewNetwork({ ...newNetwork, chainId: parseInt(e.target.value) || 0 })}
                  className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500"
                  placeholder="例如: 1"
                />
              </div>

              <div>
                <label className="block text-sm text-dark-400 mb-2">代币符号</label>
                <input
                  type="text"
                  value={newNetwork.symbol}
                  onChange={(e) => setNewNetwork({ ...newNetwork, symbol: e.target.value })}
                  className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500"
                  placeholder="ETH"
                />
              </div>

              <div>
                <label className="block text-sm text-dark-400 mb-2">区块浏览器 URL</label>
                <input
                  type="text"
                  value={newNetwork.explorerUrl}
                  onChange={(e) => setNewNetwork({ ...newNetwork, explorerUrl: e.target.value })}
                  className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500"
                  placeholder="https://explorer.example.com"
                />
              </div>

              {networkError && (
                <div className="flex items-center gap-2 text-danger-400 text-sm bg-danger-500/10 rounded-lg p-3">
                  <AlertTriangle size={16} />
                  <span>{networkError}</span>
                </div>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  onClick={() => {
                    setShowAddNetwork(false)
                    setNetworkError('')
                  }}
                  className="flex-1 bg-dark-700 text-dark-200 rounded-xl py-3 font-medium hover:bg-dark-600 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleAddNetwork}
                  disabled={addingNetwork}
                  className="flex-1 bg-primary-500 text-white rounded-xl py-3 font-medium hover:bg-primary-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {addingNetwork ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      验证中...
                    </>
                  ) : (
                    '添加网络'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 编辑 RPC 弹窗 */}
      {showEditRpc && editingNetworkId && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 rounded-2xl p-4 w-full max-w-sm border border-dark-700 max-h-[90vh] overflow-auto">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">
                修改 {DEFAULT_NETWORKS.find(n => n.chainId === editingNetworkId)?.name} 配置
              </h3>
              <button
                onClick={() => {
                  setShowEditRpc(false)
                  setEditingNetworkId(null)
                  setRpcError('')
                }}
                className="text-dark-400 hover:text-dark-200"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm text-dark-400 mb-2">默认 RPC</label>
                <div className="text-xs text-dark-500 bg-dark-900 rounded-lg px-3 py-2 break-all">
                  {DEFAULT_NETWORKS.find(n => n.chainId === editingNetworkId)?.rpcUrl}
                </div>
              </div>

              <div>
                <label className="block text-sm text-dark-400 mb-2">自定义 RPC URL</label>
                <input
                  type="text"
                  value={editRpcUrl}
                  onChange={(e) => setEditRpcUrl(e.target.value)}
                  className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500"
                  placeholder="https://your-rpc-endpoint.com"
                />
              </div>

              <div className="border-t border-dark-700 pt-4">
                <label className="block text-sm text-warning-400 mb-2">浏览器 API 配置（用于查询授权）</label>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-dark-500 mb-1">API URL</label>
                    <input
                      type="text"
                      value={editExplorerApiUrl}
                      onChange={(e) => setEditExplorerApiUrl(e.target.value)}
                      className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-primary-500"
                      placeholder="https://api.etherscan.io/api"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-dark-500 mb-1">API Key</label>
                    <input
                      type="text"
                      value={editExplorerApiKey}
                      onChange={(e) => setEditExplorerApiKey(e.target.value)}
                      className="w-full bg-dark-900 border border-dark-700 rounded-xl px-4 py-2.5 text-white text-sm focus:outline-none focus:border-primary-500"
                      placeholder="Your API Key"
                    />
                  </div>
                  <div className="text-xs text-dark-500">
                    获取 API Key: 
                    <a href="https://etherscan.io/apis" target="_blank" rel="noopener noreferrer" className="text-primary-400 ml-1">Etherscan</a>
                    <span className="mx-1">|</span>
                    <a href="https://polygonscan.com/apis" target="_blank" rel="noopener noreferrer" className="text-primary-400">Polygonscan</a>
                  </div>
                </div>
              </div>

              {rpcError && (
                <div className="flex items-center gap-2 text-danger-400 text-sm bg-danger-500/10 rounded-lg p-3">
                  <AlertTriangle size={16} />
                  <span>{rpcError}</span>
                </div>
              )}

              <div className="flex gap-3 pt-2">
                {(customRpcUrls[editingNetworkId] || customExplorerApis[editingNetworkId]) && (
                  <button
                    onClick={() => handleResetRpc(editingNetworkId)}
                    className="flex items-center justify-center gap-2 bg-dark-700 text-dark-200 rounded-xl py-3 px-4 font-medium hover:bg-dark-600 transition-colors"
                    title="恢复默认"
                  >
                    <RotateCcw size={16} />
                  </button>
                )}
                <button
                  onClick={() => {
                    setShowEditRpc(false)
                    setEditingNetworkId(null)
                    setRpcError('')
                  }}
                  className="flex-1 bg-dark-700 text-dark-200 rounded-xl py-3 font-medium hover:bg-dark-600 transition-colors"
                >
                  取消
                </button>
                <button
                  onClick={handleSaveRpc}
                  disabled={savingRpc}
                  className="flex-1 bg-primary-500 text-white rounded-xl py-3 font-medium hover:bg-primary-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                >
                  {savingRpc ? (
                    <>
                      <Loader2 size={18} className="animate-spin" />
                      验证中...
                    </>
                  ) : (
                    '保存'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 重置确认弹窗 */}
      {showResetConfirm && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="bg-dark-800 rounded-2xl p-4 w-full max-w-sm border border-dark-700">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-white">重置钱包</h3>
              <button
                onClick={() => setShowResetConfirm(false)}
                className="text-dark-400 hover:text-dark-200"
              >
                <X size={20} />
              </button>
            </div>
            
            <div className="bg-danger-500/10 border border-danger-500/30 rounded-xl p-3 mb-4">
              <div className="flex items-start gap-2">
                <AlertTriangle size={20} className="text-danger-400 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-danger-300">
                  <p className="font-medium mb-1">警告</p>
                  <p className="text-dark-400">
                    这将删除所有钱包数据，包括私钥和助记词。请确保你已经备份了助记词，否则将无法恢复钱包。
                  </p>
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowResetConfirm(false)}
                className="flex-1 bg-dark-700 text-dark-200 rounded-xl py-3 font-medium hover:bg-dark-600 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleReset}
                className="flex-1 bg-danger-500 text-white rounded-xl py-3 font-medium hover:bg-danger-600 transition-colors"
              >
                确认重置
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
