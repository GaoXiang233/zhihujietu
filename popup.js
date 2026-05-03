(function() {
  'use strict';

  const STORAGE_KEY_SINGLE = 'zhihuContent';
  const STORAGE_KEY_BATCH = 'zhihuBatchContent';
  const STORAGE_KEY_QUESTION = 'zhihuQuestionInfo';

  let currentPageInfo = null;

  const statusDiv = document.getElementById('status');
  const statusTextDiv = document.getElementById('statusText');
  const extractBtn = document.getElementById('extractBtn');
  const extractAllBtn = document.getElementById('extractAllBtn');
  const generateBtn = document.getElementById('openGeneratorBtn');
  const settingsBtn = document.getElementById('openSettingsBtn');
  const previewDiv = document.getElementById('contentPreview');
  const viewContentBtn = document.getElementById('viewContentBtn');
  const clearBtn = document.getElementById('clearBtn');
  const loading = document.getElementById('loading');
  const loadingAll = document.getElementById('loadingAll');
  const extractText = document.getElementById('extractText');
  const extractAllText = document.getElementById('extractAllText');

  function setupGlobalErrorHandling() {
    window.onerror = function(message, source, lineno, colno, error) {
      console.error('Popup 全局错误:', { message, source, lineno, colno, error });
      showError('发生错误: ' + message);
      return true;
    };
  }

  function showError(message) {
    if (statusDiv) {
      statusDiv.className = 'status error';
      statusTextDiv.textContent = '❌ ' + message;
    }
  }

  function showSuccess(message) {
    if (statusDiv) {
      statusDiv.className = 'status success';
      statusTextDiv.textContent = '✅ ' + message;
    }
  }

  function showWarning(message) {
    if (statusDiv) {
      statusDiv.className = 'status warning';
      statusTextDiv.textContent = '⚠️ ' + message;
    }
  }

  function showLoading(message) {
    if (statusDiv) {
      statusDiv.className = 'status';
      statusTextDiv.textContent = '⏳ ' + message;
    }
  }

  function setButtonLoading(button, isLoading) {
    if (!button) return;
    
    if (isLoading) {
      button.disabled = true;
      if (loading && button === extractBtn) loading.classList.remove('hidden');
      if (loadingAll && button === extractAllBtn) loadingAll.classList.remove('hidden');
    } else {
      button.disabled = false;
      if (loading) loading.classList.add('hidden');
      if (loadingAll) loadingAll.classList.add('hidden');
    }
  }

  function checkCurrentPage() {
    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
      const currentTab = tabs[0];
      
      if (!currentTab.url || !currentTab.url.includes('zhihu.com')) {
        showError('请在知乎回答页面使用此扩展');
        extractBtn.disabled = true;
        if (extractAllBtn) extractAllBtn.classList.add('hidden');
        return;
      }
      
      chrome.tabs.sendMessage(currentTab.id, { action: 'checkPage' }, function(response) {
        if (chrome.runtime.lastError) {
          showError('页面未完全加载，请刷新后重试');
          extractBtn.disabled = true;
          if (extractAllBtn) extractAllBtn.classList.add('hidden');
          return;
        }
        
        currentPageInfo = response;
        
        if (response && response.isZhihuPage) {
          if (response.isQuestionPage && !response.isAnswerPage) {
            showSuccess('检测到知乎问题页面，可批量提取回答');
            extractBtn.disabled = false;
            if (extractAllBtn) {
              extractAllBtn.classList.remove('hidden');
              extractAllBtn.disabled = false;
            }
          } else if (response.isAnswerPage || response.isArticlePage) {
            showSuccess('检测到知乎回答/文章页面');
            extractBtn.disabled = false;
            if (extractAllBtn) extractAllBtn.classList.add('hidden');
          } else {
            showWarning('请打开具体的知乎回答或问题页面');
            extractBtn.disabled = true;
            if (extractAllBtn) extractAllBtn.classList.add('hidden');
          }
        } else {
          showWarning('请在知乎回答/问题页面使用此扩展');
          extractBtn.disabled = true;
          if (extractAllBtn) extractAllBtn.classList.add('hidden');
        }
      });
    });
  }

  function extractContent() {
    showLoading('正在提取内容...');
    setButtonLoading(extractBtn, true);
    if (extractText) extractText.textContent = '提取中...';
    
    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
      const currentTab = tabs[0];
      
      chrome.tabs.sendMessage(currentTab.id, { action: 'extractContent' }, function(response) {
        setButtonLoading(extractBtn, false);
        if (extractText) extractText.textContent = '提取当前页面内容';
        
        if (chrome.runtime.lastError) {
          showError('提取失败，请刷新页面后重试');
          return;
        }
        
        if (response && !response.error) {
          chrome.storage.local.set({ [STORAGE_KEY_SINGLE]: response }, function() {
            showSuccess('内容提取成功！');
            
            showPreview(response);
            if (viewContentBtn) viewContentBtn.classList.remove('hidden');
            if (clearBtn) clearBtn.classList.remove('hidden');
          });
        } else {
          showError(response?.message || '提取失败');
        }
      });
    });
  }

  function extractAllAnswers() {
    showLoading('正在批量提取回答...');
    setButtonLoading(extractAllBtn, true);
    if (extractAllText) extractAllText.textContent = '提取中...';
    
    chrome.tabs.query({ active: true, currentWindow: true }, function(tabs) {
      const currentTab = tabs[0];
      
      chrome.tabs.sendMessage(currentTab.id, { action: 'extractAllAnswers' }, function(response) {
        setButtonLoading(extractAllBtn, false);
        if (extractAllText) extractAllText.textContent = '📦 批量提取所有回答';
        
        if (chrome.runtime.lastError) {
          showError('批量提取失败，请刷新页面后重试');
          return;
        }
        
        if (response && response.success && response.answers && response.answers.length > 0) {
          const saveData = {
            [STORAGE_KEY_BATCH]: response.answers,
            [STORAGE_KEY_QUESTION]: response.questionInfo || null
          };
          
          chrome.storage.local.set(saveData, function() {
            showSuccess(`成功提取 ${response.answers.length} 个回答！`);
            
            if (viewContentBtn) viewContentBtn.classList.remove('hidden');
            if (clearBtn) clearBtn.classList.remove('hidden');
          });
        } else {
          showError(response?.message || '没有找到可提取的回答');
        }
      });
    });
  }

  function showPreview(content) {
    const previewTitle = document.getElementById('previewTitle');
    const previewAuthor = document.getElementById('previewAuthor');
    const previewContent = document.getElementById('previewContent');
    const previewLikes = document.getElementById('previewLikes');
    
    if (previewTitle) previewTitle.textContent = content.questionTitle || '未获取到标题';
    if (previewAuthor) previewAuthor.textContent = `${content.authorName || '未知'} - ${content.authorDesc || '无描述'}`;
    
    if (previewContent) {
      const text = content.answerPlainText || content.answerContent || '';
      previewContent.textContent = text.length > 100 ? text.substring(0, 100) + '...' : text;
    }
    
    if (previewLikes) previewLikes.textContent = content.likeCount || '0';
    
    if (previewDiv) previewDiv.classList.remove('hidden');
  }

  function generateCard() {
    chrome.storage.local.get([STORAGE_KEY_SINGLE, STORAGE_KEY_BATCH], function(result) {
      if (result[STORAGE_KEY_SINGLE] || (result[STORAGE_KEY_BATCH] && result[STORAGE_KEY_BATCH].length > 0)) {
        const generatorUrl = chrome.runtime.getURL('generator.html');
        chrome.tabs.create({ url: generatorUrl });
      } else {
        showWarning('请先提取内容');
      }
    });
  }

  function openSettings() {
    chrome.runtime.openOptionsPage();
  }

  function togglePreview() {
    if (previewDiv) previewDiv.classList.toggle('hidden');
    if (viewContentBtn) {
      viewContentBtn.textContent = previewDiv.classList.contains('hidden') 
        ? '👀 查看提取的内容' 
        : '🙈 隐藏内容预览';
    }
  }

  function clearContent() {
    if (confirm('确定要清除所有存储的内容吗？')) {
      chrome.storage.local.remove([STORAGE_KEY_SINGLE, STORAGE_KEY_BATCH, STORAGE_KEY_QUESTION], function() {
        if (viewContentBtn) viewContentBtn.classList.add('hidden');
        if (clearBtn) clearBtn.classList.add('hidden');
        if (previewDiv) previewDiv.classList.add('hidden');
        
        showSuccess('已清除存储的内容');
      });
    }
  }

  function checkStoredContent() {
    chrome.storage.local.get([STORAGE_KEY_SINGLE, STORAGE_KEY_BATCH], function(result) {
      if (result[STORAGE_KEY_SINGLE]) {
        showPreview(result[STORAGE_KEY_SINGLE]);
        if (viewContentBtn) viewContentBtn.classList.remove('hidden');
        if (clearBtn) clearBtn.classList.remove('hidden');
      } else if (result[STORAGE_KEY_BATCH] && result[STORAGE_KEY_BATCH].length > 0) {
        if (viewContentBtn) viewContentBtn.classList.remove('hidden');
        if (clearBtn) clearBtn.classList.remove('hidden');
        
        const firstAnswer = result[STORAGE_KEY_BATCH][0];
        if (firstAnswer) {
          showPreview(firstAnswer);
        }
      }
    });
  }

  function setupEventListeners() {
    if (extractBtn) {
      extractBtn.addEventListener('click', extractContent);
    }
    
    if (extractAllBtn) {
      extractAllBtn.addEventListener('click', extractAllAnswers);
    }
    
    if (generateBtn) {
      generateBtn.addEventListener('click', generateCard);
    }
    
    if (settingsBtn) {
      settingsBtn.addEventListener('click', openSettings);
    }
    
    if (viewContentBtn) {
      viewContentBtn.addEventListener('click', togglePreview);
    }
    
    if (clearBtn) {
      clearBtn.addEventListener('click', clearContent);
    }
  }

  function init() {
    setupGlobalErrorHandling();
    setupEventListeners();
    checkStoredContent();
    checkCurrentPage();
  }

  document.addEventListener('DOMContentLoaded', init);

})();
