# ElonWallet - 安全至上的 Web3 钱包

一个专注于安全的 Chrome 扩展钱包，支持 EIP-7702 检测和授权管理。

## 功能特性

### 🛡️ 安全功能
- **EIP-7702 检测**: 自动检测账户是否绑定了 7702 委托合约
- **授权扫描**: 类似 Revoke.cash，扫描并显示所有 ERC20/ERC721 授权
- **签名风险分析**: 识别高风险签名（无限授权、Permit、7702 委托等）
- **安全评分**: 基于授权状态计算账户安全评分

### 💼 钱包功能
- **创建/导入钱包**: 支持助记词和私钥导入
- **加密存储**: 使用 AES-GCM + PBKDF2 加密私钥
- **多链支持**: Ethereum、Polygon、Arbitrum、Optimism、Base
- **DApp 连接**: 作为 Web3 Provider 供 DApp 使用

### 🔐 签名识别
- 交易签名风险分析
- EIP-712 TypedData 签名解析
- Permit 授权签名警告
- EIP-7702 委托签名识别

## 安装使用

### 开发环境

```bash
# 安装依赖
npm install

# 开发模式
npm run dev

# 构建生产版本
npm run build
```

### 加载扩展

1. 打开 Chrome，访问 `chrome://extensions/`
2. 开启右上角的「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择项目的 `dist` 目录

### 使用流程

1. **创建钱包**: 首次使用时创建新钱包或导入已有钱包
2. **设置密码**: 设置用于加密钱包的密码
3. **备份助记词**: 安全保存 12 个助记词
4. **连接 DApp**: 访问 DApp 时会请求连接
5. **签名确认**: 每次签名都会显示风险分析

## 技术架构

```
src/
├── background/          # Service Worker
│   └── index.ts        # 处理 RPC 请求、签名、连接管理
├── content/            # Content Script
│   └── content.ts      # 注入 Provider、消息转发
├── lib/                # 核心库
│   ├── keyring.ts      # 密钥管理（加密存储、签名）
│   ├── chain-service.ts # 链上数据服务
│   ├── store.ts        # Zustand 状态管理
│   └── utils.ts        # 工具函数
└── popup/              # React UI
    ├── pages/          # 页面组件
    │   ├── Home.tsx    # 首页（余额、7702状态、安全评分）
    │   ├── Approvals.tsx # 授权管理
    │   ├── Sign.tsx    # 签名确认
    │   ├── Connect.tsx # 连接确认
    │   ├── Settings.tsx # 设置
    │   ├── Welcome.tsx # 创建/导入钱包
    │   └── Unlock.tsx  # 解锁钱包
    └── components/     # 通用组件
```

## 安全说明

### 私钥存储
- 私钥使用 AES-256-GCM 加密
- 密钥通过 PBKDF2 从密码派生（600,000 次迭代）
- 加密数据存储在 Chrome Storage

### 签名风险等级
- **安全**: 普通转账、已知合约交互
- **警告**: 大额转账、Permit 签名
- **危险**: 无限授权、eth_sign、7702 委托

### EIP-7702 检测
通过检查账户 code 是否以 `0xef0100` 开头来判断是否绑定了 7702 委托。

## 支持的网络

| 网络 | Chain ID | RPC |
|------|----------|-----|
| Ethereum | 1 | eth.llamarpc.com |
| Sepolia | 11155111 | rpc.sepolia.org |
| Polygon | 137 | polygon-rpc.com |
| Arbitrum | 42161 | arb1.arbitrum.io |
| Optimism | 10 | mainnet.optimism.io |
| Base | 8453 | mainnet.base.org |

## 待开发功能

- [ ] AI 签名意图分析
- [ ] 代币价格显示
- [ ] 交易历史记录
- [ ] 硬件钱包支持
- [ ] 更多链支持

## 技术栈

- **前端**: React 18 + TypeScript + Tailwind CSS
- **构建**: Vite
- **状态管理**: Zustand
- **以太坊**: Viem
- **扩展**: Chrome Extension Manifest V3

## License

MIT
