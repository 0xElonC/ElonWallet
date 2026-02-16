/**
 * Background Service Worker
 * 
 * 处理：
 * 1. RPC 请求
 * 2. 签名请求
 * 3. 连接管理
 * 4. 消息转发
 */

import { keyring } from '../lib/keyring'
import { chainService } from '../lib/chain-service'
import type { Hex, Address } from 'viem'

// 连接的站点
interface ConnectedSite {
  origin: string
  name: string
  icon: string
  connectedAt: number
}

// 待处理的请求
interface PendingRequest {
  id: string
  method: string
  params: unknown[]
  origin: string
  tabId: number
  resolve: (result: unknown) => void
  reject: (error: Error) => void
}

// 状态
let connectedSites: Map<string, ConnectedSite> = new Map()
let pendingRequests: Map<string, PendingRequest> = new Map()
let currentChainId = 1

// 加载已连接站点
async function loadConnectedSites() {
  const { connectedSites: sites } = await chrome.storage.local.get('connectedSites')
  if (sites) {
    connectedSites = new Map(Object.entries(sites))
  }
}

// 保存已连接站点
async function saveConnectedSites() {
  await chrome.storage.local.set({
    connectedSites: Object.fromEntries(connectedSites),
  })
}

// 检查站点是否已连接
function isConnected(origin: string): boolean {
  return connectedSites.has(origin)
}

// 生成请求 ID
function generateRequestId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

// 处理 RPC 请求
async function handleRpcRequest(
  method: string,
  params: unknown[],
  origin: string,
  tabId: number
): Promise<unknown> {
  console.log('[ElonWallet BG] RPC:', method, params)

  switch (method) {
    // 连接请求
    case 'eth_requestAccounts':
    case 'wallet_requestPermissions': {
      if (isConnected(origin)) {
        const address = keyring.getCurrentAddress()
        return address ? [address] : []
      }
      
      // 需要用户确认连接
      return new Promise((resolve, reject) => {
        const requestId = generateRequestId()
        pendingRequests.set(requestId, {
          id: requestId,
          method,
          params,
          origin,
          tabId,
          resolve,
          reject,
        })

        // 打开确认弹窗
        chrome.windows.create({
          url: `popup.html#/connect?requestId=${requestId}&origin=${encodeURIComponent(origin)}`,
          type: 'popup',
          width: 400,
          height: 600,
          focused: true,
        })
      })
    }

    // 获取账户
    case 'eth_accounts': {
      if (!isConnected(origin)) return []
      const address = keyring.getCurrentAddress()
      return address ? [address] : []
    }

    // 获取链 ID
    case 'eth_chainId': {
      return `0x${currentChainId.toString(16)}`
    }

    // 获取网络版本
    case 'net_version': {
      return currentChainId.toString()
    }

    // 获取余额
    case 'eth_getBalance': {
      const [address, block] = params as [Address, string]
      const { balance } = await chainService.getBalance(address, currentChainId)
      return `0x${balance.toString(16)}`
    }

    // 获取代码（用于检测 7702）
    case 'eth_getCode': {
      const [address] = params as [Address]
      const client = chainService.getClient(currentChainId)
      if (!client) throw new Error('Chain not supported')
      const code = await client.getCode({ address })
      return code || '0x'
    }

    // 获取 nonce
    case 'eth_getTransactionCount': {
      const [address] = params as [Address]
      const nonce = await chainService.getNonce(address, currentChainId)
      return `0x${nonce.toString(16)}`
    }

    // Gas 估算
    case 'eth_estimateGas': {
      const [txParams] = params as [{ from: Address; to: Address; value?: string; data?: Hex }]
      const gas = await chainService.estimateGas({
        from: txParams.from,
        to: txParams.to,
        value: txParams.value ? BigInt(txParams.value) : undefined,
        data: txParams.data,
        chainId: currentChainId,
      })
      return `0x${gas.toString(16)}`
    }

    // Gas 价格
    case 'eth_gasPrice': {
      const gasPrice = await chainService.getGasPrice(currentChainId)
      return `0x${gasPrice.toString(16)}`
    }

    // 发送交易
    case 'eth_sendTransaction': {
      if (!isConnected(origin)) {
        throw new Error('Not connected')
      }

      // 需要用户确认
      return new Promise((resolve, reject) => {
        const requestId = generateRequestId()
        pendingRequests.set(requestId, {
          id: requestId,
          method,
          params,
          origin,
          tabId,
          resolve,
          reject,
        })

        chrome.windows.create({
          url: `popup.html#/sign?requestId=${requestId}&type=transaction`,
          type: 'popup',
          width: 400,
          height: 600,
          focused: true,
        })
      })
    }

    // 签名消息
    case 'personal_sign': {
      if (!isConnected(origin)) {
        throw new Error('Not connected')
      }

      return new Promise((resolve, reject) => {
        const requestId = generateRequestId()
        pendingRequests.set(requestId, {
          id: requestId,
          method,
          params,
          origin,
          tabId,
          resolve,
          reject,
        })

        chrome.windows.create({
          url: `popup.html#/sign?requestId=${requestId}&type=message`,
          type: 'popup',
          width: 400,
          height: 600,
          focused: true,
        })
      })
    }

    // EIP-712 签名
    case 'eth_signTypedData':
    case 'eth_signTypedData_v3':
    case 'eth_signTypedData_v4': {
      if (!isConnected(origin)) {
        throw new Error('Not connected')
      }

      return new Promise((resolve, reject) => {
        const requestId = generateRequestId()
        pendingRequests.set(requestId, {
          id: requestId,
          method,
          params,
          origin,
          tabId,
          resolve,
          reject,
        })

        chrome.windows.create({
          url: `popup.html#/sign?requestId=${requestId}&type=typedData`,
          type: 'popup',
          width: 400,
          height: 600,
          focused: true,
        })
      })
    }

    // 切换链
    case 'wallet_switchEthereumChain': {
      const [{ chainId }] = params as [{ chainId: string }]
      const newChainId = parseInt(chainId, 16)
      
      // 检查是否支持
      if (!chainService.getClient(newChainId)) {
        throw new Error(`Chain ${newChainId} not supported`)
      }

      currentChainId = newChainId
      
      // 通知所有标签页
      chrome.tabs.query({}, (tabs) => {
        tabs.forEach((tab) => {
          if (tab.id) {
            chrome.tabs.sendMessage(tab.id, {
              type: 'CHAIN_CHANGED',
              chainId: `0x${newChainId.toString(16)}`,
            }).catch(() => {})
          }
        })
      })

      return null
    }

    default:
      throw new Error(`Method ${method} not supported`)
  }
}

