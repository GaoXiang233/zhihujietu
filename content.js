(function() {
  'use strict';

  const MODULE_NAME = 'ContentScript';
  const Utils = typeof ZhihuExtractorUtils !== 'undefined' 
    ? ZhihuExtractorUtils 
    : {
        safeQuerySelector: (s, c = document) => { try { return c.querySelector(s); } catch { return null; } },
        safeQuerySelectorAll: (s, c = document) => { try { return Array.from(c.querySelectorAll(s)); } catch { return []; } },
        safeGetText: (el, sel, fb = '') => { if (!el) return fb; try { const e = sel ? el.querySelector(sel) : el; return e?.textContent?.trim() || fb; } catch { return fb; } },
        safeGetAttribute: (el, attr, fb = '') => { if (!el) return fb; try { return el.getAttribute(attr) || fb; } catch { return fb; } },
        sleep: (ms) => new Promise(r => setTimeout(r, ms)),
        showToast: (msg, d = 2000) => {
          const toast = document.createElement('div');
          toast.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:9999999;background:rgba(0,0,0,0.85);color:#fff;padding:12px 24px;border-radius:8px;font-size:14px;';
          toast.textContent = msg;
          document.body.appendChild(toast);
          setTimeout(() => toast.remove(), d);
        },
        generateId: () => Date.now().toString(36) + Math.random().toString(36).substr(2),
        setupGlobalErrorHandling: () => ({ handle: (e) => console.error('[ContentScript]', e) })
      };

  const errorHandler = Utils.setupGlobalErrorHandling ? Utils.setupGlobalErrorHandling(MODULE_NAME) : { handle: (e) => console.error('[ContentScript]', e) };

  const ALLOWED_TAGS = [
    'p', 'br', 'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'del', 'ins',
    'blockquote', 'ol', 'ul', 'li', 
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'a', 'img', 'figure', 'figcaption',
    'code', 'pre', 'kbd', 'samp',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
    'hr', 'div', 'span', 'sup', 'sub'
  ];

  const PRESERVE_ATTRIBUTES = {
    'img': ['src', 'alt', 'title', 'width', 'height'],
    'a': ['href', 'title', 'data-href'],
    'td': ['colspan', 'rowspan', 'align', 'valign'],
    'th': ['colspan', 'rowspan', 'align', 'valign'],
    'table': ['border', 'cellpadding', 'cellspacing'],
    'code': ['class'],
    'pre': ['class']
  };

  const ZhihuContentExtractor = {
    config: {
      maxContentLength: 10000,
      preserveImages: true,
      preserveFormatting: true,
      preserveTables: true,
      preserveCode: true,
      preserveLinks: true,
      enablePagination: true,
      itemsPerPage: 800
    },

    async init() {
      console.log(`[${MODULE_NAME}] 知乎内容提取器已初始化`);
      this.setupMessageListener();
      this.injectFloatButton();
      this.injectInlineButtons();
    },

    setupMessageListener() {
      chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        try {
          this.handleMessage(request, sender, sendResponse);
        } catch (error) {
          errorHandler.handle(error, { action: request?.action });
          sendResponse({ 
            error: true, 
            message: error.message 
          });
        }
        return true;
      });
    },

    handleMessage(request, sender, sendResponse) {
      const { action } = request;

      switch (action) {
        case 'extractContent':
          this.extractSingleAnswer().then(result => {
            sendResponse(result);
          }).catch(error => {
            errorHandler.handle(error, { action: 'extractContent' });
            sendResponse(this.createErrorResponse(error));
          });
          break;

        case 'extractAllAnswers':
          this.extractAllAnswers().then(result => {
            sendResponse(result);
          }).catch(error => {
            errorHandler.handle(error, { action: 'extractAllAnswers' });
            sendResponse(this.createErrorResponse(error, true));
          });
          break;

        case 'checkPage':
          const result = this.checkPageType();
          sendResponse(result);
          break;

        case 'getConfig':
          sendResponse({ success: true, config: this.config });
          break;

        case 'updateConfig':
          if (request.config) {
            this.config = { ...this.config, ...request.config };
          }
          sendResponse({ success: true });
          break;

        case 'ping':
          sendResponse({ pong: true, timestamp: Date.now() });
          break;

        default:
          sendResponse({ error: true, message: `未知操作: ${action}` });
      }
    },

    checkPageType() {
      const url = window.location.href;
      const isQuestionPage = /zhihu\.com\/question\/\d+/.test(url);
      const isAnswerPage = /zhihu\.com\/(question\/.*\/answer\/|answer\/)/.test(url);
      const isArticlePage = /zhuanlan\.zhihu\.com\/p\/\d+/.test(url);

      return {
        isZhihuPage: isQuestionPage || isAnswerPage || isArticlePage,
        isQuestionPage,
        isAnswerPage,
        isArticlePage,
        url
      };
    },

    async extractSingleAnswer() {
      Utils.showToast('正在提取内容...', 2000);

      try {
        const pageInfo = this.checkPageType();
        
        if (!pageInfo.isZhihuPage) {
          Utils.showToast('请在知乎页面使用', 3000);
          return this.createErrorResponse(new Error('非知乎页面'));
        }

        let content;
        
        if (pageInfo.isArticlePage) {
          content = await this.extractArticle();
        } else {
          content = await this.extractAnswer();
        }

        if (content && !content.error) {
          Utils.showToast('提取成功！', 2000);
          return content;
        } else {
          Utils.showToast(content?.message || '提取失败', 3000);
          return content || this.createErrorResponse(new Error('提取失败'));
        }
      } catch (error) {
        errorHandler.handle(error, { method: 'extractSingleAnswer' });
        Utils.showToast('提取失败: ' + error.message, 3000);
        return this.createErrorResponse(error);
      }
    },

    async extractAnswer() {
      const questionTitle = this.extractQuestionTitle();
      const authorInfo = this.extractAuthorInfo();
      const contentData = this.extractRichContent();
      const stats = this.extractStats();
      const answerId = this.extractAnswerId();

      return {
        id: answerId || Utils.generateId(),
        type: 'answer',
        questionTitle,
        authorName: authorInfo.name,
        authorDesc: authorInfo.desc,
        authorAvatar: authorInfo.avatar,
        answerContent: contentData.markdown,
        answerHtml: contentData.html,
        answerPlainText: contentData.plainText,
        images: contentData.images,
        tables: contentData.tables,
        codeBlocks: contentData.codeBlocks,
        likeCount: stats.likes,
        commentCount: stats.comments,
        url: window.location.href,
        extractTime: new Date().toISOString(),
        pagination: contentData.pagination
      };
    },

    async extractArticle() {
      const title = this.extractArticleTitle();
      const authorInfo = this.extractAuthorInfo();
      const contentData = this.extractArticleContent();
      const stats = this.extractArticleStats();

      return {
        id: this.extractArticleId() || Utils.generateId(),
        type: 'article',
        questionTitle: title,
        authorName: authorInfo.name,
        authorDesc: authorInfo.desc,
        authorAvatar: authorInfo.avatar,
        answerContent: contentData.markdown,
        answerHtml: contentData.html,
        answerPlainText: contentData.plainText,
        images: contentData.images,
        tables: contentData.tables,
        codeBlocks: contentData.codeBlocks,
        likeCount: stats.likes,
        commentCount: stats.comments,
        url: window.location.href,
        extractTime: new Date().toISOString(),
        pagination: contentData.pagination
      };
    },

    extractQuestionTitle() {
      const selectors = [
        'h1.QuestionHeader-title',
        '.QuestionHeader-main .QuestionHeader-title',
        'h1.QuestionRichText',
        'h1'
      ];

      for (const selector of selectors) {
        const el = Utils.safeQuerySelector(selector);
        if (el) {
          const text = Utils.safeGetText(el);
          if (text && text.length > 0) {
            return text;
          }
        }
      }
      return '未找到问题标题';
    },

    extractArticleTitle() {
      const selectors = [
        '.Post-Title',
        'h1.Post-Title',
        '.title',
        'h1'
      ];

      for (const selector of selectors) {
        const el = Utils.safeQuerySelector(selector);
        if (el) {
          const text = Utils.safeGetText(el);
          if (text && text.length > 0) {
            return text;
          }
        }
      }
      return '未找到文章标题';
    },

    extractAuthorInfo() {
      const result = {
        name: '匿名用户',
        desc: '知乎用户',
        avatar: null
      };

      const nameSelectors = [
        '.AuthorInfo-name a',
        '.AuthorInfo-name',
        '.UserLink-link',
        '.Post-Author .UserLink-link',
        '.AuthorInfo-name .UserLink-link'
      ];

      for (const selector of nameSelectors) {
        const el = Utils.safeQuerySelector(selector);
        if (el) {
          const text = Utils.safeGetText(el);
          if (text && text.length > 0) {
            result.name = text;
            break;
          }
        }
      }

      const descSelectors = [
        '.AuthorInfo-detail',
        '.AuthorInfo-badge',
        '.Post-AuthorInfo .AuthorInfo-badgeText'
      ];

      for (const selector of descSelectors) {
        const el = Utils.safeQuerySelector(selector);
        if (el) {
          const text = Utils.safeGetText(el);
          if (text && text.length > 0) {
            result.desc = text;
            break;
          }
        }
      }

      const avatarSelectors = [
        '.Avatar.AuthorInfo-avatar',
        '.Avatar',
        '.AuthorInfo-avatar img',
        '.UserLink-avatar img'
      ];

      for (const selector of avatarSelectors) {
        const el = Utils.safeQuerySelector(selector);
        if (el) {
          const src = Utils.safeGetAttribute(el, 'src') || Utils.safeGetAttribute(el, 'data-src');
          if (src && src.startsWith('http')) {
            result.avatar = src;
            break;
          }
        }
      }

      return result;
    },

    extractRichContent() {
      const result = {
        html: '',
        markdown: '',
        plainText: '',
        images: [],
        tables: [],
        codeBlocks: [],
        pagination: null
      };

      const contentSelectors = [
        '.RichContent-inner',
        '.RichText',
        '.Post-RichText',
        '.AnswerItem-richContent',
        '.RichContent-inner .RichText'
      ];

      let contentElement = null;
      for (const selector of contentSelectors) {
        contentElement = Utils.safeQuerySelector(selector);
        if (contentElement) break;
      }

      if (!contentElement) {
        return result;
      }

      const clonedElement = contentElement.cloneNode(true);
      result.html = this.processHtmlContent(clonedElement, result);
      result.markdown = this.htmlToMarkdown(result.html);
      result.plainText = this.stripHtml(result.html);

      if (this.config.enablePagination && result.plainText.length > this.config.itemsPerPage) {
        result.pagination = this.createPagination(result.markdown, result.html, this.config.itemsPerPage);
      }

      if (result.plainText.length > this.config.maxContentLength) {
        result.markdown = result.markdown.substring(0, this.config.maxContentLength) + '...';
        result.plainText = result.plainText.substring(0, this.config.maxContentLength) + '...';
      }

      return result;
    },

    extractArticleContent() {
      const result = {
        html: '',
        markdown: '',
        plainText: '',
        images: [],
        tables: [],
        codeBlocks: [],
        pagination: null
      };

      const contentSelectors = [
        '.Post-RichTextContainer .RichText',
        '.RichContent-inner',
        '.RichText',
        '.Post-content'
      ];

      let contentElement = null;
      for (const selector of contentSelectors) {
        contentElement = Utils.safeQuerySelector(selector);
        if (contentElement) break;
      }

      if (!contentElement) {
        return result;
      }

      const clonedElement = contentElement.cloneNode(true);
      result.html = this.processHtmlContent(clonedElement, result);
      result.markdown = this.htmlToMarkdown(result.html);
      result.plainText = this.stripHtml(result.html);

      if (this.config.enablePagination && result.plainText.length > this.config.itemsPerPage) {
        result.pagination = this.createPagination(result.markdown, result.html, this.config.itemsPerPage);
      }

      return result;
    },

    processHtmlContent(element, result) {
      if (!element) return '';

      const allElements = Utils.safeQuerySelectorAll('*', element);
      
      for (let i = allElements.length - 1; i >= 0; i--) {
        const el = allElements[i];
        const tagName = el.tagName?.toLowerCase();

        if (!ALLOWED_TAGS.includes(tagName)) {
          el.replaceWith(...el.childNodes);
          continue;
        }

        this.processElementByTag(el, tagName, result);

        this.cleanElementAttributes(el, tagName);
      }

      return element.innerHTML;
    },

    processElementByTag(el, tagName, result) {
      switch (tagName) {
        case 'img':
          if (this.config.preserveImages) {
            this.processImage(el, result.images);
          } else {
            const alt = Utils.safeGetAttribute(el, 'alt') || '图片';
            el.replaceWith(document.createTextNode(`[${alt}]`));
          }
          break;

        case 'figure':
          if (this.config.preserveImages) {
            const figImg = Utils.safeQuerySelector('img', el);
            if (figImg) {
              this.processImage(figImg, result.images);
            }
          }
          break;

        case 'a':
          if (this.config.preserveLinks) {
            const href = Utils.safeGetAttribute(el, 'href');
            if (href) {
              el.setAttribute('data-href', href);
            }
          } else {
            el.replaceWith(...el.childNodes);
          }
          break;

        case 'table':
          if (this.config.preserveTables) {
            result.tables.push({
              html: el.outerHTML,
              index: result.tables.length
            });
          } else {
            const rows = Utils.safeQuerySelectorAll('tr', el);
            const tableText = rows.map(row => {
              const cells = Utils.safeQuerySelectorAll('th, td', row);
              return cells.map(cell => Utils.safeGetText(cell)).join('\t');
            }).join('\n');
            el.replaceWith(document.createTextNode(`\n${tableText}\n`));
          }
          break;

        case 'pre':
        case 'code':
          if (!this.config.preserveCode) {
            const codeText = Utils.safeGetText(el);
            el.replaceWith(document.createTextNode(codeText));
          } else {
            const codeBlock = {
              type: tagName,
              text: Utils.safeGetText(el),
              html: el.outerHTML
            };
            result.codeBlocks.push(codeBlock);
          }
          break;

        case 'strong':
        case 'b':
          if (!this.config.preserveFormatting) {
            el.replaceWith(...el.childNodes);
          }
          break;

        case 'em':
        case 'i':
        case 'u':
        case 's':
        case 'mark':
        case 'del':
        case 'ins':
          if (!this.config.preserveFormatting) {
            el.replaceWith(...el.childNodes);
          }
          break;
      }
    },

    processImage(imgElement, images) {
      let src = Utils.safeGetAttribute(imgElement, 'data-original') 
        || Utils.safeGetAttribute(imgElement, 'data-src') 
        || Utils.safeGetAttribute(imgElement, 'src');

      if (!src || src.startsWith('data:')) {
        const alt = Utils.safeGetAttribute(imgElement, 'alt') || '图片';
        imgElement.replaceWith(document.createTextNode(`[${alt}]`));
        return;
      }

      if (src.startsWith('//')) {
        src = 'https:' + src;
      }

      imgElement.setAttribute('src', src);
      imgElement.setAttribute('loading', 'lazy');

      const alt = Utils.safeGetAttribute(imgElement, 'alt') || '';
      const rawWidth = Utils.safeGetAttribute(imgElement, 'data-rawwidth') || Utils.safeGetAttribute(imgElement, 'width');
      const rawHeight = Utils.safeGetAttribute(imgElement, 'data-rawheight') || Utils.safeGetAttribute(imgElement, 'height');
      const title = Utils.safeGetAttribute(imgElement, 'title') || '';

      const imageInfo = {
        src,
        alt,
        title,
        width: rawWidth ? parseInt(rawWidth, 10) : null,
        height: rawHeight ? parseInt(rawHeight, 10) : null
      };

      images.push(imageInfo);
    },

    cleanElementAttributes(el, tagName) {
      const allowedAttrs = PRESERVE_ATTRIBUTES[tagName] || [];
      const attrs = Array.from(el.attributes);
      
      for (const attr of attrs) {
        if (!allowedAttrs.includes(attr.name) && 
            !attr.name.startsWith('data-') &&
            attr.name !== 'style') {
          el.removeAttribute(attr.name);
        }
      }

      el.removeAttribute('style');
      el.removeAttribute('class');
      el.removeAttribute('id');
    },

    htmlToMarkdown(html) {
      if (!html) return '';

      let md = html;

      md = md.replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '# $1\n\n');
      md = md.replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '## $1\n\n');
      md = md.replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '### $1\n\n');
      md = md.replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, '#### $1\n\n');
      md = md.replace(/<h5[^>]*>([\s\S]*?)<\/h5>/gi, '##### $1\n\n');
      md = md.replace(/<h6[^>]*>([\s\S]*?)<\/h6>/gi, '###### $1\n\n');

      md = md.replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**');
      md = md.replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**');
      md = md.replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '*$1*');
      md = md.replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '*$1*');
      md = md.replace(/<s[^>]*>([\s\S]*?)<\/s>/gi, '~~$1~~');
      md = md.replace(/<del[^>]*>([\s\S]*?)<\/del>/gi, '~~$1~~');
      md = md.replace(/<u[^>]*>([\s\S]*?)<\/u>/gi, '__$1__');
      md = md.replace(/<ins[^>]*>([\s\S]*?)<\/ins>/gi, '__$1__');
      md = md.replace(/<mark[^>]*>([\s\S]*?)<\/mark>/gi, '==$1==');

      md = md.replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (match, content) => {
        return content.split('\n').map(line => line.trim() ? '> ' + line : '>').join('\n') + '\n\n';
      });

      md = md.replace(/<a[^>]*data-href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)');
      md = md.replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)');

      md = md.replace(/<img[^>]*src="([^"]*)"[^>]*alt="([^"]*)"[^>]*>/gi, '![$2]($1)');
      md = md.replace(/<img[^>]*src="([^"]*)"[^>]*>/gi, '![图片]($1)');

      md = md.replace(/<ul[^>]*>([\s\S]*?)<\/ul>/gi, (match, content) => {
        const items = content.match(/<li[^>]*>([\s\S]*?)<\/li>/gi) || [];
        return items.map(item => {
          const text = item.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '$1').trim();
          return `- ${text}\n`;
        }).join('') + '\n';
      });

      md = md.replace(/<ol[^>]*>([\s\S]*?)<\/ol>/gi, (match, content) => {
        const items = content.match(/<li[^>]*>([\s\S]*?)<\/li>/gi) || [];
        let index = 1;
        return items.map(item => {
          const text = item.replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '$1').trim();
          return `${index++}. ${text}\n`;
        }).join('') + '\n';
      });

      md = md.replace(/<pre[^>]*><code[^>]*>([\s\S]*?)<\/code><\/pre>/gi, '```\n$1\n```\n\n');
      md = md.replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, '```\n$1\n```\n\n');
      md = md.replace(/<code[^>]*>([^<\n]*?)<\/code>/gi, '`$1`');

      md = md.replace(/<sup[^>]*>([\s\S]*?)<\/sup>/gi, '^$1^');
      md = md.replace(/<sub[^>]*>([\s\S]*?)<\/sub>/gi, '~$1~');

      md = md.replace(/<hr\s*\/?>/gi, '\n---\n\n');

      md = md.replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, '$1\n\n');
      md = md.replace(/<br\s*\/?>/gi, '\n');

      md = md.replace(/<div[^>]*>([\s\S]*?)<\/div>/gi, '$1\n');
      md = md.replace(/<span[^>]*>([\s\S]*?)<\/span>/gi, '$1');

      md = md.replace(/<figure[^>]*>([\s\S]*?)<\/figure>/gi, (match, content) => {
        const imgMatch = content.match(/<img[^>]*src="([^"]*)"[^>]*alt="([^"]*)"[^>]*>/);
        const figcapMatch = content.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/);
        
        let result = '';
        if (imgMatch) {
          result = `![${imgMatch[2]}](${imgMatch[1]})`;
        }
        if (figcapMatch) {
          result += `\n*${figcapMatch[1].trim()}*`;
        }
        return result ? result + '\n\n' : '';
      });

      md = md.replace(/<table[^>]*>([\s\S]*?)<\/table>/gi, (match, content) => {
        const thead = content.match(/<thead[^>]*>([\s\S]*?)<\/thead>/);
        const tbody = content.match(/<tbody[^>]*>([\s\S]*?)<\/tbody>/);
        
        let result = '\n';
        
        if (thead) {
          const headerRow = thead[1].match(/<tr[^>]*>([\s\S]*?)<\/tr>/);
          if (headerRow) {
            const headers = headerRow[1].match(/<th[^>]*>([\s\S]*?)<\/th>/g) || [];
            const headerTexts = headers.map(h => h.replace(/<th[^>]*>([\s\S]*?)<\/th>/gi, '$1').trim());
            result += '| ' + headerTexts.join(' | ') + ' |\n';
            result += '| ' + headerTexts.map(() => '---').join(' | ') + ' |\n';
          }
        } else {
          const firstRow = content.match(/<tr[^>]*>([\s\S]*?)<\/tr>/);
          if (firstRow) {
            const cells = firstRow[1].match(/<td[^>]*>([\s\S]*?)<\/td>/g) || [];
            const cellTexts = cells.map(c => c.replace(/<td[^>]*>([\s\S]*?)<\/td>/gi, '$1').trim());
            result += '| ' + cellTexts.join(' | ') + ' |\n';
            result += '| ' + cellTexts.map(() => '---').join(' | ') + ' |\n';
          }
        }
        
        if (tbody) {
          const rows = tbody[1].match(/<tr[^>]*>([\s\S]*?)<\/tr>/g) || [];
          rows.forEach(row => {
            const cells = row.match(/<td[^>]*>([\s\S]*?)<\/td>/g) || [];
            const cellTexts = cells.map(c => c.replace(/<td[^>]*>([\s\S]*?)<\/td>/gi, '$1').trim());
            result += '| ' + cellTexts.join(' | ') + ' |\n';
          });
        }
        
        return result + '\n';
      });

      md = md.replace(/<[^>]+>/g, '');

      md = md.replace(/&nbsp;/g, ' ');
      md = md.replace(/&lt;/g, '<');
      md = md.replace(/&gt;/g, '>');
      md = md.replace(/&amp;/g, '&');
      md = md.replace(/&quot;/g, '"');
      md = md.replace(/&#39;/g, "'");

      md = md.replace(/\n{4,}/g, '\n\n\n');
      md = md.replace(/ {2,}/g, ' ');
      md = md.replace(/^[ \t]+/gm, '');
      md = md.trim();

      return md;
    },

    stripHtml(html) {
      if (!html) return '';
      const div = document.createElement('div');
      div.innerHTML = html;
      let text = div.textContent || div.innerText || '';
      text = text.replace(/\s+/g, ' ');
      return text.trim();
    },

    createPagination(markdown, html, pageSize) {
      const pages = [];
      const textChunks = this.chunkText(markdown, pageSize);
      const htmlChunks = this.chunkHtml(html, pageSize);

      const totalPages = Math.max(textChunks.length, htmlChunks.length);

      for (let i = 0; i < totalPages; i++) {
        pages.push({
          page: i + 1,
          totalPages,
          markdown: textChunks[i] || '',
          html: htmlChunks[i] || ''
        });
      }

      return {
        totalPages,
        currentPage: 1,
        itemsPerPage: pageSize,
        pages
      };
    },

    chunkText(text, size) {
      const chunks = [];
      for (let i = 0; i < text.length; i += size) {
        chunks.push(text.substring(i, i + size));
      }
      return chunks;
    },

    chunkHtml(html, size) {
      const chunks = [];
      const plainText = this.stripHtml(html);
      const ratio = html.length / Math.max(plainText.length, 1);
      const htmlChunkSize = Math.floor(size * ratio);

      for (let i = 0; i < html.length; i += htmlChunkSize) {
        let chunk = html.substring(i, i + htmlChunkSize);
        
        const openTags = chunk.match(/<[a-z][^>]*>/gi) || [];
        const closeTags = chunk.match(/<\/[a-z]+>/gi) || [];
        
        if (openTags.length > closeTags.length) {
          const remaining = html.substring(i + htmlChunkSize);
          const extraClose = remaining.match(/<\/[a-z]+>/gi);
          if (extraClose && extraClose.length > 0) {
            const nextClose = remaining.indexOf('</');
            if (nextClose !== -1) {
              const endOfTag = remaining.indexOf('>', nextClose) + 1;
              chunk += remaining.substring(0, endOfTag);
            }
          }
        }
        
        chunks.push(chunk);
      }
      return chunks;
    },

    extractStats() {
      const result = {
        likes: '0',
        comments: '0'
      };

      const likeSelectors = [
        '.VoteButton--up .Button-label',
        '.VoteButton--up',
        '[aria-label*="赞同"]',
        '.ContentItem-actions .Button--vote-up .Button-label',
        '.ContentItem-actions button[data-zop-tooltip="赞同"]'
      ];

      for (const selector of likeSelectors) {
        const el = Utils.safeQuerySelector(selector);
        if (el) {
          const text = Utils.safeGetText(el) || Utils.safeGetAttribute(el, 'aria-label') || '';
          const numbers = text.match(/[\d,\.]+/g);
          if (numbers && numbers.length > 0) {
            const numStr = numbers[0].replace(/[,\.]/g, '');
            if (numStr) {
              result.likes = numStr;
              break;
            }
          }
        }
      }

      const commentSelectors = [
        '.ContentItem-actions .Button--withIcon .Button-label',
        '.ContentItem-actions button[data-zop-tooltip="评论"]',
        '[aria-label*="评论"]'
      ];

      for (const selector of commentSelectors) {
        const els = Utils.safeQuerySelectorAll(selector);
        for (const el of els) {
          const text = Utils.safeGetText(el) || Utils.safeGetAttribute(el, 'aria-label') || '';
          const numbers = text.match(/[\d,\.]+/g);
          if (numbers && numbers.length > 0) {
            const numStr = numbers[0].replace(/[,\.]/g, '');
            if (numStr && numStr !== '0') {
              result.comments = numStr;
              break;
            }
          }
        }
      }

      return result;
    },

    extractArticleStats() {
      const result = {
        likes: '0',
        comments: '0'
      };

      const likeSelectors = [
        '.Post-Actions .VoteButton--up .Button-label',
        '.Post-Actions [aria-label*="赞同"]',
        '.ContentItem-actions .VoteButton--up'
      ];

      for (const selector of likeSelectors) {
        const el = Utils.safeQuerySelector(selector);
        if (el) {
          const text = Utils.safeGetText(el) || Utils.safeGetAttribute(el, 'aria-label') || '';
          const numbers = text.match(/[\d,\.]+/g);
          if (numbers && numbers.length > 0) {
            const numStr = numbers[0].replace(/[,\.]/g, '');
            if (numStr) {
              result.likes = numStr;
              break;
            }
          }
        }
      }

      return result;
    },

    extractAnswerId() {
      const urlMatch = window.location.href.match(/answer\/(\d+)/);
      if (urlMatch) {
        return urlMatch[1];
      }

      const answerEl = Utils.safeQuerySelector('[data-za-extra-module*="answer"]');
      if (answerEl) {
        const dataExtra = Utils.safeGetAttribute(answerEl, 'data-za-extra-module');
        if (dataExtra) {
          try {
            const data = JSON.parse(dataExtra);
            return data?.card?.content?.id?.toString();
          } catch (e) {}
        }
      }

      return null;
    },

    extractArticleId() {
      const urlMatch = window.location.href.match(/zhuanlan\.zhihu\.com\/p\/(\d+)/);
      return urlMatch ? urlMatch[1] : null;
    },

    async extractAllAnswers() {
      Utils.showToast('正在批量提取回答...', 2000);

      try {
        const questionTitle = this.extractQuestionTitle();
        const answers = [];
        
        const answerItems = Utils.safeQuerySelectorAll('.List-item, .AnswerItem, [data-za-extra-module*="answer"]');

        if (answerItems.length === 0) {
          const singleAnswer = await this.extractSingleAnswer();
          if (singleAnswer && !singleAnswer.error) {
            return {
              success: true,
              answers: [singleAnswer],
              questionInfo: {
                title: questionTitle,
                url: window.location.href,
                totalAnswers: 1
              }
            };
          }
        }

        const total = answerItems.length;
        
        for (let i = 0; i < answerItems.length; i++) {
          const item = answerItems[i];
          
          Utils.showToast(`正在提取第 ${i + 1}/${total} 个回答...`, 2000);

          try {
            const answer = this.extractAnswerFromItem(item);
            if (answer && answer.answerContent) {
              answers.push(answer);
            }
          } catch (error) {
            errorHandler.handle(error, { itemIndex: i });
          }

          await Utils.sleep(100);
        }

        Utils.showToast(`成功提取 ${answers.length} 个回答！`, 2000);

        return {
          success: true,
          answers,
          questionInfo: {
            title: questionTitle,
            url: window.location.href,
            totalAnswers: answers.length
          }
        };

      } catch (error) {
        errorHandler.handle(error, { method: 'extractAllAnswers' });
        Utils.showToast('批量提取失败: ' + error.message, 3000);
        return this.createErrorResponse(error, true);
      }
    },

    extractAnswerFromItem(item) {
      const authorInfo = {
        name: Utils.safeGetText(Utils.safeQuerySelector('.AuthorInfo-name', item)) || '匿名用户',
        desc: Utils.safeGetText(Utils.safeQuerySelector('.AuthorInfo-detail', item)) || '知乎用户',
        avatar: null
      };

      const avatarEl = Utils.safeQuerySelector('.Avatar', item);
      if (avatarEl) {
        authorInfo.avatar = Utils.safeGetAttribute(avatarEl, 'src') || Utils.safeGetAttribute(avatarEl, 'data-src');
      }

      const contentElement = Utils.safeQuerySelector('.RichContent-inner, .RichText', item);
      const contentData = { html: '', markdown: '', plainText: '', images: [], tables: [], codeBlocks: [], pagination: null };
      
      if (contentElement) {
        const cloned = contentElement.cloneNode(true);
        contentData.html = this.processHtmlContent(cloned, contentData);
        contentData.markdown = this.htmlToMarkdown(contentData.html);
        contentData.plainText = this.stripHtml(contentData.html);
      }

      const likeEl = Utils.safeQuerySelector('.VoteButton--up', item);
      let likeCount = '0';
      if (likeEl) {
        const text = Utils.safeGetText(likeEl) || Utils.safeGetAttribute(likeEl, 'aria-label') || '';
        const numbers = text.match(/[\d,\.]+/g);
        if (numbers && numbers.length > 0) {
          likeCount = numbers[0].replace(/[,\.]/g, '');
        }
      }

      const answerId = Utils.safeGetAttribute(item, 'data-atoken') || Utils.generateId();

      return {
        id: answerId,
        type: 'answer',
        questionTitle: '',
        authorName: authorInfo.name,
        authorDesc: authorInfo.desc,
        authorAvatar: authorInfo.avatar,
        answerContent: contentData.markdown,
        answerHtml: contentData.html,
        answerPlainText: contentData.plainText,
        images: contentData.images,
        tables: contentData.tables,
        codeBlocks: contentData.codeBlocks,
        likeCount,
        commentCount: '0',
        url: window.location.href,
        extractTime: new Date().toISOString(),
        pagination: contentData.pagination
      };
    },

    createErrorResponse(error, isBatch = false) {
      const baseResponse = {
        error: true,
        message: error.message || '未知错误',
        questionTitle: '提取失败',
        authorName: '未知',
        authorDesc: '提取失败',
        answerContent: '无法提取内容，请手动复制',
        likeCount: '0'
      };

      if (isBatch) {
        return {
          success: false,
          error: true,
          message: error.message || '未知错误',
          answers: []
        };
      }

      return baseResponse;
    },

    injectFloatButton() {
      const existingBtn = document.getElementById('zhihu-extractor-float-btn');
      if (existingBtn) return;

      const btn = document.createElement('button');
      btn.id = 'zhihu-extractor-float-btn';
      btn.className = 'zhihu-extractor-float-btn';
      btn.innerHTML = '📝';
      btn.title = '提取知乎回答内容';

      btn.addEventListener('click', () => {
        this.extractSingleAnswer().then(result => {
          if (result && !result.error) {
            chrome.runtime.sendMessage({
              action: 'saveContent',
              content: result
            }, () => {
              chrome.runtime.sendMessage({ action: 'openGenerator' });
            });
          }
        });
      });

      document.body.appendChild(btn);
    },

    injectInlineButtons() {
      const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
          if (mutation.type === 'childList') {
            this.addInlineButtons();
          }
        });
      });

      observer.observe(document.body, { childList: true, subtree: true });
      
      setTimeout(() => this.addInlineButtons(), 1000);
    },

    addInlineButtons() {
      const actionBars = Utils.safeQuerySelectorAll('.ContentItem-actions');
      
      actionBars.forEach(bar => {
        if (bar.querySelector('.zhihu-extractor-inline-btn')) return;
        
        const btn = document.createElement('button');
        btn.className = 'zhihu-extractor-inline-btn Button Button--plain';
        btn.innerHTML = '📝 提取内容';
        btn.type = 'button';
        
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          
          const item = bar.closest('.List-item, .AnswerItem, [data-za-extra-module*="answer"]');
          
          if (item) {
            const answer = this.extractAnswerFromItem(item);
            if (answer && !answer.error) {
              Utils.showToast('内容已提取，正在打开卡片生成器...', 2000);
              
              chrome.runtime.sendMessage({
                action: 'saveContent',
                content: answer
              }, () => {
                chrome.runtime.sendMessage({ action: 'openGenerator' });
              });
            }
          } else {
            this.extractSingleAnswer();
          }
        });
        
        bar.insertBefore(btn, bar.firstChild);
      });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => ZhihuContentExtractor.init());
  } else {
    ZhihuContentExtractor.init();
  }

  window.ZhihuContentExtractor = ZhihuContentExtractor;

})();
