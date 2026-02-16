/**
 * 链上数据服务
 * 
 * 功能：
 * 1. 获取账户余额
 * 2. 检测 EIP-7702 委托状态
 * 3. 扫描代币授权
 * 4. 获取代币余额
 */

import {
  createPublicClient,
  http,
  type Hex,
  type Address,
  type PublicClient,
  formatEther,
  formatUnits,
  parseAbi,
} from 'viem'
import { mainnet, sepolia, polygon, arbitrum, optimism, base } from 'viem/chains'

// 支持的网络
export const SUPPORTED_CHAINS = {
  1: mainnet,
  11155111: sepolia,
  137: polygon,
  42161: arbitrum,
  10: optimism,
  8453: base,
} as const

export type SupportedChainId = keyof typeof SUPPORTED_CHAINS

// 网络配置
export interface NetworkConfig {
  chainId: number
  name: string
  rpcUrl: string
  explorerUrl: string
  explorerApiUrl?: string // 浏览器 API URL
  explorerApiKey?: string // 浏览器 API Key
  nativeCurrency: {
    name: string
    symbol: string
    decimals: number
  }
  isCustom?: boolean // 是否是用户自定义网络
}

// 自定义网络配置（用于添加新网络）
export interface CustomNetworkInput {
  chainId: number
  name: string
  rpcUrl: string
  explorerUrl?: string
  explorerApiUrl?: string
  explorerApiKey?: string
  symbol?: string
}

// 默认网络配置
export const DEFAULT_NETWORKS: NetworkConfig[] = [
  {
    chainId: 1,
    name: 'Ethereum',
    rpcUrl: 'https://eth.llamarpc.com',
    explorerUrl: 'https://etherscan.io',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  },
  {
    chainId: 11155111,
    name: 'Sepolia',
    rpcUrl: 'https://rpc.sepolia.org',
    explorerUrl: 'https://sepolia.etherscan.io',
    nativeCurrency: { name: 'Sepolia ETH', symbol: 'ETH', decimals: 18 },
  },
  {
    chainId: 137,
    name: 'Polygon',
    rpcUrl: 'https://polygon-rpc.com',
    explorerUrl: 'https://polygonscan.com',
    nativeCurrency: { name: 'MATIC', symbol: 'MATIC', decimals: 18 },
  },
  {
    chainId: 42161,
    name: 'Arbitrum',
    rpcUrl: 'https://arb1.arbitrum.io/rpc',
    explorerUrl: 'https://arbiscan.io',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  },
  {
    chainId: 10,
    name: 'Optimism',
    rpcUrl: 'https://mainnet.optimism.io',
    explorerUrl: 'https://optimistic.etherscan.io',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  },
  {
    chainId: 8453,
    name: 'Base',
    rpcUrl: 'https://mainnet.base.org',
    explorerUrl: 'https://basescan.org',
    nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 },
  },
]

// ERC20 ABI
const ERC20_ABI = parseAbi([
  'function name() view returns (string)',
  'function symbol() view returns (string)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address) view returns (uint256)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'event Approval(address indexed owner, address indexed spender, uint256 value)',
  'event Transfer(address indexed from, address indexed to, uint256 value)',
])

// Etherscan API 配置（按链）
const EXPLORER_API: Record<number, { url: string; apiKey?: string }> = {
  1: { url: 'https://api.etherscan.io/api' },
  11155111: { url: 'https://api-sepolia.etherscan.io/api'},
  137: { url: 'https://api.polygonscan.com/api' },
  42161: { url: 'https://api.arbiscan.io/api' },
  10: { url: 'https://api-optimistic.etherscan.io/api' },
  8453: { url: 'https://api.basescan.org/api' },
}

// Covalent API 配置（用于获取授权）
// 免费注册: https://www.covalenthq.com/
// 每月 100,000 次免费请求
interface CovalentConfig {
  apiKey: string
}

let covalentConfig: CovalentConfig | null = null

// Covalent 链 ID 映射
const COVALENT_CHAIN_NAMES: Record<number, string> = {
  1: 'eth-mainnet',
  137: 'matic-mainnet',
  42161: 'arbitrum-mainnet',
  10: 'optimism-mainnet',
  8453: 'base-mainnet',
  11155111: 'eth-sepolia',
}

// 7702 委托状态
export interface DelegationStatus {
  isDelegated: boolean
  delegatedTo: Address | null
  delegatedContract: string | null
}

// 代币授权信息
export interface TokenApproval {
  type: 'ERC20' | 'ERC721' | 'ERC1155'
  tokenAddress: Address
  tokenName: string
  tokenSymbol: string
  spender: Address
  spenderName: string | null
  amount: string // 'unlimited' 或具体数量
  valueUSD: number | null
}

// 代币余额
export interface TokenBalance {
  address: Address
  name: string
  symbol: string
  decimals: number
  balance: string
  balanceFormatted: string
  valueUSD: number | null
}

/**
 * 链上数据服务类
 */
export class ChainService {
  private clients: Map<number, PublicClient> = new Map()
  private customNetworks: Map<number, NetworkConfig> = new Map()
  // 存储用户自定义的 RPC URL（优先级最高）
  private customRpcUrls: Map<number, string> = new Map()
  // 存储用户自定义的浏览器 API 配置
  private customExplorerApis: Map<number, { apiUrl: string; apiKey: string }> = new Map()
  // Covalent API Key
  private covalentApiKey: string | null = null

