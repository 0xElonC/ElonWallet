import { k as keyring, c as chainService } from "./assets/chain-service-CugOpEn6.js";
let connectedSites = /* @__PURE__ */ new Map();
let pendingRequests = /* @__PURE__ */ new Map();
let currentChainId = 1;
async function loadConnectedSites() {
  const { connectedSites: sites } = await chrome.storage.local.get("connectedSites");
  if (sites) {
    connectedSites = new Map(Object.entries(sites));
  }
}
async function saveConnectedSites() {
  await chrome.storage.local.set({
    connectedSites: Object.fromEntries(connectedSites)
  });
}
function isConnected(origin) {
  return connectedSites.has(origin);
}
function generateRequestId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
async function handleRpcRequest(method, params, origin, tabId) {
  console.log("[ElonWallet BG] RPC:", method, params);
  switch (method) {
    case "eth_requestAccounts":
    case "wallet_requestPermissions": {
      if (isConnected(origin)) {
        const address = keyring.getCurrentAddress();
        return address ? [address] : [];
      }
      return new Promise((resolve, reject) => {
        const requestId = generateRequestId();
        pendingRequests.set(requestId, {
          id: requestId,
          method,
          params,
          origin,
          tabId,
          resolve,
          reject
        });
        chrome.windows.create({
          url: `popup.html#/connect?requestId=${requestId}&origin=${encodeURIComponent(origin)}`,
          type: "popup",
          width: 400,
          height: 600,
          focused: true
        });
      });
    }
    case "eth_accounts": {
      if (!isConnected(origin)) return [];
      const address = keyring.getCurrentAddress();
      return address ? [address] : [];
    }
    case "eth_chainId": {
      return `0x${currentChainId.toString(16)}`;
    }
    case "net_version": {
      return currentChainId.toString();
    }
    case "eth_getBalance": {
      const [address, block] = params;
      const { balance } = await chainService.getBalance(address, currentChainId);
      return `0x${balance.toString(16)}`;
    }
    case "eth_getCode": {
      const [address] = params;
      const client = chainService.getClient(currentChainId);
      if (!client) throw new Error("Chain not supported");
      const code = await client.getCode({ address });
      return code || "0x";
    }
    case "eth_getTransactionCount": {
      const [address] = params;
      const nonce = await chainService.getNonce(address, currentChainId);
      return `0x${nonce.toString(16)}`;
    }
    case "eth_estimateGas": {
      const [txParams] = params;
      const gas = await chainService.estimateGas({
        from: txParams.from,
        to: txParams.to,
        value: txParams.value ? BigInt(txParams.value) : void 0,
        data: txParams.data,
        chainId: currentChainId
      });
      return `0x${gas.toString(16)}`;
    }
    case "eth_gasPrice": {
      const gasPrice = await chainService.getGasPrice(currentChainId);
      return `0x${gasPrice.toString(16)}`;
    }
    case "eth_sendTransaction": {
      if (!isConnected(origin)) {
        throw new Error("Not connected");
      }
      return new Promise((resolve, reject) => {
        const requestId = generateRequestId();
        pendingRequests.set(requestId, {
          id: requestId,
          method,
          params,
          origin,
          tabId,
          resolve,
          reject
        });
        chrome.windows.create({
          url: `popup.html#/sign?requestId=${requestId}&type=transaction`,
          type: "popup",
          width: 400,
          height: 600,
          focused: true
        });
      });
    }
    case "personal_sign": {
      if (!isConnected(origin)) {
        throw new Error("Not connected");
      }
      return new Promise((resolve, reject) => {
        const requestId = generateRequestId();
        pendingRequests.set(requestId, {
          id: requestId,
          method,
          params,
          origin,
          tabId,
          resolve,
          reject
        });
        chrome.windows.create({
          url: `popup.html#/sign?requestId=${requestId}&type=message`,
          type: "popup",
          width: 400,
          height: 600,
          focused: true
        });
      });
    }
    case "eth_signTypedData":
    case "eth_signTypedData_v3":
    case "eth_signTypedData_v4": {
      if (!isConnected(origin)) {
        throw new Error("Not connected");
      }
      return new Promise((resolve, reject) => {
        const requestId = generateRequestId();
        pendingRequests.set(requestId, {
          id: requestId,
          method,
          params,
          origin,
          tabId,
          resolve,
          reject
        });
        chrome.windows.create({
          url: `popup.html#/sign?requestId=${requestId}&type=typedData`,
          type: "popup",
          width: 400,
          height: 600,
          focused: true
        });
      });
    }
    case "wallet_switchEthereumChain": {
      const [{ chainId }] = params;
      const newChainId = parseInt(chainId, 16);
      if (!chainService.getClient(newChainId)) {
        throw new Error(`Chain ${newChainId} not supported`);
      }
      currentChainId = newChainId;
      chrome.tabs.query({}, (tabs) => {
        tabs.forEach((tab) => {
          if (tab.id) {
            chrome.tabs.sendMessage(tab.id, {
              type: "CHAIN_CHANGED",
              chainId: `0x${newChainId.toString(16)}`
            }).catch(() => {
            });
          }
        });
      });
      return null;
    }
    default:
      throw new Error(`Method ${method} not supported`);
  }
}
function handleUserResponse(requestId, approved, result) {
  const request = pendingRequests.get(requestId);
  if (!request) return;
  pendingRequests.delete(requestId);
  if (approved) {
    request.resolve(result);
  } else {
    request.reject(new Error("User rejected the request"));
  }
}
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  var _a;
  const { type, payload } = message;
  switch (type) {
    case "RPC_REQUEST": {
      const { method, params, origin } = payload;
      const tabId = ((_a = sender.tab) == null ? void 0 : _a.id) || 0;
      handleRpcRequest(method, params, origin, tabId).then((result) => {
        sendResponse({ success: true, result });
      }).catch((error) => {
        sendResponse({ success: false, error: error.message });
      });
      return true;
    }
    case "GET_PENDING_REQUEST": {
      const { requestId } = payload;
      const request = pendingRequests.get(requestId);
      if (request) {
        sendResponse({
          found: true,
          method: request.method,
          params: request.params,
          origin: request.origin
        });
      } else {
        sendResponse({ found: false });
      }
      break;
    }
    case "APPROVE_CONNECTION": {
      const { requestId, origin, name, icon } = payload;
      connectedSites.set(origin, {
        origin,
        name: name || origin,
        icon: icon || "",
        connectedAt: Date.now()
      });
      saveConnectedSites();
      const address = keyring.getCurrentAddress();
      handleUserResponse(requestId, true, address ? [address] : []);
      sendResponse({ success: true });
      break;
    }
    case "REJECT_CONNECTION": {
      const { requestId } = payload;
      handleUserResponse(requestId, false);
      sendResponse({ success: true });
      break;
    }
    case "APPROVE_SIGN": {
      const { requestId, signature } = payload;
      handleUserResponse(requestId, true, signature);
      sendResponse({ success: true });
      break;
    }
    case "REJECT_SIGN": {
      const { requestId } = payload;
      handleUserResponse(requestId, false);
      sendResponse({ success: true });
      break;
    }
    case "GET_CONNECTED_SITES": {
      sendResponse(Array.from(connectedSites.values()));
      break;
    }
    case "DISCONNECT_SITE": {
      const { origin } = payload;
      connectedSites.delete(origin);
      saveConnectedSites();
      sendResponse({ success: true });
      break;
    }
    case "GET_CHAIN_ID": {
      sendResponse({ chainId: currentChainId });
      break;
    }
    case "SET_CHAIN_ID": {
      const { chainId } = payload;
      currentChainId = chainId;
      sendResponse({ success: true });
      break;
    }
  }
});
loadConnectedSites();
console.log("[ElonWallet] 🛡️ Background Service Worker 已启动");
//# sourceMappingURL=background.js.map
