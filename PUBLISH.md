# ElonWallet 发布指南

## 发布到 Chrome Web Store

### 第一步：注册开发者账号

1. 访问 [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole)
2. 使用 Google 账号登录
3. 支付一次性注册费 **$5 USD**
4. 完成开发者验证

### 第二步：准备发布资源

#### 必需资源

| 资源 | 规格 | 状态 |
|------|------|------|
| 扩展图标 128x128 | PNG, 透明背景 | ⚠️ 需要创建 |
| 扩展图标 48x48 | PNG, 透明背景 | ⚠️ 需要创建 |
| 扩展图标 16x16 | PNG, 透明背景 | ⚠️ 需要创建 |
| 商店截图 | 1280x800 或 640x400, 至少1张 | ⚠️ 需要创建 |
| 详细描述 | 文字说明 | ✅ 见下方 |

#### 可选资源

| 资源 | 规格 | 说明 |
|------|------|------|
| 小型宣传图 | 440x280 PNG | 商店展示 |
| 大型宣传图 | 1400x560 PNG | 精选展示 |
| Marquee 宣传图 | 1400x560 PNG | 首页展示 |
| YouTube 视频 | URL | 演示视频 |

### 第三步：创建图标

可以使用以下工具从 SVG 生成 PNG 图标：

```bash
# 使用 ImageMagick (需要先安装: brew install imagemagick)
convert -background none public/icons/icon.svg -resize 16x16 public/icons/icon16.png
convert -background none public/icons/icon.svg -resize 32x32 public/icons/icon32.png
convert -background none public/icons/icon.svg -resize 48x48 public/icons/icon48.png
convert -background none public/icons/icon.svg -resize 128x128 public/icons/icon128.png
```

或者使用在线工具：
- [Favicon.io](https://favicon.io/)
- [RealFaviconGenerator](https://realfavicongenerator.net/)

### 第四步：构建生产版本

```bash
# 确保代码是最新的
npm run build

# 打包成 zip 文件
cd dist
zip -r ../elonwallet-v0.1.0.zip .
cd ..
```

### 第五步：商店描述

#### 简短描述（132字符以内）
```
ElonWallet - EIP-7702 安全检测钱包，实时监控签名风险，一键撤销授权，保护你的加密资产安全。
```

#### 详细描述
```
ElonWallet 是一款专注于安全的 Web3 钱包扩展，帮助你识别和防范链上风险。

🛡️ 核心功能：

• EIP-7702 检测 - 自动检测账户是否被委托给智能合约，及时发现潜在风险
• 授权管理 - 扫描并展示所有代币授权，支持一键撤销危险授权
• 签名分析 - 识别签名类型和意图，在签名前提醒潜在风险
• 本地存储 - 私钥使用 AES-256-GCM 加密存储在本地，永不上传

🔐 安全特性：

• 无限额度授权警告
• 7702 委托状态实时监控
• 支持多链（Ethereum、Polygon、Arbitrum、Optimism、Base）
• 支持自定义 RPC 节点
• 5分钟免密登录

💡 使用场景：

• 定期检查账户授权状态
• 撤销不再使用的 DApp 授权
• 检测账户是否被恶意委托
• 安全管理多个钱包账户

🌐 支持网络：
Ethereum、Sepolia、Polygon、Arbitrum、Optimism、Base

开源项目，代码透明可审计。
```

### 第六步：提交审核

1. 登录 [Developer Dashboard](https://chrome.google.com/webstore/devconsole)
2. 点击 "New Item"
3. 上传 zip 文件
4. 填写商店信息：
   - 语言：中文（简体）/ English
   - 类别：生产力工具 或 开发者工具
   - 隐私政策 URL（如有）
5. 上传截图和图标
6. 提交审核

### 审核时间

- 首次提交：通常 1-3 个工作日
- 更新版本：通常 1-2 个工作日
- 如果涉及敏感权限，可能需要更长时间

### 注意事项

1. **权限说明** - 需要解释为什么需要 `host_permissions` 和 `storage` 权限
2. **隐私政策** - 建议准备隐私政策页面
3. **版本号** - 每次更新需要递增版本号
4. **测试** - 提交前在多个网站测试功能

---

## 发布到 Firefox Add-ons

如果也想发布到 Firefox：

1. 访问 [Firefox Add-on Developer Hub](https://addons.mozilla.org/developers/)
2. 需要将 Manifest V3 适配为 Firefox 兼容格式
3. Firefox 审核通常更快（几小时到1天）

---

## 版本更新清单

发布新版本时：

- [ ] 更新 `manifest.json` 中的版本号
- [ ] 更新 `package.json` 中的版本号
- [ ] 运行 `npm run build`
- [ ] 测试所有核心功能
- [ ] 打包 zip 文件
- [ ] 在 Developer Dashboard 上传新版本
- [ ] 填写更新说明
