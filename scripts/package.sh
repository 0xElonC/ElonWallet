#!/bin/bash

# ElonWallet 打包脚本

set -e

VERSION=$(node -p "require('./package.json').version")
DIST_DIR="dist"
ZIP_NAME="elonwallet-v${VERSION}.zip"

echo "🔨 Building ElonWallet v${VERSION}..."

# 构建
npm run build

# 检查 dist 目录
if [ ! -d "$DIST_DIR" ]; then
  echo "❌ Build failed: dist directory not found"
  exit 1
fi

# 创建 zip
echo "📦 Creating ${ZIP_NAME}..."
cd "$DIST_DIR"
zip -r "../${ZIP_NAME}" . -x "*.map"
cd ..

# 显示结果
echo ""
echo "✅ Build complete!"
echo "📁 Output: ${ZIP_NAME}"
echo "📊 Size: $(du -h ${ZIP_NAME} | cut -f1)"
echo ""
echo "Next steps:"
echo "1. Upload ${ZIP_NAME} to Chrome Web Store Developer Dashboard"
echo "2. Fill in store listing information"
echo "3. Submit for review"
