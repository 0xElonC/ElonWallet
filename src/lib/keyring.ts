/**
 * 密钥管理模块 - Keyring
 * 
 * 功能：
 * 1. 生成助记词和私钥
 * 2. 从助记词/私钥导入账户
 * 3. 加密存储（AES-GCM + PBKDF2）
 * 4. 签名交易和消息
 */

import {
  generateMnemonic,
  mnemonicToAccount,
  privateKeyToAccount,
  english,
} from 'viem/accounts'
import {
  type Hex,
  type TransactionSerializable,
  type SignableMessage,
  type TypedData,
  type TypedDataDefinition,
  toHex,
} from 'viem'

// 加密后的 Vault 结构
export interface EncryptedVault {
  version: number
  salt: string // Base64
  iv: string // Base64
  data: string // Base64 加密后的数据
}

// 解密后的 Vault 数据
interface VaultData {
  mnemonic?: string
  accounts: {
    address: Hex
    privateKey: Hex
    name: string
    index: number // HD 派生索引
  }[]
}

// 账户信息（不含私钥）
export interface AccountInfo {
  address: Hex
  name: string
  index: number
}

// 密钥派生参数
const PBKDF2_ITERATIONS = 600000
const SALT_LENGTH = 32
const IV_LENGTH = 12

/**
 * 将 Uint8Array 转换为 hex 字符串
 */
function uint8ArrayToHex(arr: Uint8Array): Hex {
  return `0x${Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('')}` as Hex
}

/**
 * 从密码派生加密密钥
 */
async function deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const encoder = new TextEncoder()
  const passwordKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  )

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt.buffer as ArrayBuffer,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    passwordKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

/**
 * 加密数据
 */
async function encrypt(data: string, password: string): Promise<EncryptedVault> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_LENGTH))
  const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH))
  const key = await deriveKey(password, salt)

  const encoder = new TextEncoder()
  const encrypted = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(data)
  )

  return {
    version: 1,
    salt: btoa(String.fromCharCode(...salt)),
    iv: btoa(String.fromCharCode(...iv)),
    data: btoa(String.fromCharCode(...new Uint8Array(encrypted))),
  }
}

/**
 * 解密数据
 */
async function decrypt(vault: EncryptedVault, password: string): Promise<string> {
  const salt = Uint8Array.from(atob(vault.salt), c => c.charCodeAt(0))
  const iv = Uint8Array.from(atob(vault.iv), c => c.charCodeAt(0))
  const data = Uint8Array.from(atob(vault.data), c => c.charCodeAt(0))

  const key = await deriveKey(password, salt)

  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv },
    key,
    data
  )

  return new TextDecoder().decode(decrypted)
}

/**
 * Keyring 类 - 管理钱包密钥
 */
export class Keyring {
  private vaultData: VaultData | null = null
  private isUnlocked = false

  /**
   * 创建新钱包（生成助记词）
   */
  async createNewWallet(password: string): Promise<{ mnemonic: string; address: Hex }> {
    const mnemonic = generateMnemonic(english)
    const account = mnemonicToAccount(mnemonic)

    const hdKey = account.getHdKey()
    const privateKey = hdKey.privateKey 
      ? uint8ArrayToHex(hdKey.privateKey)
      : '0x' as Hex

    this.vaultData = {
      mnemonic,
      accounts: [{
        address: account.address,
        privateKey,
        name: 'Account 1',
        index: 0,
      }],
    }

    this.isUnlocked = true
    await this.saveVault(password)

    return { mnemonic, address: account.address }
  }

  /**
   * 从助记词导入钱包
   */
  async importFromMnemonic(mnemonic: string, password: string): Promise<Hex> {
    // 验证助记词
    const account = mnemonicToAccount(mnemonic)

    const hdKey = account.getHdKey()
    const privateKey = hdKey.privateKey
      ? uint8ArrayToHex(hdKey.privateKey)
      : '0x' as Hex

    this.vaultData = {
      mnemonic,
      accounts: [{
        address: account.address,
        privateKey,
        name: 'Account 1',
        index: 0,
      }],
    }

    this.isUnlocked = true
    await this.saveVault(password)

    return account.address
  }

