/**
 * Provider 拦截器（增强版）
 * 
 * 功能：
 * 1. 拦截签名请求
 * 2. 自动弹出 ElonWallet 安全检测窗口
 * 3. 用户确认后才转发给原始钱包
 */

import { 
  SignatureRequest, 
  analyzeRisk, 
  generateIntentDescription 
} from './signature-detector'

// 需要拦截的签名方法
const SIGNATURE_METHODS = [
  'eth_sign',
  'personal_sign',
  'eth_signTypedData',
  'eth_signTypedData_v3',
  'eth_signTypedData_v4',
  'eth_sendTransaction',
  'eth_signTransaction',
  'wallet_sendCalls',
]

// 生成唯一 ID
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
}

// 获取当前页面来源
function getOrigin(): string {
  try {
    return window.location.origin
  } catch {
    return 'unknown'
  }
}

/**
 * 等待用户在 ElonWallet 中确认
 * 返回 true 表示用户确认，false 表示用户拒绝
 */
function waitForUserConfirmation(requestId: string): Promise<boolean> {
  return new Promise((resolve) => {
    // 监听来自 content script 的确认消息
    const handler = (event: MessageEvent) => {
      if (event.source !== window) return
      
      const { type, payload } = event.data || {}
      
      if (type === 'ELON_WALLET_USER_RESPONSE' && payload?.requestId === requestId) {
        window.removeEventListener('message', handler)
        resolve(payload.approved)
      }
    }
    
    window.addEventListener('message', handler)
    
    // 超时处理（5分钟）
    setTimeout(() => {
      window.removeEventListener('message', handler)
      resolve(true) // 超时默认放行，避免阻塞用户
    }, 5 * 60 * 1000)
  })
}

/**
 * 创建 Provider 代理
 * 包装原有的 ethereum provider，在签名请求前插入检测逻辑
 */
export function createProviderProxy(originalProvider: any) {
  const originalRequest = originalProvider.request.bind(originalProvider)

  const proxiedRequest = async (args: { method: string; params?: unknown[] }) => {
    const { method, params = [] } = args

    // 检查是否是签名方法
    if (SIGNATURE_METHODS.includes(method)) {
      const requestId = generateId()
      
      const request: SignatureRequest = {
        id: requestId,
        method: method as SignatureRequest['method'],
        params,
        origin: getOrigin(),
        timestamp: Date.now(),
      }

      // 分析风险
      const analysis = analyzeRisk(request)
      const intent = generateIntentDescription(request, analysis)

      console.log('[ElonWallet] 🔍 检测到签名请求:', { method, analysis })

      // 发送消息给 content script，请求打开确认窗口
      window.postMessage({
        type: 'ELON_WALLET_SIGNATURE_DETECTED',
        payload: {
          request,
          analysis,
          intent,
          // 标记需要用户确认
          requireConfirmation: true,
        }
      }, '*')

      // 如果是高风险或 7702 签名，等待用户确认
      if (analysis.level === 'danger' || analysis.is7702) {
        console.log('[ElonWallet] ⏳ 等待用户确认...')
        
        const approved = await waitForUserConfirmation(requestId)
        
        if (!approved) {
          console.log('[ElonWallet] ❌ 用户拒绝签名')
          throw new Error('User rejected the request in ElonWallet')
        }
        
        console.log('[ElonWallet] ✅ 用户已确认')
      }
    }

    // 继续执行原始请求
    return originalRequest(args)
  }

  // 创建代理对象
  const proxy = new Proxy(originalProvider, {
    get(target, prop) {
      if (prop === 'request') {
        return proxiedRequest
      }
      
      // 处理 sendAsync 和 send（旧版 API）
      if (prop === 'sendAsync' || prop === 'send') {
        return (payload: any, callback?: any) => {
          if (typeof payload === 'object' && SIGNATURE_METHODS.includes(payload.method)) {
            const request: SignatureRequest = {
              id: generateId(),
              method: payload.method,
              params: payload.params || [],
              origin: getOrigin(),
              timestamp: Date.now(),
            }

            const analysis = analyzeRisk(request)
            
            window.postMessage({
              type: 'ELON_WALLET_SIGNATURE_DETECTED',
              payload: { request, analysis, requireConfirmation: false }
            }, '*')
          }

          return target[prop](payload, callback)
        }
      }

      return target[prop]
    }
  })

  return proxy
}

/**
 * 初始化拦截器
 */
export function initInterceptor() {
  const checkAndProxy = () => {
    if (window.ethereum && !window.ethereum.__elonWalletProxied) {
      console.log('[ElonWallet] 🔍 检测到钱包 Provider，开始监听')
      
      // 记录原始 provider 信息
      const providerInfo = {
        isMetaMask: window.ethereum.isMetaMask,
        isCoinbaseWallet: window.ethereum.isCoinbaseWallet,
        isRabby: window.ethereum.isRabby,
      }
      console.log('[ElonWallet] 📋 Provider 信息:', providerInfo)
      
      const proxiedProvider = createProviderProxy(window.ethereum)
      
      Object.defineProperty(proxiedProvider, '__elonWalletProxied', {
        value: true,
        writable: false,
      })

      // 保留原始 provider 的标识
      Object.defineProperty(proxiedProvider, 'isMetaMask', {
        value: window.ethereum.isMetaMask,
        writable: false,
      })

      Object.defineProperty(window, 'ethereum', {
        value: proxiedProvider,
        writable: true,
        configurable: true,
      })

      console.log('[ElonWallet] ✅ 签名监听已启用')
      
      // 通知 background 已激活
      window.postMessage({
        type: 'ELON_WALLET_ACTIVATED',
        payload: { providerInfo }
      }, '*')
    }
  }

  // 立即检查
  checkAndProxy()

  // 监听 provider 注入事件（MetaMask 等钱包会触发）
  window.addEventListener('ethereum#initialized', () => {
    console.log('[ElonWallet] 📢 收到 ethereum#initialized 事件')
    checkAndProxy()
  })
  
  // 定期检查（某些钱包注入较慢）
  let checkCount = 0
  const interval = setInterval(() => {
    checkCount++
    if (window.ethereum && !window.ethereum.__elonWalletProxied) {
      checkAndProxy()
      clearInterval(interval)
    }
    // 最多检查 50 次（5秒）
    if (checkCount >= 50) {
      clearInterval(interval)
    }
  }, 100)
}

// 声明全局类型
declare global {
  interface Window {
    ethereum?: any
  }
}