  constructor() {
    // 初始化默认网络的客户端
    for (const network of DEFAULT_NETWORKS) {
      this.initializeClient(network.chainId, network.rpcUrl)
    }
  }

  /**
   * 设置 Covalent API Key
   */
  setCovalentApiKey(apiKey: string): void {
    this.covalentApiKey = apiKey
    covalentConfig = { apiKey }
    console.log('[ChainService] Covalent API Key 已设置')
  }

  /**
   * 获取 Covalent API Key
   */
  getCovalentApiKey(): string | null {
    return this.covalentApiKey
  }

  /**
   * 初始化或更新客户端
   */
  private initializeClient(chainId: number, rpcUrl: string): void {
    const chain = SUPPORTED_CHAINS[chainId as SupportedChainId]
    const network = DEFAULT_NETWORKS.find(n => n.chainId === chainId) || this.customNetworks.get(chainId)

    if (chain) {
      const client = createPublicClient({
        chain,
        transport: http(rpcUrl),
      }) as PublicClient
      this.clients.set(chainId, client)
    } else if (network) {
      const client = createPublicClient({
        chain: {
          id: chainId,
          name: network.name,
          nativeCurrency: network.nativeCurrency,
          rpcUrls: {
            default: { http: [rpcUrl] },
          },
        },
        transport: http(rpcUrl),
      }) as PublicClient
      this.clients.set(chainId, client)
    }
  }

  /**
   * 获取当前使用的 RPC URL
   */
  getCurrentRpcUrl(chainId: number): string {
    // 优先使用用户自定义的 RPC
    const customRpc = this.customRpcUrls.get(chainId)
    if (customRpc) return customRpc

    // 其次使用自定义网络的 RPC
    const customNetwork = this.customNetworks.get(chainId)
    if (customNetwork) return customNetwork.rpcUrl

    // 最后使用默认 RPC
    const defaultNetwork = DEFAULT_NETWORKS.find(n => n.chainId === chainId)
    return defaultNetwork?.rpcUrl || ''
  }

  /**
   * 设置用户自定义 RPC（优先级最高）
   */
  async setCustomRpcUrl(chainId: number, rpcUrl: string): Promise<void> {
    // 验证 RPC 是否可用
    const chain = SUPPORTED_CHAINS[chainId as SupportedChainId]
    const network = DEFAULT_NETWORKS.find(n => n.chainId === chainId) || this.customNetworks.get(chainId)
    
    if (!network && !chain) {
      throw new Error('网络不存在')
    }

    const testClient = createPublicClient({
      chain: chain || {
        id: chainId,
        name: network!.name,
        nativeCurrency: network!.nativeCurrency,
        rpcUrls: {
          default: { http: [rpcUrl] },
        },
      },
      transport: http(rpcUrl),
    })

    // 测试连接
    try {
      const returnedChainId = await testClient.getChainId()
      if (returnedChainId !== chainId) {
        throw new Error(`Chain ID 不匹配: 期望 ${chainId}, 实际 ${returnedChainId}`)
      }
    } catch (error) {
      if ((error as Error).message.includes('Chain ID 不匹配')) {
        throw error
      }
      throw new Error(`无法连接到 RPC: ${(error as Error).message}`)
    }

    // 保存自定义 RPC 并更新客户端
    this.customRpcUrls.set(chainId, rpcUrl)
    this.initializeClient(chainId, rpcUrl)
    
    console.log(`[ChainService] 已设置 Chain ${chainId} 的自定义 RPC: ${rpcUrl}`)
  }

  /**
   * 移除用户自定义 RPC，恢复默认
   */
  removeCustomRpcUrl(chainId: number): void {
    if (this.customRpcUrls.has(chainId)) {
      this.customRpcUrls.delete(chainId)
      
      // 恢复使用默认 RPC
      const defaultNetwork = DEFAULT_NETWORKS.find(n => n.chainId === chainId)
      if (defaultNetwork) {
        this.initializeClient(chainId, defaultNetwork.rpcUrl)
        console.log(`[ChainService] 已恢复 Chain ${chainId} 的默认 RPC: ${defaultNetwork.rpcUrl}`)
      }
    }
  }

  /**
   * 检查是否有自定义 RPC
   */
  hasCustomRpcUrl(chainId: number): boolean {
    return this.customRpcUrls.has(chainId)
  }

  /**
   * 获取所有自定义 RPC 配置
   */
  getAllCustomRpcUrls(): Record<number, string> {
    const result: Record<number, string> = {}
    this.customRpcUrls.forEach((url, chainId) => {
      result[chainId] = url
    })
    return result
  }

  /**
   * 批量恢复自定义 RPC（用于启动时从存储恢复）
   */
  restoreCustomRpcUrls(customRpcs: Record<number, string>): void {
    Object.entries(customRpcs).forEach(([chainIdStr, rpcUrl]) => {
      const chainId = parseInt(chainIdStr)
      this.customRpcUrls.set(chainId, rpcUrl)
      this.initializeClient(chainId, rpcUrl)
      console.log(`[ChainService] 恢复自定义 RPC - Chain ${chainId}: ${rpcUrl}`)
    })
  }

