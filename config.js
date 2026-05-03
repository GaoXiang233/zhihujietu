(function() {
  'use strict';

  const THEMES = {
    light: {
      name: '浅色主题',
      bgPrimary: '#ffffff',
      bgSecondary: '#f8f9fa',
      bgCard: 'linear-gradient(145deg, #ffffff 0%, #f8faff 50%, #ffffff 100%)',
      textPrimary: '#1a1a1a',
      textSecondary: '#646464',
      textTertiary: '#8c8c8c',
      borderLight: '#e8e8e8',
      borderMedium: '#d9d9d9',
      accentColor: '#0066ff',
      shadow: '0 4px 24px rgba(0, 0, 0, 0.08)'
    },
    dark: {
      name: '深色主题',
      bgPrimary: '#1a1a1a',
      bgSecondary: '#2a2a2a',
      bgCard: 'linear-gradient(145deg, #2a2a2a 0%, #1f1f1f 50%, #2a2a2a 100%)',
      textPrimary: '#ffffff',
      textSecondary: '#b3b3b3',
      textTertiary: '#8c8c8c',
      borderLight: '#333333',
      borderMedium: '#404040',
      accentColor: '#1890ff',
      shadow: '0 4px 24px rgba(0, 0, 0, 0.4)'
    },
    blue: {
      name: '知乎蓝主题',
      bgPrimary: '#e6f7ff',
      bgSecondary: '#bae7ff',
      bgCard: 'linear-gradient(145deg, #ffffff 0%, #e6f7ff 50%, #ffffff 100%)',
      textPrimary: '#0050b3',
      textSecondary: '#096dd9',
      textTertiary: '#40a9ff',
      borderLight: '#91d5ff',
      borderMedium: '#69c0ff',
      accentColor: '#0066ff',
      shadow: '0 4px 24px rgba(0, 102, 255, 0.15)'
    },
    green: {
      name: '清新绿主题',
      bgPrimary: '#f6ffed',
      bgSecondary: '#d9f7be',
      bgCard: 'linear-gradient(145deg, #ffffff 0%, #f6ffed 50%, #ffffff 100%)',
      textPrimary: '#237804',
      textSecondary: '#389e0d',
      textTertiary: '#52c41a',
      borderLight: '#b7eb8f',
      borderMedium: '#95de64',
      accentColor: '#52c41a',
      shadow: '0 4px 24px rgba(82, 196, 26, 0.15)'
    },
    purple: {
      name: '优雅紫主题',
      bgPrimary: '#f9f0ff',
      bgSecondary: '#efdbff',
      bgCard: 'linear-gradient(145deg, #ffffff 0%, #f9f0ff 50%, #ffffff 100%)',
      textPrimary: '#531dab',
      textSecondary: '#722ed1',
      textTertiary: '#9254de',
      borderLight: '#d3adf7',
      borderMedium: '#b37feb',
      accentColor: '#722ed1',
      shadow: '0 4px 24px rgba(114, 46, 209, 0.15)'
    }
  };

  const FONT_FAMILIES = [
    { value: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif', label: '系统默认' },
    { value: '"PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif', label: 'PingFang SC' },
    { value: '"Microsoft YaHei", "微软雅黑", sans-serif', label: '微软雅黑' },
    { value: '"STHeiti", "华文黑体", sans-serif', label: '华文黑体' },
    { value: '"Songti SC", "宋体", serif', label: '宋体' },
    { value: '"KaiTi", "楷体", serif', label: '楷体' },
    { value: '"Arial", sans-serif', label: 'Arial' },
    { value: '"Georgia", serif', label: 'Georgia' },
    { value: '"Times New Roman", serif', label: 'Times New Roman' },
    { value: '"Courier New", monospace', label: 'Courier New' }
  ];

  const LAYOUTS = {
    classic: {
      name: '经典布局',
      description: '标题在上，内容居中，作者信息在下',
      cssClass: 'layout-classic'
    },
    compact: {
      name: '紧凑布局',
      description: '更紧凑的间距，适合短内容',
      cssClass: 'layout-compact'
    },
    modern: {
      name: '现代布局',
      description: '作者头像在上，大标题居中',
      cssClass: 'layout-modern'
    },
    minimal: {
      name: '极简布局',
      description: '去除装饰元素，专注内容本身',
      cssClass: 'layout-minimal'
    }
  };

  const DEFAULT_CONFIG = {
    theme: 'light',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif',
    fontSize: 16,
    titleFontSize: 18,
    authorFontSize: 14,
    primaryColor: '#0066ff',
    backgroundColor: '#ffffff',
    textColor: '#1a1a1a',
    cardStyle: 'modern',
    layout: 'classic',
    showWatermark: true,
    watermarkText: '知乎回答卡片',
    watermarkOpacity: 0.1,
    customAuthor: '',
    showCustomAuthor: false,
    customSignature: '',
    showSignature: false,
    exportFormat: 'png',
    imageQuality: 0.92,
    imageScale: 2,
    autoExtract: false,
    preserveImages: true,
    preserveFormatting: true,
    preserveTables: true,
    preserveCode: true,
    preserveLinks: true,
    maxContentLength: 10000,
    enablePagination: true,
    itemsPerPage: 800,
    showAvatar: true,
    showLikes: true,
    showComments: true,
    showDate: true,
    showQuestionTitle: true,
    cardWidth: 480,
    cardPadding: 32,
    borderRadius: 16,
    accentColor: '#0066ff',
    gradientEnabled: true,
    shadowEnabled: true,
    borderEnabled: true,
    debugMode: false,
    lastUpdated: null
  };

  function getStorageKey() {
    return 'zhihuCardConfig_v2';
  }

  async function getConfig() {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get([getStorageKey()], (result) => {
          const savedConfig = result[getStorageKey()] || {};
          const config = deepMerge({}, DEFAULT_CONFIG, savedConfig);
          resolve(config);
        });
      } else {
        const saved = localStorage.getItem(getStorageKey());
        const savedConfig = saved ? safeJsonParse(saved, {}) : {};
        const config = deepMerge({}, DEFAULT_CONFIG, savedConfig);
        resolve(config);
      }
    });
  }

  async function saveConfig(config) {
    return new Promise((resolve) => {
      const configToSave = { ...config, lastUpdated: Date.now() };
      
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        const storageData = {};
        storageData[getStorageKey()] = configToSave;
        chrome.storage.local.set(storageData, () => {
          resolve({ success: true });
        });
      } else {
        localStorage.setItem(getStorageKey(), JSON.stringify(configToSave));
        resolve({ success: true });
      }
    });
  }

  async function resetConfig() {
    return new Promise((resolve) => {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.remove([getStorageKey()], () => {
          resolve({ success: true, config: { ...DEFAULT_CONFIG } });
        });
      } else {
        localStorage.removeItem(getStorageKey());
        resolve({ success: true, config: { ...DEFAULT_CONFIG } });
      }
    });
  }

  function deepMerge(target, ...sources) {
    if (!sources.length) return target;
    const source = sources.shift();

    if (isObject(target) && isObject(source)) {
      for (const key in source) {
        if (isObject(source[key])) {
          if (!target[key]) Object.assign(target, { [key]: {} });
          deepMerge(target[key], source[key]);
        } else {
          Object.assign(target, { [key]: source[key] });
        }
      }
    }

    return deepMerge(target, ...sources);
  }

  function isObject(item) {
    return (item && typeof item === 'object' && !Array.isArray(item));
  }

  function safeJsonParse(str, fallback = null) {
    try {
      return JSON.parse(str);
    } catch (e) {
      return fallback;
    }
  }

  function getThemeColors(themeName) {
    return THEMES[themeName] || THEMES.light;
  }

  function getFontFamily(fontValue) {
    const found = FONT_FAMILIES.find(f => f.value === fontValue);
    return found ? found.label : '系统默认';
  }

  function getLayout(layoutName) {
    return LAYOUTS[layoutName] || LAYOUTS.classic;
  }

  function applyThemeToRoot(themeName, customColors = {}) {
    const theme = THEMES[themeName] || THEMES.light;
    const root = document.documentElement;
    
    const colors = { ...theme, ...customColors };
    
    root.style.setProperty('--bg-primary', colors.bgPrimary);
    root.style.setProperty('--bg-secondary', colors.bgSecondary);
    root.style.setProperty('--text-primary', colors.textPrimary);
    root.style.setProperty('--text-secondary', colors.textSecondary);
    root.style.setProperty('--text-tertiary', colors.textTertiary);
    root.style.setProperty('--border-light', colors.borderLight);
    root.style.setProperty('--border-medium', colors.borderMedium);
    root.style.setProperty('--accent-color', colors.accentColor);
    
    return colors;
  }

  function applyFontFamilyToRoot(fontValue) {
    const root = document.documentElement;
    root.style.setProperty('--font-family', fontValue);
    document.body.style.fontFamily = fontValue;
  }

  function applyConfigToCard(cardElement, config) {
    if (!cardElement) return;
    
    const theme = THEMES[config.theme] || THEMES.light;
    
    cardElement.style.setProperty('--accent-color', config.accentColor || theme.accentColor);
    cardElement.style.setProperty('--card-width', `${config.cardWidth || 480}px`);
    cardElement.style.setProperty('--card-padding', `${config.cardPadding || 32}px`);
    cardElement.style.setProperty('--border-radius', `${config.borderRadius || 16}px`);
    cardElement.style.setProperty('--font-size', `${config.fontSize || 16}px`);
    cardElement.style.setProperty('--title-font-size', `${config.titleFontSize || 18}px`);
    cardElement.style.setProperty('--author-font-size', `${config.authorFontSize || 14}px`);
    
    if (!config.gradientEnabled) {
      cardElement.style.background = theme.bgPrimary;
    }
    
    if (!config.shadowEnabled) {
      cardElement.style.boxShadow = 'none';
    }
    
    if (!config.borderEnabled) {
      cardElement.style.border = 'none';
    }
    
    if (config.theme === 'dark') {
      cardElement.classList.add('theme-dark');
    } else {
      cardElement.classList.remove('theme-dark');
    }
  }

  const ZhihuCardConfig = {
    THEMES,
    FONT_FAMILIES,
    LAYOUTS,
    DEFAULT_CONFIG,
    getConfig,
    saveConfig,
    resetConfig,
    getThemeColors,
    getFontFamily,
    getLayout,
    applyThemeToRoot,
    applyFontFamilyToRoot,
    applyConfigToCard,
    safeJsonParse,
    deepMerge
  };

  if (typeof window !== 'undefined') {
    window.ZhihuCardConfig = ZhihuCardConfig;
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = ZhihuCardConfig;
  }

})();