  /**
   * 从私钥导入账户
   */
  async importFromPrivateKey(privateKey: Hex, password: string, name?: string): Promise<Hex> {
    const account = privateKeyToAccount(privateKey)

    // 如果已有钱包但未解锁，先尝试解锁验证密码
    if (!this.vaultData) {
      const vault = await this.loadVault()
      if (vault) {
        // 已有钱包，需要验证密码
        try {
          const data = await decrypt(vault, password)
          this.vaultData = JSON.parse(data)
          this.isUnlocked = true
        } catch {
          throw new Error('密码错误')
        }
      } else {
        // 没有钱包，创建新的
        this.vaultData = { accounts: [] }
      }
    }

    // 检查是否已存在
    if (this.vaultData!.accounts.some(a => a.address.toLowerCase() === account.address.toLowerCase())) {
      throw new Error('该账户已存在')
    }

    this.vaultData!.accounts.push({
      address: account.address,
      privateKey,
      name: name || `Account ${this.vaultData!.accounts.length + 1}`,
      index: -1, // 非 HD 派生
    })

    this.isUnlocked = true
    await this.saveVault(password)

    return account.address
  }

  /**
   * 解锁钱包
   */
  async unlock(password: string): Promise<boolean> {
    const vault = await this.loadVault()
    if (!vault) {
      throw new Error('No wallet found')
    }

    try {
      const data = await decrypt(vault, password)
      this.vaultData = JSON.parse(data)
      this.isUnlocked = true
      return true
    } catch {
      throw new Error('Invalid password')
    }
  }

  /**
   * 锁定钱包
   */
  lock(): void {
    this.vaultData = null
    this.isUnlocked = false
  }

  /**
   * 检查是否已解锁
   */
  getIsUnlocked(): boolean {
    return this.isUnlocked
  }

  /**
   * 检查是否已创建钱包
   */
  async hasWallet(): Promise<boolean> {
    const vault = await this.loadVault()
    return vault !== null
  }

  /**
   * 获取所有账户（不含私钥）
   */
  getAccounts(): AccountInfo[] {
    if (!this.vaultData) return []
    return this.vaultData.accounts.map(({ address, name, index }) => ({
      address,
      name,
      index,
    }))
  }

  /**
   * 获取当前账户地址
   */
  getCurrentAddress(): Hex | null {
    if (!this.vaultData || this.vaultData.accounts.length === 0) return null
    return this.currentAddress || this.vaultData.accounts[0].address
  }

  /**
   * 设置当前账户地址
   */
  setCurrentAddress(address: Hex): void {
    if (!this.vaultData) return
    const account = this.vaultData.accounts.find(
      a => a.address.toLowerCase() === address.toLowerCase()
    )
    if (account) {
      this.currentAddress = account.address
    }
  }

  // 当前选中的账户地址
  private currentAddress: Hex | null = null

  /**
   * 签名交易
   */
  async signTransaction(tx: TransactionSerializable, address: Hex): Promise<Hex> {
    const account = this.getAccountByAddress(address)
    if (!account) throw new Error('Account not found')

    const viemAccount = privateKeyToAccount(account.privateKey)
    return viemAccount.signTransaction(tx)
  }

  /**
   * 签名消息
   */
  async signMessage(message: SignableMessage, address: Hex): Promise<Hex> {
    const account = this.getAccountByAddress(address)
    if (!account) throw new Error('Account not found')

    const viemAccount = privateKeyToAccount(account.privateKey)
    return viemAccount.signMessage({ message })
  }

  /**
   * 签名 TypedData (EIP-712)
   */
  async signTypedData<T extends TypedData>(
    typedData: TypedDataDefinition<T>,
    address: Hex
  ): Promise<Hex> {
    const account = this.getAccountByAddress(address)
    if (!account) throw new Error('Account not found')

    const viemAccount = privateKeyToAccount(account.privateKey)
    return viemAccount.signTypedData(typedData as any)
  }

  /**
   * 导出助记词（需要密码验证）
   */
  async exportMnemonic(password: string): Promise<string | null> {
    // 重新验证密码
    await this.unlock(password)
    return this.vaultData?.mnemonic || null
  }

  /**
   * 导出私钥（需要密码验证）
   */
  async exportPrivateKey(address: Hex, password: string): Promise<Hex> {
    await this.unlock(password)
    const account = this.getAccountByAddress(address)
    if (!account) throw new Error('Account not found')
    return account.privateKey
  }

  // ============ 私有方法 ============

  private getAccountByAddress(address: Hex) {
    if (!this.vaultData) return null
    return this.vaultData.accounts.find(
      a => a.address.toLowerCase() === address.toLowerCase()
    )
  }

  private async saveVault(password: string): Promise<void> {
    if (!this.vaultData) return

    const encrypted = await encrypt(JSON.stringify(this.vaultData), password)
    await chrome.storage.local.set({ vault: encrypted })
  }

  private async loadVault(): Promise<EncryptedVault | null> {
    const { vault } = await chrome.storage.local.get('vault')
    return vault || null
  }
}

// 单例
export const keyring = new Keyring()
