import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Shield, Key, FileText, ArrowRight, Eye, EyeOff, AlertCircle, Loader2, ArrowLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useWalletStore } from '@/lib/store'
import { keyring } from '@/lib/keyring'
import type { Hex } from 'viem'

type Step = 'choose' | 'create' | 'import' | 'backup' | 'password' | 'add-account'

export default function Welcome() {
  const navigate = useNavigate()
  const { createWallet, importWallet, importPrivateKey, isLoading, error, clearError, isUnlocked } = useWalletStore()
  
  const [step, setStep] = useState<Step>('choose')
  const [importType, setImportType] = useState<'mnemonic' | 'privateKey'>('mnemonic')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [mnemonic, setMnemonic] = useState('')
  const [privateKey, setPrivateKey] = useState('')
  const [generatedMnemonic, setGeneratedMnemonic] = useState('')
  const [localError, setLocalError] = useState('')
  const [hasExistingWallet, setHasExistingWallet] = useState(false)

  // 检查是否已有钱包
  useEffect(() => {
    const checkWallet = async () => {
      const exists = await keyring.hasWallet()
      setHasExistingWallet(exists)
      // 如果已解锁且有钱包，显示添加账户界面
      if (exists && isUnlocked) {
        setStep('add-account')
      }
    }
    checkWallet()
  }, [isUnlocked])

  const handleCreate = async () => {
    if (password.length < 8) {
      setLocalError('密码至少需要 8 个字符')
      return
    }
    if (password !== confirmPassword) {
      setLocalError('两次输入的密码不一致')
      return
    }

    try {
      clearError()
      setLocalError('')
      const result = await createWallet(password)
      setGeneratedMnemonic(result.mnemonic)
      setStep('backup')
    } catch (e) {
      setLocalError((e as Error).message)
    }
  }

  const handleImport = async () => {
    if (password.length < 8) {
      setLocalError('密码至少需要 8 个字符')
      return
    }
    if (password !== confirmPassword) {
      setLocalError('两次输入的密码不一致')
      return
    }

    try {
      clearError()
      setLocalError('')
      
      if (importType === 'mnemonic') {
        await importWallet(mnemonic.trim(), password)
      } else {
        let pk = privateKey.trim()
        if (!pk.startsWith('0x')) {
          pk = `0x${pk}`
        }
        await importPrivateKey(pk as Hex, password)
      }
      
      navigate('/')
    } catch (e) {
      setLocalError((e as Error).message)
    }
  }

  const handleBackupComplete = () => {
    navigate('/')
  }

  const handleAddAccount = async () => {
    if (!privateKey.trim()) {
      setLocalError('请输入私钥')
      return
    }
    if (!password) {
      setLocalError('请输入钱包密码')
      return
    }

    try {
      clearError()
      setLocalError('')
      
      let pk = privateKey.trim()
      if (!pk.startsWith('0x')) {
        pk = `0x${pk}`
      }
      await importPrivateKey(pk as Hex, password)
      navigate('/')
    } catch (e) {
      setLocalError((e as Error).message)
    }
  }

  const displayError = localError || error

  return (
    <div className="min-h-[500px] flex flex-col p-4 animate-slide-up">
      {/* 选择创建或导入 */}
      {step === 'choose' && (
        <>
          <div className="flex-1 flex flex-col items-center justify-center">
            <div className="w-20 h-20 rounded-full bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center mb-6 security-pulse">
              <Shield size={40} className="text-white" />
            </div>
            <h1 className="text-2xl font-bold text-white mb-2">ElonWallet</h1>
            <p className="text-dark-400 text-center mb-8">
              安全至上的 Web3 钱包
            </p>
          </div>

          <div className="space-y-3">
            <button
              onClick={() => setStep('password')}
              className="w-full bg-gradient-to-r from-primary-500 to-primary-600 text-white rounded-xl p-4 flex items-center justify-between hover:from-primary-600 hover:to-primary-700 transition-all"
            >
              <div className="flex items-center gap-3">
                <Key size={20} />
                <span className="font-medium">创建新钱包</span>
              </div>
              <ArrowRight size={20} />
            </button>

            <button
              onClick={() => setStep('import')}
              className="w-full bg-dark-800 text-dark-200 rounded-xl p-4 flex items-center justify-between hover:bg-dark-700 transition-all border border-dark-700"
            >
              <div className="flex items-center gap-3">
                <FileText size={20} />
                <span className="font-medium">导入已有钱包</span>
              </div>
              <ArrowRight size={20} />
            </button>
          </div>
        </>
      )}

      {/* 设置密码（创建钱包） */}
      {step === 'password' && (
        <>
          <h2 className="text-xl font-bold text-white mb-2">设置密码</h2>
          <p className="text-dark-400 text-sm mb-6">
            此密码用于加密您的钱包，请妥善保管
          </p>

          <div className="space-y-4 flex-1">
            <div>
              <label className="block text-sm text-dark-400 mb-2">密码</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500 pr-10"
                  placeholder="至少 8 个字符"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-400 hover:text-dark-200"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm text-dark-400 mb-2">确认密码</label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500"
                placeholder="再次输入密码"
              />
            </div>

            {displayError && (
              <div className="flex items-center gap-2 text-danger-400 text-sm">
                <AlertCircle size={16} />
                <span>{displayError}</span>
              </div>
            )}
          </div>

          <div className="space-y-3 mt-4">
            <button
              onClick={handleCreate}
              disabled={isLoading}
              className="w-full bg-gradient-to-r from-primary-500 to-primary-600 text-white rounded-xl p-4 font-medium hover:from-primary-600 hover:to-primary-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  创建中...
                </>
              ) : (
                '创建钱包'
              )}
            </button>
            <button
              onClick={() => setStep('choose')}
              className="w-full text-dark-400 hover:text-dark-200 py-2"
            >
              返回
            </button>
          </div>
        </>
      )}

      {/* 备份助记词 */}
      {step === 'backup' && (
        <>
          <h2 className="text-xl font-bold text-white mb-2">备份助记词</h2>
          <p className="text-dark-400 text-sm mb-6">
            请将以下 12 个单词按顺序抄写并安全保存，这是恢复钱包的唯一方式
          </p>

          <div className="bg-dark-800 border border-dark-700 rounded-xl p-4 mb-4">
            <div className="grid grid-cols-3 gap-2">
              {generatedMnemonic.split(' ').map((word, index) => (
                <div
                  key={index}
                  className="bg-dark-900 rounded-lg px-3 py-2 text-center"
                >
                  <span className="text-dark-500 text-xs mr-1">{index + 1}.</span>
                  <span className="text-white text-sm">{word}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-warning-500/10 border border-warning-500/30 rounded-xl p-3 mb-4">
            <div className="flex items-start gap-2">
              <AlertCircle size={18} className="text-warning-400 flex-shrink-0 mt-0.5" />
              <div className="text-sm text-warning-300">
                <p className="font-medium mb-1">安全提示</p>
                <ul className="text-xs text-dark-400 space-y-1">
                  <li>• 永远不要将助记词分享给任何人</li>
                  <li>• 不要截图或在线存储助记词</li>
                  <li>• 建议手写并存放在安全的地方</li>
                </ul>
              </div>
            </div>
          </div>

          <div className="mt-auto">
            <button
              onClick={handleBackupComplete}
              className="w-full bg-gradient-to-r from-primary-500 to-primary-600 text-white rounded-xl p-4 font-medium hover:from-primary-600 hover:to-primary-700 transition-all"
            >
              我已安全保存
            </button>
          </div>
        </>
      )}

      {/* 导入钱包 */}
      {step === 'import' && (
        <>
          <h2 className="text-xl font-bold text-white mb-2">导入钱包</h2>
          <p className="text-dark-400 text-sm mb-6">
            使用助记词或私钥导入已有钱包
          </p>

          {/* 导入方式选择 */}
          <div className="flex gap-2 mb-4">
            <button
              onClick={() => setImportType('mnemonic')}
              className={cn(
                'flex-1 py-2 rounded-lg text-sm font-medium transition-all',
                importType === 'mnemonic'
                  ? 'bg-primary-500/20 text-primary-400 border border-primary-500/30'
                  : 'bg-dark-800 text-dark-400 border border-dark-700'
              )}
            >
              助记词
            </button>
            <button
              onClick={() => setImportType('privateKey')}
              className={cn(
                'flex-1 py-2 rounded-lg text-sm font-medium transition-all',
                importType === 'privateKey'
                  ? 'bg-primary-500/20 text-primary-400 border border-primary-500/30'
                  : 'bg-dark-800 text-dark-400 border border-dark-700'
              )}
            >
              私钥
            </button>
          </div>

          <div className="space-y-4 flex-1">
            {importType === 'mnemonic' ? (
              <div>
                <label className="block text-sm text-dark-400 mb-2">助记词</label>
                <textarea
                  value={mnemonic}
                  onChange={(e) => setMnemonic(e.target.value)}
                  className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500 h-24 resize-none"
                  placeholder="输入 12 个单词，用空格分隔"
                />
              </div>
            ) : (
              <div>
                <label className="block text-sm text-dark-400 mb-2">私钥</label>
                <input
                  type="password"
                  value={privateKey}
                  onChange={(e) => setPrivateKey(e.target.value)}
                  className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500"
                  placeholder="0x..."
                />
              </div>
            )}

            <div>
              <label className="block text-sm text-dark-400 mb-2">设置密码</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500 pr-10"
                  placeholder="至少 8 个字符"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-400 hover:text-dark-200"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-sm text-dark-400 mb-2">确认密码</label>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500"
                placeholder="再次输入密码"
              />
            </div>

            {displayError && (
              <div className="flex items-center gap-2 text-danger-400 text-sm">
                <AlertCircle size={16} />
                <span>{displayError}</span>
              </div>
            )}
          </div>

          <div className="space-y-3 mt-4">
            <button
              onClick={handleImport}
              disabled={isLoading}
              className="w-full bg-gradient-to-r from-primary-500 to-primary-600 text-white rounded-xl p-4 font-medium hover:from-primary-600 hover:to-primary-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  导入中...
                </>
              ) : (
                '导入钱包'
              )}
            </button>
            <button
              onClick={() => setStep('choose')}
              className="w-full text-dark-400 hover:text-dark-200 py-2"
            >
              返回
            </button>
          </div>
        </>
      )}

      {/* 添加账户（已有钱包时） */}
      {step === 'add-account' && (
        <>
          <div className="flex items-center gap-3 mb-6">
            <button
              onClick={() => navigate('/settings')}
              className="text-dark-400 hover:text-dark-200"
            >
              <ArrowLeft size={20} />
            </button>
            <h2 className="text-xl font-bold text-white">添加账户</h2>
          </div>

          <p className="text-dark-400 text-sm mb-6">
            通过私钥导入新账户到当前钱包
          </p>

          <div className="space-y-4 flex-1">
            <div>
              <label className="block text-sm text-dark-400 mb-2">私钥</label>
              <input
                type="password"
                value={privateKey}
                onChange={(e) => setPrivateKey(e.target.value)}
                className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500"
                placeholder="0x..."
              />
            </div>

            <div>
              <label className="block text-sm text-dark-400 mb-2">输入钱包密码确认</label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-dark-800 border border-dark-700 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary-500 pr-10"
                  placeholder="当前钱包密码"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-dark-400 hover:text-dark-200"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {displayError && (
              <div className="flex items-center gap-2 text-danger-400 text-sm">
                <AlertCircle size={16} />
                <span>{displayError}</span>
              </div>
            )}
          </div>

          <div className="space-y-3 mt-4">
            <button
              onClick={handleAddAccount}
              disabled={isLoading}
              className="w-full bg-gradient-to-r from-primary-500 to-primary-600 text-white rounded-xl p-4 font-medium hover:from-primary-600 hover:to-primary-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  添加中...
                </>
              ) : (
                '添加账户'
              )}
            </button>
          </div>
        </>
      )}
    </div>
  )
}