  /**
   * 设置自定义浏览器 API
   */
  setCustomExplorerApi(chainId: number, apiUrl: string, apiKey: string): void {
    this.customExplorerApis.set(chainId, { apiUrl, apiKey })
    console.log(`[ChainService] 设置自定义浏览器 API - Chain ${chainId}: ${apiUrl}`)
  }

  /**
   * 移除自定义浏览器 API
   */
  removeCustomExplorerApi(chainId: number): void {
    this.customExplorerApis.delete(chainId)
    console.log(`[ChainService] 移除自定义浏览器 API - Chain ${chainId}`)
  }

  /**
   * 获取浏览器 API 配置（优先使用自定义）
   */
  getExplorerApi(chainId: number): { url: string; apiKey: string } | null {
    // 优先使用用户自定义的
    const custom = this.customExplorerApis.get(chainId)
    if (custom) {
      return { url: custom.apiUrl, apiKey: custom.apiKey }
    }

    // 使用默认的
    const defaultApi = EXPLORER_API[chainId]
    if (defaultApi) {
      return { url: defaultApi.url, apiKey: defaultApi.apiKey || '' }
    }

    return null
  }

  /**
   * 获取所有自定义浏览器 API 配置
   */
  getAllCustomExplorerApis(): Record<number, { apiUrl: string; apiKey: string }> {
    const result: Record<number, { apiUrl: string; apiKey: string }> = {}
    this.customExplorerApis.forEach((config, chainId) => {
      result[chainId] = config
    })
    return result
  }

  /**
   * 批量恢复自定义浏览器 API（用于启动时从存储恢复）
   */
  restoreCustomExplorerApis(configs: Record<number, { apiUrl: string; apiKey: string }>): void {
    Object.entries(configs).forEach(([chainIdStr, config]) => {
      const chainId = parseInt(chainIdStr)
      this.customExplorerApis.set(chainId, config)
      console.log(`[ChainService] 恢复自定义浏览器 API - Chain ${chainId}: ${config.apiUrl}`)
    })
  }

  /**
   * 添加网络
   */
  addNetwork(network: NetworkConfig): void {
    // 对于预定义的链，使用 viem 的链配置
    const chain = SUPPORTED_CHAINS[network.chainId as SupportedChainId]
    
    // 检查是否有用户自定义的 RPC，优先使用
    const rpcUrl = this.customRpcUrls.get(network.chainId) || network.rpcUrl
    
    if (chain) {
      const client = createPublicClient({
        chain,
        transport: http(rpcUrl),
      }) as PublicClient
      this.clients.set(network.chainId, client)
    } else {
      // 自定义链，创建通用客户端
      const client = createPublicClient({
        chain: {
          id: network.chainId,
          name: network.name,
          nativeCurrency: network.nativeCurrency,
          rpcUrls: {
            default: { http: [rpcUrl] },
          },
        },
        transport: http(rpcUrl),
      }) as PublicClient
      this.clients.set(network.chainId, client)
      this.customNetworks.set(network.chainId, network)
    }
  }

  /**
   * 更新网络 RPC（用于已有网络切换自定义节点）
   * @deprecated 使用 setCustomRpcUrl 代替
   */
  async updateNetworkRpc(chainId: number, rpcUrl: string): Promise<void> {
    return this.setCustomRpcUrl(chainId, rpcUrl)
  }

  /**
   * 添加自定义网络
   */
  async addCustomNetwork(input: CustomNetworkInput): Promise<NetworkConfig> {
    // 验证 RPC 是否可用
    const testClient = createPublicClient({
      chain: {
        id: input.chainId,
        name: input.name,
        nativeCurrency: {
          name: input.symbol || 'ETH',
          symbol: input.symbol || 'ETH',
          decimals: 18,
        },
        rpcUrls: {
          default: { http: [input.rpcUrl] },
        },
      },
      transport: http(input.rpcUrl),
    })

    // 测试连接
    try {
      const chainId = await testClient.getChainId()
      if (chainId !== input.chainId) {
        throw new Error(`Chain ID 不匹配: 期望 ${input.chainId}, 实际 ${chainId}`)
      }
    } catch (error) {
      throw new Error(`无法连接到 RPC: ${(error as Error).message}`)
    }

    const network: NetworkConfig = {
      chainId: input.chainId,
      name: input.name,
      rpcUrl: input.rpcUrl,
      explorerUrl: input.explorerUrl || '',
      nativeCurrency: {
        name: input.symbol || 'ETH',
        symbol: input.symbol || 'ETH',
        decimals: 18,
      },
      isCustom: true,
    }

    this.addNetwork(network)
    return network
  }

  /**
   * 获取所有自定义网络
   */
  getCustomNetworks(): NetworkConfig[] {
    return Array.from(this.customNetworks.values())
  }

  /**
   * 删除自定义网络
   */
  removeCustomNetwork(chainId: number): boolean {
    if (this.customNetworks.has(chainId)) {
      this.customNetworks.delete(chainId)
      this.clients.delete(chainId)
      return true
    }
    return false
  }

