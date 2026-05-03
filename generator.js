(function() {
  'use strict';

  const config = window.ZhihuCardConfig;
  let currentConfig = { ...config.DEFAULT_CONFIG };
  let currentContent = null;
  let batchContents = [];
  let currentPage = 1;
  let totalPages = 1;
  let currentAnswerIndex = 0;

  const STORAGE_KEY_SINGLE = 'zhihuContent';
  const STORAGE_KEY_BATCH = 'zhihuBatchContent';
  const STORAGE_KEY_QUESTION = 'zhihuQuestionInfo';

  function setupGlobalErrorHandling() {
    window.onerror = function(message, source, lineno, colno, error) {
      console.error('全局错误:', { message, source, lineno, colno, error });
      showError('发生错误: ' + message);
      return true;
    };

    window.addEventListener('unhandledrejection', function(event) {
      console.error('未处理的 Promise 拒绝:', event.reason);
      showError('操作失败: ' + (event.reason?.message || '未知错误'));
    });
  }

  function showError(message) {
    const statusInfo = document.getElementById('statusInfo');
    if (statusInfo) {
      statusInfo.className = 'status-info error';
      statusInfo.innerHTML = `<span>❌</span><span>${message}</span>`;
    }
  }

  function showSuccess(message) {
    const statusInfo = document.getElementById('statusInfo');
    if (statusInfo) {
      statusInfo.className = 'status-info success';
      statusInfo.innerHTML = `<span>✅</span><span>${message}</span>`;
    }
  }

  function showLoading(message) {
    const statusInfo = document.getElementById('statusInfo');
    if (statusInfo) {
      statusInfo.className = 'status-info';
      statusInfo.innerHTML = `<span>⏳</span><span>${message}</span>`;
    }
  }

  function isChromeExtension() {
    return typeof chrome !== 'undefined' && 
           chrome.storage && 
           chrome.storage.local && 
           typeof chrome.storage.local.get === 'function';
  }

  async function loadConfig() {
    try {
      currentConfig = await config.getConfig();
      applyConfigToUI();
    } catch (error) {
      console.error('加载配置失败:', error);
      currentConfig = { ...config.DEFAULT_CONFIG };
    }
  }

  function applyConfigToUI() {
    const themeMap = { 'light': 'light', 'dark': 'dark', 'blue': 'blue', 'green': 'light', 'purple': 'light' };
    const currentTheme = themeMap[currentConfig.theme] || 'light';
    
    document.querySelectorAll('.theme-option').forEach(opt => {
      opt.classList.toggle('active', opt.dataset.theme === currentTheme);
    });

    applyTheme(currentTheme);

    const layoutSelect = document.getElementById('layoutSelect');
    if (layoutSelect) layoutSelect.value = currentConfig.layout || 'classic';

    const fontSizeRange = document.getElementById('fontSizeRange');
    if (fontSizeRange) {
      fontSizeRange.value = currentConfig.fontSize || 16;
      updateRangeDisplay('fontSize');
    }

    const accentColorInput = document.getElementById('accentColorInput');
    if (accentColorInput) {
      accentColorInput.value = currentConfig.accentColor || '#0066ff';
      document.getElementById('accentColorValue').textContent = currentConfig.accentColor || '#0066ff';
    }

    const borderRadiusRange = document.getElementById('borderRadiusRange');
    if (borderRadiusRange) {
      borderRadiusRange.value = currentConfig.borderRadius || 16;
      updateRangeDisplay('borderRadius');
    }

    const showAvatarCheck = document.getElementById('showAvatarCheck');
    if (showAvatarCheck) showAvatarCheck.checked = currentConfig.showAvatar !== false;

    const showQuestionTitleCheck = document.getElementById('showQuestionTitleCheck');
    if (showQuestionTitleCheck) showQuestionTitleCheck.checked = currentConfig.showQuestionTitle !== false;

    const showLikesCheck = document.getElementById('showLikesCheck');
    if (showLikesCheck) showLikesCheck.checked = currentConfig.showLikes !== false;

    const showDateCheck = document.getElementById('showDateCheck');
    if (showDateCheck) showDateCheck.checked = currentConfig.showDate !== false;

    const customAuthorInput = document.getElementById('customAuthorInput');
    if (customAuthorInput) customAuthorInput.value = currentConfig.customAuthor || '';

    const customSignatureInput = document.getElementById('customSignatureInput');
    if (customSignatureInput) customSignatureInput.value = currentConfig.customSignature || '';

    const exportFormatSelect = document.getElementById('exportFormatSelect');
    if (exportFormatSelect) exportFormatSelect.value = currentConfig.exportFormat || 'png';

    const imageQualityRange = document.getElementById('imageQualityRange');
    if (imageQualityRange) {
      imageQualityRange.value = Math.round((currentConfig.imageQuality || 0.92) * 100);
      updateRangeDisplay('imageQuality');
    }

    const imageScaleSelect = document.getElementById('imageScaleSelect');
    if (imageScaleSelect) imageScaleSelect.value = currentConfig.imageScale || 2;

    const showWatermarkCheck = document.getElementById('showWatermarkCheck');
    if (showWatermarkCheck) showWatermarkCheck.checked = currentConfig.showWatermark !== false;

    const watermarkTextInput = document.getElementById('watermarkTextInput');
    if (watermarkTextInput) watermarkTextInput.value = currentConfig.watermarkText || '知乎回答卡片';

    updateCardFromConfig();
  }

  function applyTheme(themeKey) {
    const body = document.body;
    const cardContainer = document.getElementById('cardContainer');

    if (themeKey === 'dark') {
      body.classList.add('theme-dark');
      if (cardContainer) cardContainer.classList.add('theme-dark');
    } else {
      body.classList.remove('theme-dark');
      if (cardContainer) cardContainer.classList.remove('theme-dark');
    }

    if (cardContainer) {
      if (themeKey === 'blue') {
        cardContainer.style.background = 'linear-gradient(145deg, #ffffff 0%, #e6f7ff 50%, #ffffff 100%)';
      } else if (themeKey === 'dark') {
        cardContainer.style.background = 'linear-gradient(145deg, #2a2a2a 0%, #1f1f1f 50%, #2a2a2a 100%)';
      } else {
        cardContainer.style.background = 'linear-gradient(145deg, #ffffff 0%, #f8faff 50%, #ffffff 100%)';
      }
    }

    currentConfig.theme = themeKey;
  }

  function updateRangeDisplay(rangeId) {
    const input = document.getElementById(rangeId + 'Range');
    const valueEl = document.getElementById(rangeId + 'Value');
    
    if (!input || !valueEl) return;

    let value = parseFloat(input.value);
    
    if (rangeId === 'imageQuality') {
      valueEl.textContent = `${Math.round(value)}%`;
    } else if (rangeId === 'fontSize' || rangeId === 'borderRadius') {
      valueEl.textContent = `${Math.round(value)}px`;
    }
  }

  function updateCardFromConfig() {
    const cardContainer = document.getElementById('cardContainer');
    if (!cardContainer) return;

    config.applyConfigToCard(cardContainer, currentConfig);

    const layoutClass = 'layout-' + (currentConfig.layout || 'classic');
    cardContainer.className = cardContainer.className.replace(/layout-\w+/g, '');
    if (currentConfig.layout !== 'classic') {
      cardContainer.classList.add(layoutClass);
    }

    const watermark = document.getElementById('watermark');
    if (watermark) {
      if (currentConfig.showWatermark !== false) {
        watermark.classList.remove('hidden');
        watermark.textContent = currentConfig.watermarkText || '知乎回答卡片';
      } else {
        watermark.classList.add('hidden');
      }
    }

    const avatar = document.getElementById('avatar');
    const displayQuestionTitle = document.getElementById('displayQuestionTitle');
    const displayLikes = document.getElementById('displayLikes');
    const cardFooter = document.querySelector('.card-footer');

    if (avatar) {
      avatar.style.display = currentConfig.showAvatar !== false ? 'flex' : 'none';
    }
    if (displayQuestionTitle) {
      displayQuestionTitle.style.display = currentConfig.showQuestionTitle !== false ? 'block' : 'none';
    }
    if (cardFooter) {
      cardFooter.style.display = (currentConfig.showLikes !== false || currentConfig.showDate !== false) ? 'flex' : 'none';
    }

    const answerContent = document.getElementById('displayAnswerContent');
    if (answerContent) {
      answerContent.style.fontSize = (currentConfig.fontSize || 16) + 'px';
    }

    const signatureSection = document.getElementById('signatureSection');
    if (signatureSection && currentConfig.customSignature) {
      signatureSection.textContent = currentConfig.customSignature;
      signatureSection.classList.remove('hidden');
    } else if (signatureSection) {
      signatureSection.classList.add('hidden');
    }
  }

  async function loadContent() {
    showLoading('正在加载内容...');

    try {
      const urlContent = await loadFromUrlParams();
      if (urlContent) {
        currentContent = urlContent;
        showSuccess('内容已从 URL 参数加载');
        updateCardDisplay();
        return true;
      }

      if (isChromeExtension()) {
        const result = await loadFromChromeStorage();
        if (result.success) {
          if (result.singleContent) {
            currentContent = result.singleContent;
            showSuccess('内容已加载');
            updateCardDisplay();
            return true;
          }
          if (result.batchContents && result.batchContents.length > 0) {
            batchContents = result.batchContents;
            currentAnswerIndex = 0;
            currentContent = batchContents[0];
            showSuccess(`已加载 ${batchContents.length} 个回答`);
            showBatchSection();
            updateAnswerList();
            updateCardDisplay();
            return true;
          }
        }
      }

      showNoContent();
      return false;
    } catch (error) {
      console.error('加载内容失败:', error);
      showError('加载内容失败: ' + error.message);
      showNoContent();
      return false;
    }
  }

  function loadFromUrlParams() {
    return new Promise((resolve) => {
      try {
        const urlParams = new URLSearchParams(window.location.search);
        const dataParam = urlParams.get('data');
        
        if (dataParam) {
          const content = JSON.parse(decodeURIComponent(dataParam));
          resolve(content);
          return;
        }
        resolve(null);
      } catch (error) {
        console.error('从 URL 参数加载失败:', error);
        resolve(null);
      }
    });
  }

  function loadFromChromeStorage() {
    return new Promise((resolve) => {
      chrome.storage.local.get([STORAGE_KEY_SINGLE, STORAGE_KEY_BATCH, STORAGE_KEY_QUESTION], (result) => {
        resolve({
          success: true,
          singleContent: result[STORAGE_KEY_SINGLE] || null,
          batchContents: result[STORAGE_KEY_BATCH] || [],
          questionInfo: result[STORAGE_KEY_QUESTION] || null
        });
      });
    });
  }

  function showNoContent() {
    const noContentSection = document.getElementById('noContentSection');
    const cardWrapper = document.querySelector('.card-wrapper');
    const paginationSection = document.getElementById('paginationSection');
    const batchSection = document.getElementById('batchSection');

    if (noContentSection) noContentSection.classList.remove('hidden');
    if (cardWrapper) cardWrapper.classList.add('hidden');
    if (paginationSection) paginationSection.classList.add('hidden');
    if (batchSection) batchSection.classList.add('hidden');

    showError('暂无内容，请先使用扩展提取知乎回答');
  }

  function showBatchSection() {
    const batchSection = document.getElementById('batchSection');
    const batchControls = document.getElementById('batchControls');
    
    if (batchSection) batchSection.classList.remove('hidden');
    if (batchControls && batchContents.length > 1) batchControls.classList.remove('hidden');
  }

  function updateAnswerList() {
    const answerList = document.getElementById('answerList');
    if (!answerList) return;

    answerList.innerHTML = '';
    
    batchContents.forEach((content, index) => {
      const item = document.createElement('div');
      item.className = `answer-item ${index === currentAnswerIndex ? 'active' : ''}`;
      item.dataset.index = index;
      
      const author = content.authorName || '匿名用户';
      const likes = content.likeCount || '0';
      const preview = (content.answerPlainText || content.answerContent || '').substring(0, 50);
      
      item.innerHTML = `
        <div class="answer-item-title">${author} - ${likes} 赞同</div>
        <div class="answer-item-meta">${preview}...</div>
      `;
      
      item.addEventListener('click', () => {
        currentAnswerIndex = index;
        currentContent = batchContents[index];
        updateAnswerList();
        updateCardDisplay();
      });
      
      answerList.appendChild(item);
    });
  }

  function updateCardDisplay() {
    if (!currentContent) {
      showNoContent();
      return;
    }

    const noContentSection = document.getElementById('noContentSection');
    const cardWrapper = document.querySelector('.card-wrapper');
    
    if (noContentSection) noContentSection.classList.add('hidden');
    if (cardWrapper) cardWrapper.classList.remove('hidden');

    const questionTitle = document.getElementById('displayQuestionTitle');
    const authorName = document.getElementById('displayAuthorName');
    const authorDesc = document.getElementById('displayAuthorDesc');
    const answerContent = document.getElementById('displayAnswerContent');
    const likes = document.getElementById('displayLikes');
    const avatar = document.getElementById('avatar');

    const displayAuthorName = currentConfig.showCustomAuthor && currentConfig.customAuthor 
      ? currentConfig.customAuthor 
      : (currentContent.authorName || '知乎用户');

    if (questionTitle) {
      questionTitle.textContent = currentContent.questionTitle || '未找到问题标题';
    }
    if (authorName) {
      authorName.textContent = displayAuthorName;
    }
    if (authorDesc) {
      authorDesc.textContent = currentContent.authorDesc || '分享知识、经验和见解';
    }
    if (likes) {
      likes.textContent = `${currentContent.likeCount || '0'} 赞同`;
    }

    if (avatar) {
      if (currentContent.authorAvatar && currentConfig.showAvatar !== false) {
        avatar.innerHTML = `<img src="${currentContent.authorAvatar}" alt="头像" onerror="this.parentElement.textContent='${displayAuthorName.charAt(0)}'">`;
      } else {
        avatar.textContent = displayAuthorName.charAt(0) || '知';
      }
    }

    setupPagination();
    updateContentForPage();
    updateCardFromConfig();
  }

  function setupPagination() {
    const content = currentContent.answerHtml || currentContent.answerContent || '';
    const plainText = currentContent.answerPlainText || content;
    
    if (currentConfig.enablePagination !== false && plainText.length > (currentConfig.itemsPerPage || 800)) {
      const pageSize = currentConfig.itemsPerPage || 800;
      totalPages = Math.ceil(plainText.length / pageSize);
      currentPage = 1;
      
      const paginationSection = document.getElementById('paginationSection');
      if (paginationSection) paginationSection.classList.remove('hidden');
      
      updatePaginationControls();
    } else {
      totalPages = 1;
      currentPage = 1;
      
      const paginationSection = document.getElementById('paginationSection');
      if (paginationSection) paginationSection.classList.add('hidden');
    }
  }

  function updatePaginationControls() {
    const currentPageNum = document.getElementById('currentPageNum');
    const totalPagesNum = document.getElementById('totalPagesNum');
    const prevPageBtn = document.getElementById('prevPageBtn');
    const nextPageBtn = document.getElementById('nextPageBtn');

    if (currentPageNum) currentPageNum.textContent = currentPage;
    if (totalPagesNum) totalPagesNum.textContent = totalPages;
    if (prevPageBtn) prevPageBtn.disabled = currentPage <= 1;
    if (nextPageBtn) nextPageBtn.disabled = currentPage >= totalPages;
  }

  function updateContentForPage() {
    const answerContent = document.getElementById('displayAnswerContent');
    if (!answerContent) return;

    let content = currentContent.answerHtml || currentContent.answerContent || '';
    const plainText = currentContent.answerPlainText || content;
    
    if (totalPages > 1) {
      const pageSize = currentConfig.itemsPerPage || 800;
      const startIndex = (currentPage - 1) * pageSize;
      const endIndex = Math.min(startIndex + pageSize, plainText.length);
      
      if (currentContent.answerHtml) {
        const htmlStart = Math.floor(startIndex * (content.length / Math.max(plainText.length, 1)));
        const htmlEnd = Math.floor(endIndex * (content.length / Math.max(plainText.length, 1)));
        answerContent.innerHTML = content.substring(htmlStart, htmlEnd) + '...';
      } else {
        answerContent.textContent = plainText.substring(startIndex, endIndex) + '...';
      }
    } else {
      if (currentContent.answerHtml) {
        answerContent.innerHTML = currentContent.answerHtml;
      } else {
        answerContent.textContent = content;
      }
    }

    updatePaginationControls();
  }

  async function copyToClipboard(text, type) {
    try {
      await navigator.clipboard.writeText(text);
      showSuccess(`${type} 已复制到剪贴板`);
      return true;
    } catch (error) {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      
      showSuccess(`${type} 已复制到剪贴板`);
      return true;
    }
  }

  function getExportContent(format) {
    if (!currentContent) {
      showError('没有可导出的内容');
      return null;
    }

    const authorName = currentConfig.showCustomAuthor && currentConfig.customAuthor 
      ? currentConfig.customAuthor 
      : (currentContent.authorName || '知乎用户');

    switch (format) {
      case 'markdown':
        return currentContent.answerContent || currentContent.answerPlainText || '';
      
      case 'text':
        return `# ${currentContent.questionTitle || '知乎回答'}\n\n**作者:** ${authorName}\n**描述:** ${currentContent.authorDesc || ''}\n**赞同:** ${currentContent.likeCount || '0'}\n\n---\n\n${currentContent.answerPlainText || currentContent.answerContent || ''}`;
      
      case 'html':
        return generateFullHtml();
      
      default:
        return null;
    }
  }

  function generateFullHtml() {
    const cardContainer = document.getElementById('cardContainer');
    if (!cardContainer) return '';

    const styles = Array.from(document.styleSheets)
      .map(sheet => {
        try {
          return Array.from(sheet.cssRules || [])
            .map(rule => rule.cssText)
            .join('\n');
        } catch (e) {
          return '';
        }
      })
      .join('\n');

    const cardHtml = cardContainer.outerHTML;
    
    const authorName = currentConfig.showCustomAuthor && currentConfig.customAuthor 
      ? currentConfig.customAuthor 
      : (currentContent.authorName || '知乎用户');

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>知乎回答卡片 - ${currentContent.questionTitle || '未命名'}</title>
    <style>${styles}</style>
    <style>
        body {
            margin: 0;
            padding: 40px;
            display: flex;
            justify-content: center;
            align-items: center;
            min-height: 100vh;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        }
        .card-wrapper {
            padding: 32px;
        }
    </style>
</head>
<body>
    <div class="card-wrapper">
        ${cardHtml}
    </div>
    <p style="position: fixed; bottom: 20px; left: 50%; transform: translateX(-50%); color: rgba(255,255,255,0.7); font-size: 12px;">
        知乎回答卡片生成器 - ${new Date().toLocaleDateString()}
    </p>
</body>
</html>`;
  }

  async function saveAsHtml() {
    const html = generateFullHtml();
    if (!html) {
      showError('生成 HTML 失败');
      return;
    }

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    
    const a = document.createElement('a');
    a.href = url;
    a.download = `知乎回答卡片_${Date.now()}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    showSuccess('HTML 文件已保存');
  }

  async function captureCardAsImage(format = 'png') {
    const cardContainer = document.getElementById('cardContainer');
    if (!cardContainer) {
      showError('未找到卡片元素');
      return null;
    }

    if (typeof html2canvas === 'undefined') {
      showError('图片导出功能需要 html2canvas 库，正在尝试备用方案...');
      return null;
    }

    showLoading('正在生成图片...');

    try {
      const scale = currentConfig.imageScale || 2;
      const canvas = await html2canvas(cardContainer, {
        scale: scale,
        useCORS: true,
        allowTaint: false,
        logging: false,
        backgroundColor: null
      });

      const quality = (currentConfig.imageQuality || 0.92);
      const mimeType = format === 'jpg' ? 'image/jpeg' : 'image/png';
      
      const dataUrl = canvas.toDataURL(mimeType, quality);
      
      showSuccess('图片生成成功');
      return dataUrl;
    } catch (error) {
      console.error('生成图片失败:', error);
      showError('生成图片失败: ' + error.message);
      return null;
    }
  }

  async function saveAsImage(format = 'png') {
    const dataUrl = await captureCardAsImage(format);
    if (!dataUrl) {
      await saveAsHtml();
      return;
    }

    try {
      if (isChromeExtension()) {
        chrome.runtime.sendMessage({
          action: 'downloadFile',
          url: dataUrl,
          filename: `知乎回答卡片_${Date.now()}.${format}`,
          saveAs: true
        }, (response) => {
          if (response && response.success) {
            showSuccess('图片已保存');
          } else {
            fallbackSaveImage(dataUrl, format);
          }
        });
      } else {
        fallbackSaveImage(dataUrl, format);
      }
    } catch (error) {
      console.error('保存图片失败:', error);
      fallbackSaveImage(dataUrl, format);
    }
  }

  function fallbackSaveImage(dataUrl, format) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `知乎回答卡片_${Date.now()}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showSuccess('图片已保存');
  }

  async function exportBatch() {
    if (batchContents.length === 0) {
      showError('没有可批量导出的内容');
      return;
    }

    showLoading(`正在批量导出 ${batchContents.length} 个回答...`);

    for (let i = 0; i < batchContents.length; i++) {
      currentAnswerIndex = i;
      currentContent = batchContents[i];
      updateCardDisplay();
      
      await new Promise(r => setTimeout(r, 500));
      
      await saveAsImage('png');
      
      await new Promise(r => setTimeout(r, 300));
    }

    showSuccess(`已导出 ${batchContents.length} 个回答`);
  }

  async function saveConfigChanges() {
    try {
      currentConfig.layout = document.getElementById('layoutSelect')?.value || 'classic';
      currentConfig.fontSize = parseFloat(document.getElementById('fontSizeRange')?.value || 16);
      currentConfig.accentColor = document.getElementById('accentColorInput')?.value || '#0066ff';
      currentConfig.borderRadius = parseFloat(document.getElementById('borderRadiusRange')?.value || 16);
      currentConfig.showAvatar = document.getElementById('showAvatarCheck')?.checked !== false;
      currentConfig.showQuestionTitle = document.getElementById('showQuestionTitleCheck')?.checked !== false;
      currentConfig.showLikes = document.getElementById('showLikesCheck')?.checked !== false;
      currentConfig.showDate = document.getElementById('showDateCheck')?.checked !== false;
      currentConfig.customAuthor = document.getElementById('customAuthorInput')?.value || '';
      currentConfig.customSignature = document.getElementById('customSignatureInput')?.value || '';
      currentConfig.exportFormat = document.getElementById('exportFormatSelect')?.value || 'png';
      currentConfig.imageQuality = parseFloat(document.getElementById('imageQualityRange')?.value || 92) / 100;
      currentConfig.imageScale = parseFloat(document.getElementById('imageScaleSelect')?.value || 2);
      currentConfig.showWatermark = document.getElementById('showWatermarkCheck')?.checked !== false;
      currentConfig.watermarkText = document.getElementById('watermarkTextInput')?.value || '知乎回答卡片';

      await config.saveConfig(currentConfig);
      updateCardFromConfig();
      showSuccess('设置已保存');
    } catch (error) {
      console.error('保存设置失败:', error);
      showError('保存设置失败: ' + error.message);
    }
  }

  function setupEventListeners() {
    document.querySelectorAll('.theme-option').forEach(opt => {
      opt.addEventListener('click', () => {
        document.querySelectorAll('.theme-option').forEach(o => o.classList.remove('active'));
        opt.classList.add('active');
        applyTheme(opt.dataset.theme);
        updateCardFromConfig();
        saveConfigChanges();
      });
    });

    document.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        
        document.querySelectorAll('.tab-content').forEach(content => {
          content.classList.remove('active');
        });
        document.getElementById(tab.dataset.tab + '-tab')?.classList.add('active');
      });
    });

    const layoutSelect = document.getElementById('layoutSelect');
    if (layoutSelect) {
      layoutSelect.addEventListener('change', () => {
        currentConfig.layout = layoutSelect.value;
        updateCardFromConfig();
        saveConfigChanges();
      });
    }

    const fontSizeRange = document.getElementById('fontSizeRange');
    if (fontSizeRange) {
      fontSizeRange.addEventListener('input', () => {
        updateRangeDisplay('fontSize');
        currentConfig.fontSize = parseFloat(fontSizeRange.value);
        updateCardFromConfig();
      });
      fontSizeRange.addEventListener('change', saveConfigChanges);
    }

    const accentColorInput = document.getElementById('accentColorInput');
    if (accentColorInput) {
      accentColorInput.addEventListener('input', () => {
        document.getElementById('accentColorValue').textContent = accentColorInput.value;
        currentConfig.accentColor = accentColorInput.value;
        updateCardFromConfig();
      });
      accentColorInput.addEventListener('change', saveConfigChanges);
    }

    const borderRadiusRange = document.getElementById('borderRadiusRange');
    if (borderRadiusRange) {
      borderRadiusRange.addEventListener('input', () => {
        updateRangeDisplay('borderRadius');
        currentConfig.borderRadius = parseFloat(borderRadiusRange.value);
        updateCardFromConfig();
      });
      borderRadiusRange.addEventListener('change', saveConfigChanges);
    }

    const showAvatarCheck = document.getElementById('showAvatarCheck');
    if (showAvatarCheck) {
      showAvatarCheck.addEventListener('change', () => {
        currentConfig.showAvatar = showAvatarCheck.checked;
        updateCardFromConfig();
        saveConfigChanges();
      });
    }

    const showQuestionTitleCheck = document.getElementById('showQuestionTitleCheck');
    if (showQuestionTitleCheck) {
      showQuestionTitleCheck.addEventListener('change', () => {
        currentConfig.showQuestionTitle = showQuestionTitleCheck.checked;
        updateCardFromConfig();
        saveConfigChanges();
      });
    }

    const showLikesCheck = document.getElementById('showLikesCheck');
    if (showLikesCheck) {
      showLikesCheck.addEventListener('change', () => {
        currentConfig.showLikes = showLikesCheck.checked;
        updateCardFromConfig();
        saveConfigChanges();
      });
    }

    const showDateCheck = document.getElementById('showDateCheck');
    if (showDateCheck) {
      showDateCheck.addEventListener('change', () => {
        currentConfig.showDate = showDateCheck.checked;
        updateCardFromConfig();
        saveConfigChanges();
      });
    }

    const customAuthorInput = document.getElementById('customAuthorInput');
    if (customAuthorInput) {
      customAuthorInput.addEventListener('input', () => {
        currentConfig.customAuthor = customAuthorInput.value;
        if (currentConfig.showCustomAuthor) {
          updateCardDisplay();
        }
      });
      customAuthorInput.addEventListener('change', saveConfigChanges);
    }

    const customSignatureInput = document.getElementById('customSignatureInput');
    if (customSignatureInput) {
      customSignatureInput.addEventListener('input', () => {
        currentConfig.customSignature = customSignatureInput.value;
        updateCardFromConfig();
      });
      customSignatureInput.addEventListener('change', saveConfigChanges);
    }

    const exportFormatSelect = document.getElementById('exportFormatSelect');
    if (exportFormatSelect) {
      exportFormatSelect.addEventListener('change', () => {
        currentConfig.exportFormat = exportFormatSelect.value;
        saveConfigChanges();
      });
    }

    const imageQualityRange = document.getElementById('imageQualityRange');
    if (imageQualityRange) {
      imageQualityRange.addEventListener('input', () => {
        updateRangeDisplay('imageQuality');
        currentConfig.imageQuality = parseFloat(imageQualityRange.value) / 100;
      });
      imageQualityRange.addEventListener('change', saveConfigChanges);
    }

    const imageScaleSelect = document.getElementById('imageScaleSelect');
    if (imageScaleSelect) {
      imageScaleSelect.addEventListener('change', () => {
        currentConfig.imageScale = parseFloat(imageScaleSelect.value);
        saveConfigChanges();
      });
    }

    const showWatermarkCheck = document.getElementById('showWatermarkCheck');
    const watermarkTextGroup = document.getElementById('watermarkTextGroup');
    if (showWatermarkCheck) {
      showWatermarkCheck.addEventListener('change', () => {
        currentConfig.showWatermark = showWatermarkCheck.checked;
        if (watermarkTextGroup) {
          watermarkTextGroup.style.display = showWatermarkCheck.checked ? 'block' : 'none';
        }
        updateCardFromConfig();
        saveConfigChanges();
      });
    }

    const watermarkTextInput = document.getElementById('watermarkTextInput');
    if (watermarkTextInput) {
      watermarkTextInput.addEventListener('input', () => {
        currentConfig.watermarkText = watermarkTextInput.value;
        updateCardFromConfig();
      });
      watermarkTextInput.addEventListener('change', saveConfigChanges);
    }

    const prevPageBtn = document.getElementById('prevPageBtn');
    if (prevPageBtn) {
      prevPageBtn.addEventListener('click', () => {
        if (currentPage > 1) {
          currentPage--;
          updateContentForPage();
        }
      });
    }

    const nextPageBtn = document.getElementById('nextPageBtn');
    if (nextPageBtn) {
      nextPageBtn.addEventListener('click', () => {
        if (currentPage < totalPages) {
          currentPage++;
          updateContentForPage();
        }
      });
    }

    const copyHtmlBtn = document.getElementById('copyHtmlBtn');
    if (copyHtmlBtn) {
      copyHtmlBtn.addEventListener('click', () => {
        const content = getExportContent('html');
        if (content) copyToClipboard(content, 'HTML');
      });
    }

    const copyMarkdownBtn = document.getElementById('copyMarkdownBtn');
    if (copyMarkdownBtn) {
      copyMarkdownBtn.addEventListener('click', () => {
        const content = getExportContent('markdown');
        if (content) copyToClipboard(content, 'Markdown');
      });
    }

    const copyTextBtn = document.getElementById('copyTextBtn');
    if (copyTextBtn) {
      copyTextBtn.addEventListener('click', () => {
        const content = getExportContent('text');
        if (content) copyToClipboard(content, '纯文本');
      });
    }

    const openSettingsBtn = document.getElementById('openSettingsBtn');
    if (openSettingsBtn) {
      openSettingsBtn.addEventListener('click', () => {
        if (isChromeExtension()) {
          chrome.runtime.openOptionsPage();
        } else {
          showError('请在 Chrome 扩展中使用此功能');
        }
      });
    }

    const savePngBtn = document.getElementById('savePngBtn');
    if (savePngBtn) {
      savePngBtn.addEventListener('click', () => saveAsImage('png'));
    }

    const saveJpgBtn = document.getElementById('saveJpgBtn');
    if (saveJpgBtn) {
      saveJpgBtn.addEventListener('click', () => saveAsImage('jpg'));
    }

    const saveHtmlBtn = document.getElementById('saveHtmlBtn');
    if (saveHtmlBtn) {
      saveHtmlBtn.addEventListener('click', saveAsHtml);
    }

    const exportAllBtn = document.getElementById('exportAllBtn');
    if (exportAllBtn) {
      exportAllBtn.addEventListener('click', exportBatch);
    }

    const generateAllBtn = document.getElementById('generateAllBtn');
    if (generateAllBtn) {
      generateAllBtn.addEventListener('click', () => {
        showSuccess('批量生成功能将为每个回答生成独立卡片');
      });
    }
  }

  async function init() {
    setupGlobalErrorHandling();
    
    console.log('知乎回答卡片生成器初始化...');
    
    await loadConfig();
    setupEventListeners();
    await loadContent();
    
    console.log('初始化完成');
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
