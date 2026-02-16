/**
 * Content Script
 * 
 * 注入 Provider 到页面，转发 RPC 请求
 */

// 注入 Provider 脚本
function injectProvider() {
  const script = document.createElement('script')
  script.textContent = `
(function() {
  'use strict';
  
  // 如果已经有其他钱包，不覆盖
  if (window.ethereum && !window.ethereum.isElonWallet) {
    console.log('[ElonWallet] 检测到其他钱包，跳过注入');
    return;
  }
  
  console.log('[ElonWallet] 🚀 注入 Provider');
  
  // 请求 ID 计数器
  let requestId = 0;
  
  // 待处理的请求
  const pendingRequests = new Map();
  
  // 事件监听器
  const eventListeners = {
    accountsChanged: [],
    chainChanged: [],
    connect: [],
    disconnect: [],
    message: [],
  };
  
  // ElonWallet Provider
  const provider = {
    isElonWallet: true,
    isMetaMask: false, // 不伪装成 MetaMask
    
    // 当前状态
    chainId: '0x1',
    networkVersion: '1',
    selectedAddress: null,
    isConnected: () => true,
    
    // 发送请求
    request: async function({ method, params = [] }) {
      const id = ++requestId;
      
      return new Promise((resolve, reject) => {
        pendingRequests.set(id, { resolve, reject });
        
        // 发送给 content script
        window.postMessage({
          type: 'ELON_WALLET_REQUEST',
          payload: { id, method, params }
        }, '*');
        
        // 超时处理
        setTimeout(() => {
          if (pendingRequests.has(id)) {
            pendingRequests.delete(id);
            reject(new Error('Request timeout'));
          }
        }, 5 * 60 * 1000);
      });
    },
    
    // 旧版 API 兼容
    send: function(methodOrPayload, paramsOrCallback) {
      if (typeof methodOrPayload === 'string') {
        return this.request({ method: methodOrPayload, params: paramsOrCallback });
      }
      
      // 处理 { method, params } 格式
      if (typeof paramsOrCallback === 'function') {
        this.request(methodOrPayload)
          .then(result => paramsOrCallback(null, { result }))
          .catch(error => paramsOrCallback(error));
        return;
      }
      
      return this.request(methodOrPayload);
    },
    
    sendAsync: function(payload, callback) {
      this.request(payload)
        .then(result => callback(null, { id: payload.id, jsonrpc: '2.0', result }))
        .catch(error => callback(error));
    },
    
    // 事件监听
    on: function(event, handler) {
      if (eventListeners[event]) {
        eventListeners[event].push(handler);
      }
      return this;
    },
    
    removeListener: function(event, handler) {
      if (eventListeners[event]) {
        const index = eventListeners[event].indexOf(handler);
        if (index > -1) {
          eventListeners[event].splice(index, 1);
        }
      }
      return this;
    },
    
    removeAllListeners: function(event) {
      if (event && eventListeners[event]) {
        eventListeners[event] = [];
      }
      return this;
    },
    
    // 触发事件
    emit: function(event, ...args) {
      if (eventListeners[event]) {
        eventListeners[event].forEach(handler => {
          try {
            handler(...args);
          } catch (e) {
            console.error('[ElonWallet] Event handler error:', e);
          }
        });
      }
    },
    
    // EIP-1193 兼容
    enable: function() {
      return this.request({ method: 'eth_requestAccounts' });
    },
  };
  
  // 监听响应
  window.addEventListener('message', (event) => {
    if (event.source !== window) return;
    
    const { type, payload } = event.data || {};
    
    if (type === 'ELON_WALLET_RESPONSE') {
      const { id, result, error } = payload;
      const pending = pendingRequests.get(id);
      
      if (pending) {
        pendingRequests.delete(id);
        if (error) {
          pending.reject(new Error(error));
        } else {
          pending.resolve(result);
        }
      }
    }
    
    // 链变更事件
    if (type === 'ELON_WALLET_CHAIN_CHANGED') {
      provider.chainId = payload.chainId;
      provider.networkVersion = parseInt(payload.chainId, 16).toString();
      provider.emit('chainChanged', payload.chainId);
    }
    
    // 账户变更事件
    if (type === 'ELON_WALLET_ACCOUNTS_CHANGED') {
      provider.selectedAddress = payload.accounts[0] || null;
      provider.emit('accountsChanged', payload.accounts);
    }
  });
  
  // 注入到 window
  Object.defineProperty(window, 'ethereum', {
    value: provider,
    writable: false,
    configurable: false,
  });
  
  // 触发 ready 事件
  window.dispatchEvent(new Event('ethereum#initialized'));
  
  console.log('[ElonWallet] ✅ Provider 已注入');
})();
  `;
  
  const parent = document.head || document.documentElement;
  parent.insertBefore(script, parent.firstChild);
  script.remove();
}

// 监听来自页面的请求
window.addEventListener('message', async (event) => {
  if (event.source !== window) return;
  
  const { type, payload } = event.data || {};
  
  if (type === 'ELON_WALLET_REQUEST') {
    const { id, method, params } = payload;
    
    try {
      // 转发给 background
      const response = await chrome.runtime.sendMessage({
        type: 'RPC_REQUEST',
        payload: {
          method,
          params,
          origin: window.location.origin,
        },
      });
      
      if (response.success) {
        window.postMessage({
          type: 'ELON_WALLET_RESPONSE',
          payload: { id, result: response.result },
        }, '*');
      } else {
        window.postMessage({
          type: 'ELON_WALLET_RESPONSE',
          payload: { id, error: response.error },
        }, '*');
      }
    } catch (error) {
      window.postMessage({
        type: 'ELON_WALLET_RESPONSE',
        payload: { id, error: (error as Error).message },
      }, '*');
    }
  }
});

// 监听来自 background 的事件
chrome.runtime.onMessage.addListener((message) => {
  const { type, ...payload } = message;
  
  if (type === 'CHAIN_CHANGED') {
    window.postMessage({
      type: 'ELON_WALLET_CHAIN_CHANGED',
      payload,
    }, '*');
  }
  
  if (type === 'ACCOUNTS_CHANGED') {
    window.postMessage({
      type: 'ELON_WALLET_ACCOUNTS_CHANGED',
      payload,
    }, '*');
  }
});

// 注入 Provider
injectProvider();

console.log('[ElonWallet Content] ✅ 已加载');