// 处理用户确认结果
function handleUserResponse(requestId: string, approved: boolean, result?: unknown) {
  const request = pendingRequests.get(requestId)
  if (!request) return

  pendingRequests.delete(requestId)

  if (approved) {
    request.resolve(result)
  } else {
    request.reject(new Error('User rejected the request'))
  }
}

// 监听消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const { type, payload } = message

  switch (type) {
    // 来自 content script 的 RPC 请求
    case 'RPC_REQUEST': {
      const { method, params, origin } = payload
      const tabId = sender.tab?.id || 0

      handleRpcRequest(method, params, origin, tabId)
        .then((result) => {
          sendResponse({ success: true, result })
        })
        .catch((error) => {
          sendResponse({ success: false, error: error.message })
        })

      return true // 异步响应
    }

    // 获取待处理请求
    case 'GET_PENDING_REQUEST': {
      const { requestId } = payload
      const request = pendingRequests.get(requestId)
      if (request) {
        sendResponse({
          found: true,
          method: request.method,
          params: request.params,
          origin: request.origin,
        })
      } else {
        sendResponse({ found: false })
      }
      break
    }

    // 用户确认连接
    case 'APPROVE_CONNECTION': {
      const { requestId, origin, name, icon } = payload
      
      // 保存连接
      connectedSites.set(origin, {
        origin,
        name: name || origin,
        icon: icon || '',
        connectedAt: Date.now(),
      })
      saveConnectedSites()

      // 返回账户
      const address = keyring.getCurrentAddress()
      handleUserResponse(requestId, true, address ? [address] : [])
      
      sendResponse({ success: true })
      break
    }

    // 用户拒绝连接
    case 'REJECT_CONNECTION': {
      const { requestId } = payload
      handleUserResponse(requestId, false)
      sendResponse({ success: true })
      break
    }

    // 用户确认签名
    case 'APPROVE_SIGN': {
      const { requestId, signature } = payload
      handleUserResponse(requestId, true, signature)
      sendResponse({ success: true })
      break
    }

    // 用户拒绝签名
    case 'REJECT_SIGN': {
      const { requestId } = payload
      handleUserResponse(requestId, false)
      sendResponse({ success: true })
      break
    }

    // 获取已连接站点
    case 'GET_CONNECTED_SITES': {
      sendResponse(Array.from(connectedSites.values()))
      break
    }

    // 断开站点连接
    case 'DISCONNECT_SITE': {
      const { origin } = payload
      connectedSites.delete(origin)
      saveConnectedSites()
      sendResponse({ success: true })
      break
    }

    // 获取当前链 ID
    case 'GET_CHAIN_ID': {
      sendResponse({ chainId: currentChainId })
      break
    }

    // 设置链 ID
    case 'SET_CHAIN_ID': {
      const { chainId } = payload
      currentChainId = chainId
      sendResponse({ success: true })
      break
    }
  }
})

// 初始化
loadConnectedSites()

console.log('[ElonWallet] 🛡️ Background Service Worker 已启动')

export {}