  /**
   * 获取客户端
   */
  getClient(chainId: number): PublicClient | undefined {
    return this.clients.get(chainId)
  }

  /**
   * 获取原生代币余额
   */
  async getBalance(address: Address, chainId: number = 1): Promise<{
    balance: bigint
    formatted: string
  }> {
    const client = this.getClient(chainId)
    if (!client) throw new Error(`Chain ${chainId} not supported`)

    const balance = await client.getBalance({ address })
    return {
      balance,
      formatted: formatEther(balance),
    }
  }

  /**
   * 检测 EIP-7702 委托状态
   * 
   * EIP-7702 账户的 code 会是一个特殊的委托前缀：
   * 0xef0100 + 委托地址 (20 bytes)
   */
  async check7702Status(address: Address, chainId: number = 1): Promise<DelegationStatus> {
    const client = this.getClient(chainId)
    if (!client) throw new Error(`Chain ${chainId} not supported`)

    try {
      const code = await client.getCode({ address })

      // 检查是否是 7702 委托
      // 委托代码格式: 0xef0100 + address (20 bytes) = 23 bytes = 46 hex chars + 0x = 48
      if (code && code.startsWith('0xef0100') && code.length === 48) {
        const delegatedTo = `0x${code.slice(8)}` as Address

        // 尝试获取委托合约的名称
        let delegatedContract: string | null = null
        try {
          delegatedContract = await this.getContractName(delegatedTo, chainId)
        } catch {
          // 忽略
        }

        return {
          isDelegated: true,
          delegatedTo,
          delegatedContract,
        }
      }

      return {
        isDelegated: false,
        delegatedTo: null,
        delegatedContract: null,
      }
    } catch {
      return {
        isDelegated: false,
        delegatedTo: null,
        delegatedContract: null,
      }
    }
  }

  /**
   * 获取合约名称（从已知数据库或链上）
   */
  async getContractName(address: Address, chainId: number): Promise<string | null> {
    // 已知合约映射
    const knownContracts: Record<string, string> = {
      '0x41675c099f32341bf84bfc5382af534df5c7461a': 'Safe Smart Account',
      '0x0000000071727de22e5e9d8baf0edac6f37da032': 'ERC-4337 EntryPoint',
      '0xc36442b4a4522e871399cd717abdd847ab11fe88': 'Uniswap V3 Positions NFT',
      '0x7a250d5630b4cf539739df2c5dacb4c659f2488d': 'Uniswap V2 Router',
      '0xe592427a0aece92de3edee1f18e0157c05861564': 'Uniswap V3 Router',
      '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45': 'Uniswap Universal Router',
      '0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad': 'Uniswap Universal Router 2',
      '0xd9e1ce17f2641f24ae83637ab66a2cca9c378b9f': 'SushiSwap Router',
      '0xdef1c0ded9bec7f1a1670819833240f027b25eff': '0x Exchange Proxy',
      '0x1111111254eeb25477b68fb85ed929f73a960582': '1inch Router V5',
      '0x111111125421ca6dc452d289314280a0f8842a65': '1inch Router V6',
      '0x881d40237659c251811cec9c364ef91dc08d300c': 'MetaMask Swap Router',
      '0x00000000006c3852cbef3e08e8df289169ede581': 'OpenSea Seaport',
      '0x00000000000000adc04c56bf30ac9d3c0aaf14dc': 'OpenSea Seaport 1.5',
      '0x87870bca3f3fd6335c3f4ce8392d69350b4fa4e2': 'Aave V3 Pool',
      '0xba12222222228d8ba445958a75a0704d566bf2c8': 'Balancer Vault',
      '0x7f39c581f595b53c5cb19bd0b3f8da6c935e2ca0': 'Lido wstETH',
      '0x000000000022d473030f116ddee9f6b43ac78ba3': 'Permit2',
    }

    const known = knownContracts[address.toLowerCase()]
    if (known) return known

    // 尝试从链上获取
    const client = this.getClient(chainId)
    if (!client) return null

    try {
      const name = await client.readContract({
        address,
        abi: parseAbi(['function name() view returns (string)']),
        functionName: 'name',
      })
      return name as string
    } catch {
      return null
    }
  }

  /**
   * 获取 ERC20 代币余额
   */
  async getTokenBalance(
    tokenAddress: Address,
    ownerAddress: Address,
    chainId: number = 1
  ): Promise<TokenBalance | null> {
    const client = this.getClient(chainId)
    if (!client) return null

    try {
      const [name, symbol, decimals, balance] = await Promise.all([
        client.readContract({
          address: tokenAddress,
          abi: ERC20_ABI,
          functionName: 'name',
        }),
        client.readContract({
          address: tokenAddress,
          abi: ERC20_ABI,
          functionName: 'symbol',
        }),
        client.readContract({
          address: tokenAddress,
          abi: ERC20_ABI,
          functionName: 'decimals',
        }),
        client.readContract({
          address: tokenAddress,
          abi: ERC20_ABI,
          functionName: 'balanceOf',
          args: [ownerAddress],
        }),
      ])

      return {
        address: tokenAddress,
        name: name as string,
        symbol: symbol as string,
        decimals: decimals as number,
        balance: (balance as bigint).toString(),
        balanceFormatted: formatUnits(balance as bigint, decimals as number),
        valueUSD: null,
      }
    } catch {
      return null
    }
  }

