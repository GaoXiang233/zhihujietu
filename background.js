const EXTENSION_NAME = '知乎回答卡片生成器';

console.log(`[${EXTENSION_NAME}] Service Worker 已启动`);

const defaultConfig = {
  theme: 'light',
  fontFamily: 'PingFang SC',
  fontSize: 16,
  primaryColor: '#0066ff',
  backgroundColor: '#ffffff',
  textColor: '#1a1a1a',
  cardStyle: 'modern',
  layout: 'classic',
  showWatermark: true,
  watermarkText: '知乎回答卡片',
  customAuthor: '',
  showCustomAuthor: false,
  exportFormat: 'png',
  imageQuality: 0.9,
  autoExtract: false,
  preserveImages: true,
  preserveFormatting: true,
  maxContentLength: 3000,
  enablePagination: true,
  itemsPerPage: 500
};

function safeJsonParse(str, fallback = {}) {
  try {
    return JSON.parse(str);
  } catch (e) {
    return fallback;
  }
}

function getConfig() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['zhihuConfig'], (result) => {
      const savedConfig = result.zhihuConfig || {};
      const config = { ...defaultConfig, ...savedConfig };
      resolve(config);
    });
  });
}

function saveConfig(config) {
  return new Promise((resolve) => {
    chrome.storage.local.set({ zhihuConfig: config }, () => {
      resolve();
    });
  });
}

function createContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'extract-current',
      title: '提取当前回答内容',
      contexts: ['page', 'selection'],
      documentUrlPatterns: ['*://*.zhihu.com/*']
    });

    chrome.contextMenus.create({
      id: 'extract-all',
      title: '批量提取当前问题所有回答',
      contexts: ['page'],
      documentUrlPatterns: ['*://www.zhihu.com/question/*']
    });

    chrome.contextMenus.create({
      id: 'separator-1',
      type: 'separator',
      contexts: ['page'],
      documentUrlPatterns: ['*://*.zhihu.com/*']
    });

    chrome.contextMenus.create({
      id: 'open-generator',
      title: '打开卡片生成器',
      contexts: ['page', 'action']
    });

    chrome.contextMenus.create({
      id: 'open-options',
      title: '扩展设置',
      contexts: ['action']
    });
  });
}

self.addEventListener('install', (event) => {
  console.log(`[${EXTENSION_NAME}] 扩展已安装`);
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  console.log(`[${EXTENSION_NAME}] 扩展已激活`);
  createContextMenus();
  event.waitUntil(clients.claim());
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (!tab || !tab.id) return;

  switch (info.menuItemId) {
    case 'extract-current':
      chrome.tabs.sendMessage(tab.id, { action: 'extractContent' }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('提取失败:', chrome.runtime.lastError);
          return;
        }
        if (response && !response.error) {
          chrome.storage.local.set({ zhihuContent: response }, () => {
            console.log('内容已保存');
          });
        }
      });
      break;

    case 'extract-all':
      chrome.tabs.sendMessage(tab.id, { action: 'extractAllAnswers' }, (response) => {
        if (chrome.runtime.lastError) {
          console.error('批量提取失败:', chrome.runtime.lastError);
          return;
        }
        if (response && response.answers) {
          chrome.storage.local.set({ 
            zhihuBatchContent: response.answers,
            zhihuQuestionInfo: response.questionInfo 
          }, () => {
            console.log(`已保存 ${response.answers.length} 个回答`);
          });
        }
      });
      break;

    case 'open-generator':
      chrome.tabs.create({ url: chrome.runtime.getURL('generator.html') });
      break;

    case 'open-options':
      chrome.runtime.openOptionsPage();
      break;
  }
});

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  try {
    handleMessage(request, sender, sendResponse);
  } catch (error) {
    console.error('消息处理错误:', error);
    sendResponse({ 
      error: true, 
      message: error.message,
      timestamp: Date.now()
    });
  }
  return true;
});

async function handleMessage(request, sender, sendResponse) {
  const { action } = request;

  switch (action) {
    case 'ping':
      sendResponse({ pong: true, timestamp: Date.now() });
      break;

    case 'getConfig':
      const config = await getConfig();
      sendResponse({ success: true, config });
      break;

    case 'saveConfig':
      await saveConfig(request.config);
      sendResponse({ success: true });
      break;

    case 'saveContent':
      if (request.content) {
        chrome.storage.local.set({ zhihuContent: request.content }, () => {
          sendResponse({ success: true, timestamp: Date.now() });
        });
      } else {
        sendResponse({ success: false, message: '内容为空' });
      }
      break;

    case 'saveBatchContent':
      if (request.answers && request.answers.length > 0) {
        const saveData = {
          zhihuBatchContent: request.answers,
          zhihuQuestionInfo: request.questionInfo || null
        };
        chrome.storage.local.set(saveData, () => {
          sendResponse({ 
            success: true, 
            count: request.answers.length,
            timestamp: Date.now() 
          });
        });
      } else {
        sendResponse({ success: false, message: '回答列表为空' });
      }
      break;

    case 'loadContent':
      chrome.storage.local.get(['zhihuContent'], (result) => {
        sendResponse({ success: true, content: result.zhihuContent || null });
      });
      break;

    case 'loadBatchContent':
      chrome.storage.local.get(['zhihuBatchContent', 'zhihuQuestionInfo'], (result) => {
        sendResponse({ 
          success: true, 
          answers: result.zhihuBatchContent || [],
          questionInfo: result.zhihuQuestionInfo || null
        });
      });
      break;

    case 'clearContent':
      chrome.storage.local.remove(['zhihuContent', 'zhihuBatchContent', 'zhihuQuestionInfo'], () => {
        sendResponse({ success: true });
      });
      break;

    case 'downloadFile':
      try {
        const downloadOptions = {
          url: request.url,
          filename: request.filename || `zhihu-card-${Date.now()}.png`,
          saveAs: request.saveAs !== false
        };
        chrome.downloads.download(downloadOptions, (downloadId) => {
          if (chrome.runtime.lastError) {
            sendResponse({ success: false, error: chrome.runtime.lastError.message });
          } else {
            sendResponse({ success: true, downloadId });
          }
        });
      } catch (error) {
        sendResponse({ success: false, error: error.message });
      }
      break;

    case 'openGenerator':
      const generatorUrl = chrome.runtime.getURL('generator.html');
      if (request.data) {
        const urlWithData = `${generatorUrl}?data=${encodeURIComponent(JSON.stringify(request.data))}`;
        chrome.tabs.create({ url: urlWithData });
      } else {
        chrome.tabs.create({ url: generatorUrl });
      }
      sendResponse({ success: true });
      break;

    case 'injectScript':
      if (sender.tab && sender.tab.id) {
        try {
          const results = await chrome.scripting.executeScript({
            target: { tabId: sender.tab.id },
            func: request.func ? eval(`(${request.func})`) : () => {},
            args: request.args || []
          });
          sendResponse({ success: true, results });
        } catch (error) {
          sendResponse({ success: false, error: error.message });
        }
      } else {
        sendResponse({ success: false, error: '无效的标签页' });
      }
      break;

    case 'logError':
      console.error(`[用户错误] ${request.message}`, request.details || '');
      sendResponse({ success: true });
      break;

    default:
      sendResponse({ success: false, message: `未知操作: ${action}` });
  }
}

self.addEventListener('error', (event) => {
  console.error('Service Worker 全局错误:', event.error);
  event.preventDefault();
});

self.addEventListener('unhandledrejection', (event) => {
  console.error('Service Worker 未处理的 Promise 拒绝:', event.reason);
  event.preventDefault();
});
