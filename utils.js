const ZhihuExtractorUtils = (function() {
  'use strict';

  const DEFAULT_TIMEOUT = 10000;
  const MAX_RETRY_COUNT = 3;

  function createErrorHandler(moduleName) {
    return {
      handle: function(error, context = {}) {
        const errorInfo = {
          message: error.message || String(error),
          stack: error.stack,
          module: moduleName,
          context: context,
          timestamp: Date.now(),
          url: window.location.href
        };
        
        console.error(`[${moduleName}] 错误:`, errorInfo);
        
        try {
          if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
            chrome.runtime.sendMessage({
              action: 'logError',
              message: error.message,
              details: errorInfo
            }).catch(() => {});
          }
        } catch (e) {
          console.error('发送错误日志失败:', e);
        }
        
        return errorInfo;
      },
      
      wrap: function(fn, context = {}) {
        return async function(...args) {
          try {
            return await fn.apply(this, args);
          } catch (error) {
            this.handle(error, context);
            throw error;
          }
        }.bind(this);
      },
      
      wrapSync: function(fn, context = {}) {
        return function(...args) {
          try {
            return fn.apply(this, args);
          } catch (error) {
            this.handle(error, context);
            throw error;
          }
        }.bind(this);
      }
    };
  }

  function withTimeout(promise, timeout = DEFAULT_TIMEOUT, errorMsg = '操作超时') {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(errorMsg));
      }, timeout);

      promise.then(
        (result) => {
          clearTimeout(timer);
          resolve(result);
        },
        (error) => {
          clearTimeout(timer);
          reject(error);
        }
      );
    });
  }

  async function withRetry(fn, maxRetries = MAX_RETRY_COUNT, delay = 1000) {
    let lastError;
    
    for (let i = 0; i <= maxRetries; i++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error;
        if (i < maxRetries) {
          console.warn(`重试 ${i + 1}/${maxRetries}...`, error.message);
          await sleep(delay * (i + 1));
        }
      }
    }
    
    throw lastError;
  }

  function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function safeJsonParse(str, fallback = null) {
    try {
      return JSON.parse(str);
    } catch (e) {
      return fallback;
    }
  }

  function safeStringify(obj, replacer = null, space = 0) {
    try {
      return JSON.stringify(obj, replacer, space);
    } catch (e) {
      console.warn('序列化对象失败:', e);
      return String(obj);
    }
  }

  function debounce(fn, delay) {
    let timer = null;
    return function(...args) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
  }

  function throttle(fn, delay) {
    let lastTime = 0;
    return function(...args) {
      const now = Date.now();
      if (now - lastTime >= delay) {
        lastTime = now;
        fn.apply(this, args);
      }
    };
  }

  function showToast(message, duration = 2000, type = 'info') {
    const existingToast = document.querySelector('.zhihu-extractor-toast');
    if (existingToast) {
      existingToast.remove();
    }

    const toast = document.createElement('div');
    toast.className = 'zhihu-extractor-toast';
    
    const icons = {
      success: '✅',
      error: '❌',
      warning: '⚠️',
      info: 'ℹ️',
      loading: '⏳'
    };
    
    toast.innerHTML = `
      <span style="margin-right: 8px; display: inline-flex; align-items: center;">
        ${type === 'loading' ? '<span class="zhihu-extractor-loading"></span>' : icons[type] || icons.info}
      </span>
      <span>${message}</span>
    `;
    
    document.body.appendChild(toast);

    if (duration > 0) {
      setTimeout(() => {
        toast.style.animation = 'zhihu-extractor-fadeOut 0.3s ease forwards';
        setTimeout(() => toast.remove(), 300);
      }, duration);
    }

    return toast;
  }

  function createProgressBar(total, title = '处理中...') {
    const progressContainer = document.createElement('div');
    progressContainer.className = 'zhihu-extractor-progress';
    progressContainer.innerHTML = `
      <div style="font-weight: 500; margin-bottom: 5px;">${title}</div>
      <div class="zhihu-extractor-progress-bar">
        <div class="zhihu-extractor-progress-fill" style="width: 0%"></div>
      </div>
      <div class="zhihu-extractor-progress-text">
        <span class="progress-current">0</span>
        <span>/</span>
        <span class="progress-total">${total}</span>
      </div>
    `;
    document.body.appendChild(progressContainer);

    return {
      update: function(current, message) {
        const fill = progressContainer.querySelector('.zhihu-extractor-progress-fill');
        const currentEl = progressContainer.querySelector('.progress-current');
        if (fill) {
          fill.style.width = `${(current / total) * 100}%`;
        }
        if (currentEl) {
          currentEl.textContent = current;
        }
        if (message) {
          const titleEl = progressContainer.querySelector('[style*="font-weight"]');
          if (titleEl) titleEl.textContent = message;
        }
      },
      finish: function(success = true, message = '完成') {
        const fill = progressContainer.querySelector('.zhihu-extractor-progress-fill');
        if (fill) {
          fill.style.background = success 
            ? 'linear-gradient(90deg, #52c41a 0%, #73d13d 100%)'
            : 'linear-gradient(90deg, #ff4d4f 0%, #ff7875 100%)';
          fill.style.width = '100%';
        }
        const titleEl = progressContainer.querySelector('[style*="font-weight"]');
        if (titleEl) {
          titleEl.textContent = message;
        }
        setTimeout(() => {
          progressContainer.style.animation = 'zhihu-extractor-fadeOut 0.5s ease forwards';
          setTimeout(() => progressContainer.remove(), 500);
        }, 1500);
      },
      remove: function() {
        progressContainer.remove();
      }
    };
  }

  function createModal(options) {
    const { title, content, onConfirm, onCancel, confirmText = '确定', cancelText = '取消' } = options;
    
    const overlay = document.createElement('div');
    overlay.className = 'zhihu-extractor-modal-overlay';
    overlay.innerHTML = `
      <div class="zhihu-extractor-modal">
        <h3>${title}</h3>
        <div class="modal-content">${typeof content === 'string' ? content : ''}</div>
        <div class="zhihu-extractor-modal-actions">
          <button class="zhihu-extractor-modal-btn secondary cancel-btn">${cancelText}</button>
          <button class="zhihu-extractor-modal-btn primary confirm-btn">${confirmText}</button>
        </div>
      </div>
    `;
    
    document.body.appendChild(overlay);

    const modal = {
      close: function() {
        overlay.style.animation = 'zhihu-extractor-fadeOut 0.3s ease forwards';
        setTimeout(() => overlay.remove(), 300);
      },
      element: overlay
    };

    const confirmBtn = overlay.querySelector('.confirm-btn');
    const cancelBtn = overlay.querySelector('.cancel-btn');

    if (confirmBtn) {
      confirmBtn.addEventListener('click', () => {
        if (onConfirm) onConfirm();
        modal.close();
      });
    }

    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => {
        if (onCancel) onCancel();
        modal.close();
      });
    }

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) {
        if (onCancel) onCancel();
        modal.close();
      }
    });

    return modal;
  }

  function createErrorBox(message, details = '') {
    const box = document.createElement('div');
    box.className = 'zhihu-extractor-error-box';
    box.innerHTML = `
      <p style="font-weight: 500; margin-bottom: 4px;">❌ ${message}</p>
      ${details ? `<p style="font-size: 12px; opacity: 0.8; margin: 0;">${details}</p>` : ''}
    `;
    return box;
  }

  function createSuccessBox(message, details = '') {
    const box = document.createElement('div');
    box.className = 'zhihu-extractor-success-box';
    box.innerHTML = `
      <p style="font-weight: 500; margin-bottom: 4px;">✅ ${message}</p>
      ${details ? `<p style="font-size: 12px; opacity: 0.8; margin: 0;">${details}</p>` : ''}
    `;
    return box;
  }

  function safeQuerySelector(selector, context = document) {
    try {
      return context.querySelector(selector);
    } catch (e) {
      console.warn(`选择器查询失败: ${selector}`, e);
      return null;
    }
  }

  function safeQuerySelectorAll(selector, context = document) {
    try {
      return Array.from(context.querySelectorAll(selector));
    } catch (e) {
      console.warn(`选择器查询失败: ${selector}`, e);
      return [];
    }
  }

  function safeGetText(element, selector, fallback = '') {
    if (!element) return fallback;
    try {
      const el = selector ? element.querySelector(selector) : element;
      return el?.textContent?.trim() || fallback;
    } catch (e) {
      return fallback;
    }
  }

  function safeGetAttribute(element, attribute, fallback = '') {
    if (!element) return fallback;
    try {
      return element.getAttribute(attribute) || fallback;
    } catch (e) {
      return fallback;
    }
  }

  function isValidUrl(string) {
    try {
      new URL(string);
      return true;
    } catch (_) {
      return false;
    }
  }

  function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  function unescapeHtml(text) {
    const div = document.createElement('div');
    div.innerHTML = text;
    return div.textContent;
  }

  function truncateText(text, maxLength, suffix = '...') {
    if (!text || text.length <= maxLength) return text;
    return text.substring(0, maxLength - suffix.length) + suffix;
  }

  function formatNumber(num) {
    if (typeof num !== 'number') num = parseInt(num, 10) || 0;
    if (num >= 10000) {
      return (num / 10000).toFixed(1) + '万';
    }
    return num.toLocaleString();
  }

  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  function setupGlobalErrorHandling(moduleName) {
    const errorHandler = createErrorHandler(moduleName);

    window.addEventListener('error', (event) => {
      errorHandler.handle(event.error, {
        type: 'window_error',
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
        message: event.message
      });
      event.preventDefault();
    });

    window.addEventListener('unhandledrejection', (event) => {
      errorHandler.handle(
        event.reason instanceof Error ? event.reason : new Error(String(event.reason)),
        {
          type: 'unhandled_rejection',
          promise: event.promise
        }
      );
      event.preventDefault();
    });

    return errorHandler;
  }

  function createSafeExecutor(options = {}) {
    const { 
      timeout = DEFAULT_TIMEOUT,
      maxRetries = 0,
      onError = null,
      defaultReturn = null
    } = options;

    return async function execute(fn, ...args) {
      try {
        let result = fn;
        
        if (typeof fn === 'function') {
          result = fn(...args);
        }

        if (result instanceof Promise) {
          result = await withTimeout(result, timeout);
        }

        return result;
      } catch (error) {
        if (onError) {
          onError(error);
        }
        if (maxRetries > 0) {
          console.warn('执行失败，准备重试...');
        }
        return defaultReturn;
      }
    };
  }

  return {
    createErrorHandler,
    withTimeout,
    withRetry,
    sleep,
    safeJsonParse,
    safeStringify,
    debounce,
    throttle,
    showToast,
    createProgressBar,
    createModal,
    createErrorBox,
    createSuccessBox,
    safeQuerySelector,
    safeQuerySelectorAll,
    safeGetText,
    safeGetAttribute,
    isValidUrl,
    escapeHtml,
    unescapeHtml,
    truncateText,
    formatNumber,
    generateId,
    setupGlobalErrorHandling,
    createSafeExecutor,
    DEFAULT_TIMEOUT,
    MAX_RETRY_COUNT
  };
})();

if (typeof window !== 'undefined') {
  window.ZhihuExtractorUtils = ZhihuExtractorUtils;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = ZhihuExtractorUtils;
}
