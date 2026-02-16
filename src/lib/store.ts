/**
 * 钱包状态管理 Store
 * 
 * 使用 Zustand 管理全局状态
 */

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Hex, Address } from 'viem'
import { keyring, type AccountInfo } from './keyring'
import { chainService, type DelegationStatus, type TokenApproval, type NetworkConfig, type CustomNetworkInput, DEFAULT_NETWORKS } from './chain-service'

// 钱包状态
interface WalletState {
  // 状态
  isInitialized: boolean
  isUnlocked: boolean
  isLoading: boolean
  
  // 账户
  accounts: AccountInfo[]
  currentAddress: Address | null
  lastSelectedAddress: Address | null // 记住用户上次选择的账户
  
  // 网络
  currentChainId: number
  customNetworks: NetworkConfig[]
  customRpcUrls: Record<number, string> // chainId -> 自定义 RPC URL
  customExplorerApis: Record<number, { apiUrl: string; apiKey: string }> // chainId -> 浏览器 API 配置
  covalentApiKey: string | null // Covalent API Key（用于获取完整授权列表）
  
  // 余额
  balance: string
  balanceFormatted: string
  
  // 7702 状态
  delegationStatus: DelegationStatus | null
  
  // 授权
  approvals: TokenApproval[]
  approvalsLoading: boolean
  
  // 密码缓存（5分钟免输入）
  unlockExpireTime: number | null // 解锁过期时间戳
  
  // 错误
  error: string | null
}

// 钱包操作
interface WalletActions {
  // 初始化
  initialize: () => Promise<void>
  
  // 钱包操作
  createWallet: (password: string) => Promise<{ mnemonic: string; address: Hex }>
  importWallet: (mnemonic: string, password: string) => Promise<Hex>
  importPrivateKey: (privateKey: Hex, password: string) => Promise<Hex>
  unlock: (password: string) => Promise<boolean>
  lock: () => void
  resetWallet: () => Promise<void>
  checkUnlockStatus: () => boolean // 检查是否在免密期内
  
  // 账户
  switchAccount: (address: Address) => void
  
  // 网络
  switchNetwork: (chainId: number) => Promise<void>
  addCustomNetwork: (input: CustomNetworkInput) => Promise<NetworkConfig>
  removeCustomNetwork: (chainId: number) => void
  getAllNetworks: () => NetworkConfig[]
  setCustomRpc: (chainId: number, rpcUrl: string) => Promise<void>
  getCustomRpc: (chainId: number) => string | undefined
  resetRpcToDefault: (chainId: number) => void
  setCustomExplorerApi: (chainId: number, apiUrl: string, apiKey: string) => void
  removeCustomExplorerApi: (chainId: number) => void
  setCovalentApiKey: (apiKey: string) => void
  
  // 数据刷新
  refreshBalance: () => Promise<void>
  refresh7702Status: () => Promise<void>
  refreshApprovals: () => Promise<void>
  refreshAll: () => Promise<void>
  
  // 撤销授权
  revokeApproval: (tokenAddress: Address, spenderAddress: Address) => Promise<{ hash: string } | null>
  
  // 错误处理
  setError: (error: string | null) => void
  clearError: () => void
}

type WalletStore = WalletState & WalletActions

