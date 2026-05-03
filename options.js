(function() {
  'use strict';

  const config = window.ZhihuCardConfig;
  let currentConfig = { ...config.DEFAULT_CONFIG };

  async function init() {
    currentConfig = await config.getConfig();
    setupTabs();
    setupThemeOptions();
    setupFontFamilySelect();
    setupEventListeners();
    loadConfigToForm();
    applyTheme(currentConfig.theme);
  }

  function setupTabs() {
    const tabs = document.querySelectorAll('.tab');
    tabs.forEach(tab => {
      tab.addEventListener('click', () => {
        const targetTab = tab.dataset.tab;
        
        tabs.forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        
        document.querySelectorAll('.tab-content').forEach(content => {
          content.classList.remove('active');
        });
        document.getElementById(`${targetTab}-tab`).classList.add('active');
      });
    });
  }

  function setupThemeOptions() {
    const container = document.getElementById('themeOptions');
    if (!container) return;

    container.innerHTML = '';
    
    Object.entries(config.THEMES).forEach(([key, theme]) => {
      const option = document.createElement('div');
      option.className = 'theme-option';
      option.dataset.theme = key;
      
      const previewStyle = theme.bgCard.includes('gradient')
        ? `background: ${theme.bgCard};`
        : `background: ${theme.bgPrimary}; border: 1px solid ${theme.borderLight};`;
      
      option.innerHTML = `
        <div class="theme-preview" style="${previewStyle}"></div>
        <div class="theme-name">${theme.name}</div>
      `;
      
      option.addEventListener('click', () => selectTheme(key));
      container.appendChild(option);
    });
  }

  function setupFontFamilySelect() {
    const select = document.getElementById('fontFamily');
    if (!select) return;

    select.innerHTML = '';
    config.FONT_FAMILIES.forEach(font => {
      const option = document.createElement('option');
      option.value = font.value;
      option.textContent = font.label;
      select.appendChild(option);
    });
  }

  function selectTheme(themeKey) {
    document.querySelectorAll('.theme-option').forEach(option => {
      option.classList.toggle('active', option.dataset.theme === themeKey);
    });
    
    applyTheme(themeKey);
    currentConfig.theme = themeKey;
    
    const theme = config.THEMES[themeKey];
    if (theme) {
      const accentColorInput = document.getElementById('accentColor');
      if (accentColorInput) {
        accentColorInput.value = theme.accentColor;
        document.getElementById('accentColorValue').textContent = theme.accentColor;
      }
    }
  }

  function applyTheme(themeKey) {
    const isDark = themeKey === 'dark';
    
    if (isDark) {
      document.body.classList.add('theme-dark');
    } else {
      document.body.classList.remove('theme-dark');
    }
    
    const theme = config.THEMES[themeKey];
    if (theme) {
      document.documentElement.style.setProperty('--primary-color', theme.accentColor);
    }
  }

  function loadConfigToForm() {
    const cfg = currentConfig;
    
    selectTheme(cfg.theme);
    
    const fontFamilySelect = document.getElementById('fontFamily');
    if (fontFamilySelect) fontFamilySelect.value = cfg.fontFamily;
    
    const rangeInputs = [
      { id: 'fontSize', valueId: 'fontSizeValue', suffix: 'px' },
      { id: 'titleFontSize', valueId: 'titleFontSizeValue', suffix: 'px' },
      { id: 'authorFontSize', valueId: 'authorFontSizeValue', suffix: 'px' },
      { id: 'cardWidth', valueId: 'cardWidthValue', suffix: 'px' },
      { id: 'cardPadding', valueId: 'cardPaddingValue', suffix: 'px' },
      { id: 'borderRadius', valueId: 'borderRadiusValue', suffix: 'px' },
      { id: 'maxContentLength', valueId: 'maxContentLengthValue', suffix: ' 字符' },
      { id: 'itemsPerPage', valueId: 'itemsPerPageValue', suffix: ' 字符' },
      { id: 'imageQuality', valueId: 'imageQualityValue', suffix: '%' },
      { id: 'imageScale', valueId: 'imageScaleValue', suffix: 'x' },
      { id: 'watermarkOpacity', valueId: 'watermarkOpacityValue', suffix: '%' }
    ];

    rangeInputs.forEach(item => {
      const input = document.getElementById(item.id);
      const valueEl = document.getElementById(item.valueId);
      
      if (input && valueEl) {
        let value = cfg[item.id];
        if (item.id === 'watermarkOpacity') {
          value = Math.round(value * 100);
        }
        input.value = value;
        updateRangeDisplay(item.id, item.suffix);
      }
    });

    const accentColorInput = document.getElementById('accentColor');
    if (accentColorInput) {
      accentColorInput.value = cfg.accentColor;
      document.getElementById('accentColorValue').textContent = cfg.accentColor;
    }

    const layoutSelect = document.getElementById('layout');
    if (layoutSelect) layoutSelect.value = cfg.layout;

    const exportFormatSelect = document.getElementById('exportFormat');
    if (exportFormatSelect) exportFormatSelect.value = cfg.exportFormat;

    const checkboxInputs = [
      'showAvatar', 'showQuestionTitle', 'showLikes', 'showComments',
      'showDate', 'gradientEnabled', 'shadowEnabled', 'borderEnabled',
      'preserveImages', 'preserveFormatting', 'preserveTables',
      'preserveCode', 'preserveLinks', 'autoExtract',
      'enablePagination', 'showWatermark', 'showCustomAuthor', 'showSignature'
    ];

    checkboxInputs.forEach(id => {
      const input = document.getElementById(id);
      if (input) input.checked = cfg[id];
    });

    const textInputs = [
      { id: 'watermarkText', key: 'watermarkText' },
      { id: 'customAuthor', key: 'customAuthor' },
      { id: 'customSignature', key: 'customSignature' }
    ];

    textInputs.forEach(item => {
      const input = document.getElementById(item.id);
      if (input) input.value = cfg[item.key] || '';
    });
  }

  function updateRangeDisplay(inputId, suffix) {
    const input = document.getElementById(inputId);
    if (!input) return;
    
    const valueEl = document.querySelector(`#${inputId}Value`);
    if (!valueEl) return;

    let value = parseFloat(input.value);
    
    if (inputId === 'watermarkOpacity') {
      value = Math.round(value);
    } else if (inputId === 'imageScale') {
      valueEl.textContent = `${value}x ${value > 1 ? '(视网膜屏幕)' : ''}`;
      return;
    }

    valueEl.textContent = `${value}${suffix}`;
  }

  function collectFormConfig() {
    const cfg = { ...currentConfig };
    
    cfg.theme = document.querySelector('.theme-option.active')?.dataset.theme || 'light';
    cfg.fontFamily = document.getElementById('fontFamily')?.value || config.DEFAULT_CONFIG.fontFamily;
    cfg.accentColor = document.getElementById('accentColor')?.value || '#0066ff';
    cfg.layout = document.getElementById('layout')?.value || 'classic';
    cfg.exportFormat = document.getElementById('exportFormat')?.value || 'png';

    const rangeInputs = [
      'fontSize', 'titleFontSize', 'authorFontSize',
      'cardWidth', 'cardPadding', 'borderRadius',
      'maxContentLength', 'itemsPerPage',
      'imageQuality', 'imageScale'
    ];

    rangeInputs.forEach(id => {
      const input = document.getElementById(id);
      if (input) {
        cfg[id] = parseFloat(input.value);
      }
    });

    const watermarkOpacity = document.getElementById('watermarkOpacity');
    if (watermarkOpacity) {
      cfg.watermarkOpacity = parseInt(watermarkOpacity.value, 10) / 100;
    }

    const checkboxInputs = [
      'showAvatar', 'showQuestionTitle', 'showLikes', 'showComments',
      'showDate', 'gradientEnabled', 'shadowEnabled', 'borderEnabled',
      'preserveImages', 'preserveFormatting', 'preserveTables',
      'preserveCode', 'preserveLinks', 'autoExtract',
      'enablePagination', 'showWatermark', 'showCustomAuthor', 'showSignature'
    ];

    checkboxInputs.forEach(id => {
      const input = document.getElementById(id);
      if (input) cfg[id] = input.checked;
    });

    const textInputs = [
      { id: 'watermarkText', key: 'watermarkText' },
      { id: 'customAuthor', key: 'customAuthor' },
      { id: 'customSignature', key: 'customSignature' }
    ];

    textInputs.forEach(item => {
      const input = document.getElementById(item.id);
      if (input) cfg[item.key] = input.value;
    });

    return cfg;
  }

  function showToast(message, type = 'success') {
    const existing = document.querySelector('.toast');
    if (existing) existing.remove();

    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <span>${type === 'success' ? '✅' : '❌'}</span>
      <span>${message}</span>
    `;
    document.body.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s ease';
      setTimeout(() => toast.remove(), 300);
    }, 3000);
  }

  async function saveConfig() {
    try {
      const cfg = collectFormConfig();
      await config.saveConfig(cfg);
      currentConfig = cfg;
      showToast('设置已保存！', 'success');
      return true;
    } catch (error) {
      console.error('保存设置失败:', error);
      showToast('保存失败，请重试', 'error');
      return false;
    }
  }

  async function resetConfig() {
    try {
      const result = await config.resetConfig();
      currentConfig = result.config;
      loadConfigToForm();
      showToast('已恢复默认设置', 'success');
    } catch (error) {
      console.error('重置设置失败:', error);
      showToast('重置失败，请重试', 'error');
    }
  }

  function previewConfig() {
    const cfg = collectFormConfig();
    config.applyConfigToCard(document.querySelector('.preview-card'), cfg);
    showToast('预览已更新', 'success');
  }

  function setupEventListeners() {
    const rangeInputs = [
      'fontSize', 'titleFontSize', 'authorFontSize',
      'cardWidth', 'cardPadding', 'borderRadius',
      'maxContentLength', 'itemsPerPage',
      'imageQuality', 'imageScale', 'watermarkOpacity'
    ];

    rangeInputs.forEach(id => {
      const input = document.getElementById(id);
      if (input) {
        input.addEventListener('input', () => {
          let suffix = 'px';
          if (id === 'maxContentLength' || id === 'itemsPerPage') suffix = ' 字符';
          else if (id === 'imageQuality' || id === 'watermarkOpacity') suffix = '%';
          else if (id === 'imageScale') suffix = 'x';
          updateRangeDisplay(id, suffix);
        });
      }
    });

    const accentColorInput = document.getElementById('accentColor');
    if (accentColorInput) {
      accentColorInput.addEventListener('input', () => {
        document.getElementById('accentColorValue').textContent = accentColorInput.value;
        document.documentElement.style.setProperty('--primary-color', accentColorInput.value);
      });
    }

    const form = document.getElementById('configForm');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        await saveConfig();
      });
    }

    const resetBtn = document.getElementById('resetBtn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (confirm('确定要恢复默认设置吗？')) {
          resetConfig();
        }
      });
    }

    const previewBtn = document.getElementById('previewBtn');
    if (previewBtn) {
      previewBtn.addEventListener('click', previewConfig);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