  /**
   * 获取 ERC20 授权额度
   */
  async getERC20Allowance(
    tokenAddress: Address,
    ownerAddress: Address,
    spenderAddress: Address,
    chainId: number = 1
  ): Promise<bigint> {
    const client = this.getClient(chainId)
    if (!client) throw new Error(`Chain ${chainId} not supported`)

    const allowance = await client.readContract({
      address: tokenAddress,
      abi: ERC20_ABI,
      functionName: 'allowance',
      args: [ownerAddress, spenderAddress],
    })

    return allowance as bigint
  }

  /**
   * 构建撤销授权交易数据
   * 撤销授权 = approve(spender, 0)
   */
  buildRevokeApprovalData(
    spenderAddress: Address
  ): `0x${string}` {
    // ERC20 approve(address spender, uint256 amount) 函数签名
    // approve 的 selector 是 0x095ea7b3
    const selector = '0x095ea7b3'
    // spender 地址，补齐到 32 字节
    const spenderPadded = spenderAddress.slice(2).toLowerCase().padStart(64, '0')
    // amount = 0，32 字节的 0
    const amountPadded = '0'.repeat(64)
    
    return `${selector}${spenderPadded}${amountPadded}` as `0x${string}`
  }

  /**
   * 估算撤销授权的 Gas
   */
  async estimateRevokeGas(
    tokenAddress: Address,
    ownerAddress: Address,
    spenderAddress: Address,
    chainId: number = 1
  ): Promise<bigint> {
    const client = this.getClient(chainId)
    if (!client) throw new Error(`Chain ${chainId} not supported`)

    const data = this.buildRevokeApprovalData(spenderAddress)
    
    try {
      const gas = await client.estimateGas({
        account: ownerAddress,
        to: tokenAddress,
        data,
      })
      // 增加 20% 的 buffer
      return (gas * BigInt(120)) / BigInt(100)
    } catch (error) {
      console.error('[Revoke] Gas 估算失败:', error)
      // 默认返回 60000 gas
      return BigInt(60000)
    }
  }

  /**
   * 获取撤销授权的完整交易参数
   */
  async getRevokeTransaction(
    tokenAddress: Address,
    ownerAddress: Address,
    spenderAddress: Address,
    chainId: number = 1
  ): Promise<{
    to: Address
    data: `0x${string}`
    gas: bigint
    gasPrice: bigint
    chainId: number
  }> {
    const client = this.getClient(chainId)
    if (!client) throw new Error(`Chain ${chainId} not supported`)

    const data = this.buildRevokeApprovalData(spenderAddress)
    const [gas, gasPrice] = await Promise.all([
      this.estimateRevokeGas(tokenAddress, ownerAddress, spenderAddress, chainId),
      client.getGasPrice(),
    ])

    return {
      to: tokenAddress,
      data,
      gas,
      gasPrice,
      chainId,
    }
  }

  /**
   * 扫描 ERC20 授权
   * 优先级: 1. Covalent API (最完整) 2. Etherscan getLogs 3. tokentx + 常见spender 4. 常见代币列表
   */
  async scanApprovals(
    ownerAddress: Address,
    chainId: number = 1
  ): Promise<TokenApproval[]> {
    const client = this.getClient(chainId)
    if (!client) return []

    console.log(`[Approvals] ========== 开始扫描授权 ==========`)
    console.log(`[Approvals] 地址: ${ownerAddress}`)
    console.log(`[Approvals] 链 ID: ${chainId}`)
    console.log(`[Approvals] Covalent API Key: ${this.covalentApiKey ? '已配置' : '未配置'}`)

    // 方法1: 尝试使用 Covalent API（最完整，直接返回授权列表）
    if (this.covalentApiKey) {
      console.log(`[Approvals] 尝试使用 Covalent API...`)
      const covalentResult = await this.scanApprovalsByCovalent(ownerAddress, chainId)
      if (covalentResult.length > 0) {
        console.log(`[Approvals] Covalent API 返回 ${covalentResult.length} 条授权`)
        return covalentResult
      }
      console.log(`[Approvals] Covalent API 返回 0 条，尝试其他方法...`)
    }

    // 方法2: 使用 Etherscan getLogs API
    const explorerApi = this.getExplorerApi(chainId)
    const approvalMap = new Map<string, { token: Address; spender: Address }>()

    if (explorerApi) {
      // 尝试 getLogs
      const logsResult = await this.scanApprovalsByLogs(ownerAddress, chainId, explorerApi)
      if (logsResult.size > 0) {
        logsResult.forEach((v, k) => approvalMap.set(k, v))
      } else {
        // getLogs 失败，尝试 tokentx 备用方法
        await this.fallbackApprovalScan(ownerAddress, explorerApi, approvalMap)
      }
    }

    // 方法3: 如果都没有结果，使用常见代币列表
    if (approvalMap.size === 0) {
      console.log(`[Approvals] 使用常见代币列表作为备选...`)
      this.addCommonTokenSpenderPairs(approvalMap)
    }

    // 查询当前 allowance
    return this.queryAllowances(ownerAddress, chainId, approvalMap, client)
  }