export const useWalletStore = create<WalletStore>()(
  persist(
    (set, get) => ({
      // 初始状态
      isInitialized: false,
      isUnlocked: false,
      isLoading: false,
      accounts: [],
      currentAddress: null,
      lastSelectedAddress: null,
      currentChainId: 1,
      customNetworks: [],
      customRpcUrls: {},
      customExplorerApis: {},
      covalentApiKey: null,
      balance: '0',
      balanceFormatted: '0',
      delegationStatus: null,
      approvals: [],
      approvalsLoading: false,
      unlockExpireTime: null,
      error: null,

      // 初始化
      initialize: async () => {
        set({ isLoading: true })
        try {
          await keyring.hasWallet()
          set({ 
            isInitialized: true,
            isUnlocked: false,
            isLoading: false,
          })
        } catch (error) {
          set({ 
            isInitialized: true,
            isLoading: false,
            error: (error as Error).message,
          })
        }
      },

      // 创建钱包
      createWallet: async (password: string) => {
        set({ isLoading: true, error: null })
        try {
          const result = await keyring.createNewWallet(password)
          const accounts = keyring.getAccounts()
          
          set({
            isUnlocked: true,
            accounts,
            currentAddress: result.address,
            isLoading: false,
          })

          // 刷新数据
          get().refreshAll()

          return result
        } catch (error) {
          set({ isLoading: false, error: (error as Error).message })
          throw error
        }
      },

      // 导入钱包（助记词）
      importWallet: async (mnemonic: string, password: string) => {
        set({ isLoading: true, error: null })
        try {
          const address = await keyring.importFromMnemonic(mnemonic, password)
          const accounts = keyring.getAccounts()
          
          set({
            isUnlocked: true,
            accounts,
            currentAddress: address,
            isLoading: false,
          })

          get().refreshAll()
          return address
        } catch (error) {
          set({ isLoading: false, error: (error as Error).message })
          throw error
        }
      },

      // 导入私钥
      importPrivateKey: async (privateKey: Hex, password: string) => {
        set({ isLoading: true, error: null })
        try {
          const address = await keyring.importFromPrivateKey(privateKey, password)
          const accounts = keyring.getAccounts()
          
          set({
            isUnlocked: true,
            accounts,
            currentAddress: address,
            isLoading: false,
          })

          get().refreshAll()
          return address
        } catch (error) {
          set({ isLoading: false, error: (error as Error).message })
          throw error
        }
      },

      // 解锁
      unlock: async (password: string) => {
        set({ isLoading: true, error: null })
        try {
          await keyring.unlock(password)
          const accounts = keyring.getAccounts()
          
          // 优先使用上次选择的账户，否则使用 keyring 的当前账户
          const { lastSelectedAddress } = get()
          let currentAddress = keyring.getCurrentAddress()
          
          if (lastSelectedAddress && accounts.some(a => a.address === lastSelectedAddress)) {
            currentAddress = lastSelectedAddress
            keyring.setCurrentAddress(lastSelectedAddress)
          }
          
          // 设置5分钟免密期
          const unlockExpireTime = Date.now() + 5 * 60 * 1000
          
          set({
            isUnlocked: true,
            accounts,
            currentAddress,
            isLoading: false,
            unlockExpireTime,
          })

          get().refreshAll()
          return true
        } catch (error) {
          set({ isLoading: false, error: (error as Error).message })
          throw error
        }
      },

      // 锁定
      lock: () => {
        keyring.lock()
        set({
          isUnlocked: false,
          accounts: [],
          currentAddress: null,
          balance: '0',
          balanceFormatted: '0',
          delegationStatus: null,
          approvals: [],
          unlockExpireTime: null,
        })
      },

      // 检查是否在免密期内
      checkUnlockStatus: () => {
        const { unlockExpireTime, isUnlocked } = get()
        if (!isUnlocked) return false
        if (!unlockExpireTime) return false
        
        if (Date.now() < unlockExpireTime) {
          return true
        }
        
        // 已过期，自动锁定
        get().lock()
        return false
      },

      // 重置钱包（清除所有数据）
      resetWallet: async () => {
        keyring.lock()
        await chrome.storage.local.remove('vault')
        set({
          isInitialized: true,
          isUnlocked: false,
          accounts: [],
          currentAddress: null,
          balance: '0',
          balanceFormatted: '0',
          delegationStatus: null,
          approvals: [],
          error: null,
        })
      },

      // 切换账户
      switchAccount: (address: Address) => {
        const { accounts } = get()
        const account = accounts.find(a => a.address.toLowerCase() === address.toLowerCase())
        if (account) {
          keyring.setCurrentAddress(address)
          set({ 
            currentAddress: address,
            lastSelectedAddress: address, // 记住用户选择
            balance: '0',
            balanceFormatted: '0',
            delegationStatus: null,
            approvals: [],
          })
          get().refreshAll()
        }
      },

      // 切换网络
      switchNetwork: async (chainId: number) => {
        set({ currentChainId: chainId })
        get().refreshAll()
      },

      // 添加自定义网络
      addCustomNetwork: async (input: CustomNetworkInput) => {
        const network = await chainService.addCustomNetwork(input)
        set(state => ({
          customNetworks: [...state.customNetworks, network],
        }))
        return network
      },

      // 删除自定义网络
      removeCustomNetwork: (chainId: number) => {
        chainService.removeCustomNetwork(chainId)
        set(state => ({
          customNetworks: state.customNetworks.filter(n => n.chainId !== chainId),
          // 如果删除的是当前网络，切换到主网
          currentChainId: state.currentChainId === chainId ? 1 : state.currentChainId,
        }))
      },

      // 获取所有网络（默认 + 自定义）
      getAllNetworks: () => {
        const { customNetworks, customRpcUrls } = get()
        // 合并默认网络（可能有自定义 RPC）和自定义网络
        const defaultWithCustomRpc = DEFAULT_NETWORKS.map(n => ({
          ...n,
          rpcUrl: customRpcUrls[n.chainId] || n.rpcUrl,
        }))
        return [...defaultWithCustomRpc, ...customNetworks]
      },

      // 设置自定义 RPC
      setCustomRpc: async (chainId: number, rpcUrl: string) => {
        // 更新 chainService 中的客户端（会自动验证）
        await chainService.setCustomRpcUrl(chainId, rpcUrl)

        set(state => ({
          customRpcUrls: {
            ...state.customRpcUrls,
            [chainId]: rpcUrl,
          },
        }))

        // 如果是当前网络，刷新数据
        if (get().currentChainId === chainId) {
          get().refreshAll()
        }
      },

      // 获取自定义 RPC
      getCustomRpc: (chainId: number) => {
        return get().customRpcUrls[chainId]
      },

      // 重置 RPC 为默认值
      resetRpcToDefault: (chainId: number) => {
        chainService.removeCustomRpcUrl(chainId)
        set(state => {
          const newCustomRpcUrls = { ...state.customRpcUrls }
          delete newCustomRpcUrls[chainId]
          return { customRpcUrls: newCustomRpcUrls }
        })

        if (get().currentChainId === chainId) {
          get().refreshAll()
        }
      },

      // 设置自定义浏览器 API
      setCustomExplorerApi: (chainId: number, apiUrl: string, apiKey: string) => {
        chainService.setCustomExplorerApi(chainId, apiUrl, apiKey)
        set(state => ({
          customExplorerApis: {
            ...state.customExplorerApis,
            [chainId]: { apiUrl, apiKey },
          },
        }))
      },

      // 移除自定义浏览器 API
      removeCustomExplorerApi: (chainId: number) => {
        chainService.removeCustomExplorerApi(chainId)
        set(state => {
          const newCustomExplorerApis = { ...state.customExplorerApis }
          delete newCustomExplorerApis[chainId]
          return { customExplorerApis: newCustomExplorerApis }
        })
      },

      // 设置 Covalent API Key
      setCovalentApiKey: (apiKey: string) => {
        chainService.setCovalentApiKey(apiKey)
        set({ covalentApiKey: apiKey })
      },

      // 刷新余额
      refreshBalance: async () => {
        const { currentAddress, currentChainId } = get()
        if (!currentAddress) return

        try {
          const { balance, formatted } = await chainService.getBalance(
            currentAddress,
            currentChainId
          )
          set({
            balance: balance.toString(),
            balanceFormatted: formatted,
          })
        } catch (error) {
          console.error('Failed to refresh balance:', error)
        }
      },

      // 刷新 7702 状态
      refresh7702Status: async () => {
        const { currentAddress, currentChainId } = get()
        if (!currentAddress) return

        try {
          const status = await chainService.check7702Status(
            currentAddress,
            currentChainId
          )
          set({ delegationStatus: status })
        } catch (error) {
          console.error('Failed to check 7702 status:', error)
        }
      },

      // 刷新授权
      refreshApprovals: async () => {
        const { currentAddress, currentChainId } = get()
        if (!currentAddress) return

        set({ approvalsLoading: true })
        try {
          const approvals = await chainService.scanApprovals(
            currentAddress,
            currentChainId
          )
          set({ approvals, approvalsLoading: false })
        } catch (error) {
          console.error('Failed to scan approvals:', error)
          set({ approvalsLoading: false })
        }
      },

      // 刷新所有数据
      refreshAll: async () => {
        const { refreshBalance, refresh7702Status, refreshApprovals } = get()
        await Promise.all([
          refreshBalance(),
          refresh7702Status(),
          refreshApprovals(),
        ])
      },

      // 撤销授权
      revokeApproval: async (tokenAddress: Address, spenderAddress: Address) => {
        const { currentAddress, currentChainId } = get()
        if (!currentAddress) return null

        try {
          // 获取交易参数
          const txParams = await chainService.getRevokeTransaction(
            tokenAddress,
            currentAddress,
            spenderAddress,
            currentChainId
          )

          // 获取 nonce
          const client = chainService.getClient(currentChainId)
          if (!client) throw new Error('Client not available')

          const nonce = await client.getTransactionCount({
            address: currentAddress,
          })

          // 使用 keyring 签名交易
          const signedTx = await keyring.signTransaction({
            to: txParams.to,
            data: txParams.data,
            gas: txParams.gas,
            gasPrice: txParams.gasPrice,
            chainId: txParams.chainId,
            nonce,
            value: BigInt(0),
          }, currentAddress)

          // 发送交易
          const hash = await client.sendRawTransaction({
            serializedTransaction: signedTx,
          })

          console.log('[Revoke] 交易已发送:', hash)

          // 刷新授权列表
          setTimeout(() => {
            get().refreshApprovals()
          }, 3000)

          return { hash }
        } catch (error) {
          console.error('[Revoke] 撤销授权失败:', error)
          throw error
        }
      },

      // 错误处理
      setError: (error: string | null) => set({ error }),
      clearError: () => set({ error: null }),
    }),
    {
      name: 'elon-wallet-store',
      partialize: (state) => ({
        currentChainId: state.currentChainId,
        customNetworks: state.customNetworks,
        customRpcUrls: state.customRpcUrls,
        customExplorerApis: state.customExplorerApis,
        covalentApiKey: state.covalentApiKey,
        lastSelectedAddress: state.lastSelectedAddress,
        unlockExpireTime: state.unlockExpireTime,
      }),
      onRehydrateStorage: () => (state) => {
        // 先恢复自定义 RPC（优先级最高）
        if (state?.customRpcUrls && Object.keys(state.customRpcUrls).length > 0) {
          chainService.restoreCustomRpcUrls(state.customRpcUrls)
        }
        
        // 恢复自定义浏览器 API
        if (state?.customExplorerApis && Object.keys(state.customExplorerApis).length > 0) {
          chainService.restoreCustomExplorerApis(state.customExplorerApis)
        }

        // 恢复 Covalent API Key
        if (state?.covalentApiKey) {
          chainService.setCovalentApiKey(state.covalentApiKey)
        }
        
        // 再恢复自定义网络到 chainService
        if (state?.customNetworks) {
          state.customNetworks.forEach(network => {
            chainService.addNetwork(network)
          })
        }
      },
    }
  )
)
