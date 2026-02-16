/**
 * ElonWallet 签名检测 Agent
 * 
 * 功能：
 * 1. 拦截其他钱包（如 MetaMask）的签名请求
 * 2. 分析签名类型（普通交易、EIP-7702 等）
 * 3. 提供风险评估和意图解读
 */

// 签名类型定义
export type SignatureMethod = 
  | 'eth_sign'
  | 'personal_sign'
  | 'eth_signTypedData'
  | 'eth_signTypedData_v3'
  | 'eth_signTypedData_v4'
  | 'eth_sendTransaction'
  | 'eth_signTransaction'
  | 'wallet_sendCalls'  // EIP-5792 批量调用
  | 'wallet_getCapabilities' // EIP-5792

// EIP-7702 授权结构
export interface EIP7702Authorization {
  chainId: number
  address: string  // 委托的合约地址
  nonce: number
}

// 签名请求结构
export interface SignatureRequest {
  id: string
  method: SignatureMethod
  params: unknown[]
  origin: string
  timestamp: number
  // 解析后的数据
  parsed?: {
    type: 'transaction' | 'message' | 'typed_data' | 'eip7702' | 'batch_call'
    to?: string
    value?: string
    data?: string
    authorization?: EIP7702Authorization
    message?: string
    typedData?: Record<string, unknown>
  }
}

// 风险分析结果
export interface RiskAnalysis {
  score: number  // 0-100
  level: 'safe' | 'warning' | 'danger'
  is7702: boolean
  warnings: string[]
  details: string[]
}

/**
 * 检测是否为 EIP-7702 相关签名
 */
export function detectEIP7702(request: SignatureRequest): boolean {
  const { method, params } = request

  // 1. 检查 eth_signTypedData_v4 中的 7702 授权
  if (method === 'eth_signTypedData_v4' && params[1]) {
    try {
      const typedData = typeof params[1] === 'string' ? JSON.parse(params[1]) : params[1]
      
      // 检查是否包含 7702 授权结构
      if (typedData.primaryType === 'Authorization' || 
          typedData.types?.Authorization ||
          typedData.message?.authorization) {
        return true
      }
    } catch {
      // 解析失败
    }
  }

  // 2. 检查交易中的 authorizationList (EIP-7702)
  if (method === 'eth_sendTransaction' && params[0]) {
    const tx = params[0] as Record<string, unknown>
    if (tx.authorizationList && Array.isArray(tx.authorizationList)) {
      return true
    }
    // 检查交易类型 0x04 (EIP-7702)
    if (tx.type === '0x04' || tx.type === 4) {
      return true
    }
  }

  return false
}

/**
 * 解析 EIP-7702 授权数据
 */
export function parseEIP7702Authorization(request: SignatureRequest): EIP7702Authorization | null {
  const { method, params } = request

  if (method === 'eth_sendTransaction' && params[0]) {
    const tx = params[0] as Record<string, unknown>
    if (tx.authorizationList && Array.isArray(tx.authorizationList)) {
      const auth = tx.authorizationList[0] as EIP7702Authorization
      return {
        chainId: Number(auth.chainId),
        address: auth.address,
        nonce: Number(auth.nonce),
      }
    }
  }

  if (method === 'eth_signTypedData_v4' && params[1]) {
    try {
      const typedData = typeof params[1] === 'string' ? JSON.parse(params[1]) : params[1]
      if (typedData.message?.authorization) {
        return typedData.message.authorization as EIP7702Authorization
      }
    } catch {
      // 解析失败
    }
  }

  return null
}

/**
 * 分析签名风险
 */
export function analyzeRisk(request: SignatureRequest): RiskAnalysis {
  const warnings: string[] = []
  const details: string[] = []
  let score = 100

  const is7702 = detectEIP7702(request)

  // 1. EIP-7702 检测
  if (is7702) {
    score -= 30
    warnings.push('⚠️ 这是 EIP-7702 委托签名')
    warnings.push('签名后，你的账户将委托给智能合约')
    
    const auth = parseEIP7702Authorization(request)
    if (auth) {
      details.push(`委托合约: ${auth.address}`)
      details.push(`目标链 ID: ${auth.chainId}`)
      details.push(`Nonce: ${auth.nonce}`)
    }
  }

  // 2. 无限授权检测
  if (request.method === 'eth_sendTransaction') {
    const tx = request.params[0] as Record<string, unknown>
    const data = tx.data as string
    
    // 检测 approve 调用
    if (data?.startsWith('0x095ea7b3')) {
      const amount = data.slice(74)
      if (amount === 'f'.repeat(64)) {
        score -= 20
        warnings.push('⚠️ 这是无限额度授权')
      }
      details.push('操作类型: ERC-20 Approve')
    }

    // 检测 setApprovalForAll
    if (data?.startsWith('0xa22cb465')) {
      score -= 15
      warnings.push('⚠️ 这是 NFT 全部授权')
      details.push('操作类型: setApprovalForAll')
    }
  }

  // 3. eth_sign 危险方法
  if (request.method === 'eth_sign') {
    score -= 40
    warnings.push('🚨 eth_sign 是危险方法，可能被用于钓鱼')
  }

  // 4. 未知来源
  if (!request.origin || request.origin === 'unknown') {
    score -= 10
    warnings.push('⚠️ 请求来源未知')
  }

  const level: RiskAnalysis['level'] = 
    score >= 80 ? 'safe' : 
    score >= 50 ? 'warning' : 'danger'

  return {
    score: Math.max(0, score),
    level,
    is7702,
    warnings,
    details,
  }
}

/**
 * 生成签名意图的自然语言描述
 * 这个函数可以调用 AI API 来生成更详细的描述
 */
export function generateIntentDescription(request: SignatureRequest, analysis: RiskAnalysis): string {
  const { method } = request

  if (analysis.is7702) {
    const auth = parseEIP7702Authorization(request)
    return `此签名将把你的 EOA 账户委托给智能合约 ${auth?.address || '(未知)'}。` +
           `委托后，该合约可以代表你执行交易。这是 EIP-7702 账户抽象功能。` +
           `请确认你信任该合约，因为它将获得你账户的部分控制权。`
  }

  switch (method) {
    case 'eth_sendTransaction':
      return '这是一笔链上交易，将消耗 Gas 费用并可能转移资产。'
    case 'personal_sign':
      return '这是一个消息签名请求，不会产生链上交易，但签名可能被用于验证身份或授权操作。'
    case 'eth_signTypedData_v4':
      return '这是一个结构化数据签名（EIP-712），常用于 NFT 市场挂单、Permit 授权等场景。'
    case 'eth_sign':
      return '⚠️ 这是一个危险的签名方法，可能被用于钓鱼攻击。除非你完全信任请求来源，否则请拒绝。'
    default:
      return '这是一个签名请求，请仔细检查内容后再确认。'
  }
}