  /**
   * 使用 Covalent API 扫描授权（最完整的方法）
   * 免费注册: https://www.covalenthq.com/
   */
  private async scanApprovalsByCovalent(
    ownerAddress: Address,
    chainId: number
  ): Promise<TokenApproval[]> {
    const chainName = COVALENT_CHAIN_NAMES[chainId]
    if (!chainName || !this.covalentApiKey) {
      console.log(`[Approvals] Covalent 不支持此链或未配置 API Key`)
      console.log(`[Approvals] chainName: ${chainName}, apiKey: ${this.covalentApiKey ? '已设置' : '未设置'}`)
      return []
    }

    try {
      console.log(`[Approvals] 使用 Covalent API 查询授权...`)
      console.log(`[Approvals] Chain: ${chainName}`)
      console.log(`[Approvals] API Key 前缀: ${this.covalentApiKey.substring(0, 10)}...`)
      
      // Covalent GoldRush Token Approvals API
      // 正确的端点: /v1/{chainName}/approvals/{walletAddress}/
      const url = `https://api.covalenthq.com/v1/${chainName}/approvals/${ownerAddress}/`
      
      console.log(`[Approvals] Covalent URL: ${url}`)
      
      const response = await fetch(url, {
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.covalentApiKey}`,
        },
      })
      
      console.log(`[Approvals] Covalent 响应状态:`, response.status)
      
      const data = await response.json()
      
      console.log(`[Approvals] Covalent 响应数据:`, JSON.stringify(data).slice(0, 300))

      if (data.error || !data.data) {
        console.log(`[Approvals] Covalent API 错误:`, data.error_message || data.error || 'Unknown error')
        return []
      }

      const approvals: TokenApproval[] = []
      const items = data.data?.items || []

      console.log(`[Approvals] Covalent 返回 ${items.length} 个授权记录`)
      
      // 打印第一个 item 的结构用于调试
      if (items.length > 0) {
        console.log(`[Approvals] 第一个 item 结构:`, JSON.stringify(items[0]).slice(0, 500))
      }

      for (const item of items) {
        // Covalent GoldRush API 返回格式：每个 item 是一个代币，包含 spenders 数组
        const tokenAddress = (item.token_address || item.contract_address)?.toLowerCase() as Address
        const tokenName = item.token_address_label || item.token_name || 'Unknown'
        const tokenSymbol = item.ticker_symbol || item.token_symbol || '???'
        const decimals = item.contract_decimals || item.token_decimals || 18
        
        // 处理 spenders 数组
        if (item.spenders && Array.isArray(item.spenders)) {
          for (const spender of item.spenders) {
            const spAddr = spender.spender_address?.toLowerCase() as Address
            if (!spAddr) continue
            
            const spAllowance = spender.allowance || '0'
            
            // 跳过 0 授权
            if (spAllowance === '0' || spAllowance === '0x0') continue
            
            // 检查是否是 UNLIMITED 字符串或超大数值
            const isUnlimited = 
              spAllowance === 'UNLIMITED' || 
              spAllowance === 'unlimited' ||
              (typeof spAllowance === 'string' && !isNaN(Number(spAllowance)) && BigInt(spAllowance) > BigInt('0xffffffffffffffffffffffffffffff'))
            
            const spenderName = this.getKnownContractName(spAddr) || spender.spender_address_label || null
            
            let amountStr = 'unlimited'
            if (!isUnlimited && typeof spAllowance === 'string' && !isNaN(Number(spAllowance))) {
              try {
                amountStr = (BigInt(spAllowance) / BigInt(10 ** decimals)).toString()
              } catch {
                amountStr = spAllowance
              }
            }
            
            approvals.push({
              type: 'ERC20',
              tokenAddress,
              tokenName,
              tokenSymbol,
              spender: spAddr,
              spenderName,
              amount: amountStr,
              valueUSD: null,
            })
          }
        }
      }

      return approvals
    } catch (error) {
      console.log(`[Approvals] Covalent API 调用出错:`, error)
      return []
    }
  }

  /**
   * 获取已知合约名称（同步方法）
   */
  private getKnownContractName(address: string): string | null {
    const knownContracts: Record<string, string> = {
      '0xc36442b4a4522e871399cd717abdd847ab11fe88': 'Uniswap V3 Positions NFT',
      '0x7a250d5630b4cf539739df2c5dacb4c659f2488d': 'Uniswap V2 Router',
      '0xe592427a0aece92de3edee1f18e0157c05861564': 'Uniswap V3 Router',
      '0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45': 'Uniswap Universal Router',
      '0x3fc91a3afd70395cd496c647d5a6cc9d4b2b7fad': 'Uniswap Universal Router 2',
      '0x1111111254eeb25477b68fb85ed929f73a960582': '1inch Router V5',
      '0x000000000022d473030f116ddee9f6b43ac78ba3': 'Permit2',
      '0xd9e1ce17f2641f24ae83637ab66a2cca9c378b9f': 'SushiSwap Router',
      '0xdef1c0ded9bec7f1a1670819833240f027b25eff': '0x Exchange Proxy',
    }
    return knownContracts[address.toLowerCase()] || null
  }

  /**
   * 使用 Etherscan getLogs API 扫描授权事件
   */
  private async scanApprovalsByLogs(
    ownerAddress: Address,
    chainId: number,
    explorerApi: { url: string; apiKey: string }
  ): Promise<Map<string, { token: Address; spender: Address }>> {
    const approvalMap = new Map<string, { token: Address; spender: Address }>()
    
    const APPROVAL_TOPIC = '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925'
    const ownerTopic = `0x000000000000000000000000${ownerAddress.slice(2).toLowerCase()}`

    try {
      console.log(`[Approvals] 使用 Etherscan getLogs API 查询...`)
      
      const url = `${explorerApi.url}?module=logs&action=getLogs&fromBlock=0&toBlock=latest&topic0=${APPROVAL_TOPIC}&topic1=${ownerTopic}&topic0_1_opr=and&apikey=${explorerApi.apiKey}`
      
      const response = await fetch(url)
      const data = await response.json()

      console.log(`[Approvals] getLogs 响应: status=${data.status}, message=${data.message}`)

      if (data.status === '1' && Array.isArray(data.result)) {
        console.log(`[Approvals] 找到 ${data.result.length} 个 Approval 事件`)
        
        for (const log of data.result) {
          if (log.topics && log.topics.length >= 3) {
            const tokenAddress = log.address.toLowerCase() as Address
            const spenderAddress = ('0x' + log.topics[2].slice(26).toLowerCase()) as Address
            
            const key = `${tokenAddress}-${spenderAddress}`
            if (!approvalMap.has(key)) {
              approvalMap.set(key, { token: tokenAddress, spender: spenderAddress })
            }
          }
        }
        
        console.log(`[Approvals] 从事件中提取了 ${approvalMap.size} 个唯一组合`)
      } else {
        console.log(`[Approvals] getLogs 返回错误:`, data.message || data.result)
      }
    } catch (error) {
      console.log(`[Approvals] getLogs 调用出错:`, error)
    }

    return approvalMap
  }

  /**
   * 添加常见的 token-spender 组合
   */
  private addCommonTokenSpenderPairs(approvalMap: Map<string, { token: Address; spender: Address }>): void {
    const COMMON_TOKENS: Address[] = [
      '0xdAC17F958D2ee523a2206206994597C13D831ec7', // USDT
      '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', // USDC
      '0x6B175474E89094C44Da98b954EescdeCB5BE3830', // DAI
      '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', // WETH
      '0x95aD61b0a150d79219dCF64E1E6Cc01f0B64C4cE', // SHIB
      '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599', // WBTC
      '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984', // UNI
      '0x514910771AF9Ca656af840dff83E8264EcF986CA', // LINK
      '0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9', // AAVE
    ]

    const COMMON_SPENDERS: Address[] = [
      '0xC36442b4a4522E871399CD717aBDD847Ab11FE88', // Uniswap V3 Positions NFT
      '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D', // Uniswap V2
      '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45', // Uniswap Universal
      '0x3fC91A3afd70395Cd496C647d5a6CC9D4B2b7FAD', // Uniswap Universal Router 2
      '0xE592427A0AEce92De3Edee1F18E0157C05861564', // Uniswap V3 Router
      '0x1111111254EEB25477B68fb85Ed929f73A960582', // 1inch Router V5
      '0x000000000022D473030F116dDEE9F6B43aC78BA3', // Permit2
    ]

    for (const token of COMMON_TOKENS) {
      for (const spender of COMMON_SPENDERS) {
        approvalMap.set(`${token.toLowerCase()}-${spender.toLowerCase()}`, {
          token: token.toLowerCase() as Address,
          spender: spender.toLowerCase() as Address,
        })
      }
    }
  }

  /**
   * 查询所有 token-spender 组合的当前 allowance
   */
  private async queryAllowances(
    ownerAddress: Address,
    chainId: number,
    approvalMap: Map<string, { token: Address; spender: Address }>,
    client: PublicClient
  ): Promise<TokenApproval[]> {
    const approvals: TokenApproval[] = []
    
    console.log(`[Approvals] 正在检查 ${approvalMap.size} 个组合的当前授权额度...`)

    // 查询每个组合的当前 allowance
    const queries: Promise<void>[] = []

    for (const { token, spender } of approvalMap.values()) {
      queries.push(
        (async () => {
          try {
            const allowance = await client.readContract({
              address: token,
              abi: ERC20_ABI,
              functionName: 'allowance',
              args: [ownerAddress, spender],
            }) as bigint

            if (allowance > 0n) {
              // 获取代币信息
              let tokenName = 'Unknown'
              let tokenSymbol = '???'
              let decimals = 18

              try {
                const [name, symbol, dec] = await Promise.all([
                  client.readContract({ address: token, abi: ERC20_ABI, functionName: 'name' }),
                  client.readContract({ address: token, abi: ERC20_ABI, functionName: 'symbol' }),
                  client.readContract({ address: token, abi: ERC20_ABI, functionName: 'decimals' }),
                ])
                tokenName = name as string
                tokenSymbol = symbol as string
                decimals = dec as number
              } catch {
                // 忽略
              }

              // 尝试获取 spender 名称
              const spenderName = await this.getContractName(spender, chainId)

              const isUnlimited = allowance >= BigInt('0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff') / 2n

              console.log(`[Approvals] Found: ${tokenSymbol} -> ${spenderName || spender}: ${isUnlimited ? 'unlimited' : formatUnits(allowance, decimals)}`)

              approvals.push({
                type: 'ERC20',
                tokenAddress: token,
                tokenName,
                tokenSymbol,
                spender,
                spenderName,
                amount: isUnlimited ? 'unlimited' : formatUnits(allowance, decimals),
                valueUSD: null,
              })
            }
          } catch {
            // 忽略单个查询错误
          }
        })()
      )
    }

    await Promise.all(queries)

    console.log(`[Approvals] Found ${approvals.length} active approvals`)
    return approvals
  }

  /**
   * 备用授权扫描方法：使用 tokentx API + 常见 spender 列表
   */
  private async fallbackApprovalScan(
    ownerAddress: Address,
    explorerApi: { url: string; apiKey: string },
    approvalMap: Map<string, { token: Address; spender: Address }>
  ): Promise<void> {
    try {
      console.log(`[Approvals] Using fallback method: tokentx API...`)
      
      // 获取该地址的所有 ERC20 代币交易
      const url = `${explorerApi.url}?module=account&action=tokentx&address=${ownerAddress}&startblock=0&endblock=99999999&sort=desc&apikey=${explorerApi.apiKey}`
      
      const response = await fetch(url)
      const data = await response.json()

      if (data.status === '1' && Array.isArray(data.result)) {
        console.log(`[Approvals] Fallback: Found ${data.result.length} token transactions`)
        
        // 提取所有涉及的代币地址（去重）
        const tokenAddresses = new Set<string>()
        for (const tx of data.result) {
          tokenAddresses.add(tx.contractAddress.toLowerCase())
        }
        
        console.log(`[Approvals] Fallback: Found ${tokenAddresses.size} unique tokens`)

        // 常见的 spender 地址
        const commonSpenders: Address[] = [
          '0xC36442b4a4522E871399CD717aBDD847Ab11FE88', // Uniswap V3 Positions NFT
          '0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D', // Uniswap V2 Router
          '0xE592427A0AEce92De3Edee1F18E0157C05861564', // Uniswap V3 Router
          '0x68b3465833fb72A70ecDF485E0e4C7bD8665Fc45', // Uniswap Universal Router
          '0x3fC91A3afd70395Cd496C647d5a6CC9D4B2b7FAD', // Uniswap Universal Router 2
          '0xd9e1cE17f2641f24aE83637ab66a2cca9C378B9F', // SushiSwap Router
          '0xDef1C0ded9bec7F1a1670819833240f027b25EfF', // 0x Exchange Proxy
          '0x1111111254EEB25477B68fb85Ed929f73A960582', // 1inch Router V5
          '0x111111125421cA6dc452d289314280a0f8842A65', // 1inch Router V6
          '0x881D40237659C251811CEC9c364ef91dC08D300C', // Metamask Swap Router
          '0x00000000006c3852cbEf3e08E8dF289169EdE581', // OpenSea Seaport
          '0x00000000000000ADc04C56Bf30aC9d3c0aAF14dC', // OpenSea Seaport 1.5
          '0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2', // Aave V3 Pool
          '0xBA12222222228d8Ba445958a75a0704d566BF2C8', // Balancer Vault
          '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0', // Lido wstETH
          '0x000000000022D473030F116dDEE9F6B43aC78BA3', // Permit2
        ]

        // 为每个代币检查常见 spender 的授权
        for (const tokenAddress of tokenAddresses) {
          for (const spender of commonSpenders) {
            const key = `${tokenAddress}-${spender.toLowerCase()}`
            if (!approvalMap.has(key)) {
              approvalMap.set(key, { 
                token: tokenAddress as Address, 
                spender: spender.toLowerCase() as Address 
              })
            }
          }
        }
      }
    } catch (error) {
      console.log(`[Approvals] Fallback method error:`, error)
    }
  }

  /**
   * 获取交易 Gas 估算
   */
  async estimateGas(params: {
    from: Address
    to: Address
    value?: bigint
    data?: Hex
    chainId?: number
  }): Promise<bigint> {
    const client = this.getClient(params.chainId || 1)
    if (!client) throw new Error('Chain not supported')

    return client.estimateGas({
      account: params.from,
      to: params.to,
      value: params.value,
      data: params.data,
    })
  }

  /**
   * 获取当前 Gas 价格
   */
  async getGasPrice(chainId: number = 1): Promise<bigint> {
    const client = this.getClient(chainId)
    if (!client) throw new Error('Chain not supported')

    return client.getGasPrice()
  }

  /**
   * 获取账户 nonce
   */
  async getNonce(address: Address, chainId: number = 1): Promise<number> {
    const client = this.getClient(chainId)
    if (!client) throw new Error('Chain not supported')

    return client.getTransactionCount({ address })
  }

  /**
   * 发送已签名的交易
   */
  async sendRawTransaction(signedTx: Hex, chainId: number = 1): Promise<Hex> {
    const client = this.getClient(chainId)
    if (!client) throw new Error('Chain not supported')

    return client.sendRawTransaction({ serializedTransaction: signedTx })
  }
}

// 单例
export const chainService = new ChainService()
