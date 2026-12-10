/**
 * K Reader Proxy & Content Extractor API
 * Server-side Express backend for safe SSRF-protected fetching,
 * HTML parsing via Cheerio, and chapter extraction for both engines.
 */
import express, { Request, Response } from 'express';
import * as cheerio from 'cheerio';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { exec } from 'child_process';
import { promisify } from 'util';
import http from 'http';
import { SOURCES_REGISTRY, findSourceByUrl } from './src/engines/sourcesRegistry';
import { sortChaptersInReadingOrder } from './src/utils/chapterClassifier';
import { sanitizeVietnameseText, sanitizeVietnameseHtml } from './src/utils/vietnameseSanitizer';
import { MsEdgeTTS, OUTPUT_FORMAT } from 'msedge-tts';

const execAsync = promisify(exec);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '15mb' }));

// SSRF Protection & IP filtering
const DISALLOWED_HOSTNAMES = [
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  'metadata.google.internal',
  '169.254.169.254'
];

function isSafeUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const hostname = parsed.hostname.toLowerCase();
    if (DISALLOWED_HOSTNAMES.includes(hostname)) return false;
    if (hostname.endsWith('.internal') || hostname.endsWith('.local') || hostname.endsWith('.localhost')) return false;
    // Check private RFC 1918 subnets
    if (/^(10\.|172\.(1[6-9]|2\d|3[01])\.|192\.168\.)/.test(hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

const COMMON_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  'Accept-Language': 'vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7',
  'Cache-Control': 'no-cache'
};

/**
 * 1. GET /api/sources - List all 41 sources and statuses
 */
app.get('/api/sources', (_req: Request, res: Response) => {
  res.json({
    total: SOURCES_REGISTRY.length,
    sources: SOURCES_REGISTRY
  });
});

/**
 * 2. POST /api/inspect - Fetch story metadata and chapter list from URL
 */
app.post('/api/inspect', async (req: Request, res: Response): Promise<void> => {
  const { url, chapterSelector } = req.body;
  if (!url || typeof url !== 'string') {
    res.status(400).json({ error: 'URL không hợp lệ' });
    return;
  }

  const normalizedUrl = url.trim().startsWith('http') ? url.trim() : `https://${url.trim()}`;
  if (!isSafeUrl(normalizedUrl)) {
    res.status(400).json({ error: 'URL không an toàn hoặc nằm trong dải IP nội bộ bị chặn (SSRF Protection).' });
    return;
  }

  let sourceDef = findSourceByUrl(normalizedUrl);
  if (!sourceDef) {
    const hostname = new URL(normalizedUrl).hostname.replace(/^www\./, '');
    sourceDef = {
      id: 999,
      name: hostname,
      domain: hostname,
      domains: [hostname],
      engine: 'unified',
      status: 'DISCOVERED',
      description: 'Nguồn tuỳ chọn mới.'
    };
  }

  try {
    const fetchRes = await fetch(normalizedUrl, {
      headers: {
        ...COMMON_HEADERS,
        'Referer': new URL(normalizedUrl).origin
      },
      signal: AbortSignal.timeout(12000)
    });

    if (!fetchRes.ok) {
      const status = fetchRes.status;
      const bodyPreview = await fetchRes.text().catch(() => '');
      
      if (
        status === 403 || status === 503 ||
        bodyPreview.includes('challenges.cloudflare.com') ||
        bodyPreview.includes('Just a moment') ||
        bodyPreview.includes('cf-browser-verification') ||
        bodyPreview.includes('Attention Required! | Cloudflare') ||
        bodyPreview.includes('cf-mitigated')
      ) {
        res.status(400).json({
          error: `Website "${sourceDef.name || new URL(normalizedUrl).hostname}" hiện đang bật tường lửa Cloudflare Captcha / Bot Shield chống tải tự động. Bạn vui lòng thử đọc hoặc tải truyện này trên các nguồn hỗ trợ khác (Truyenfull, Wikicv, Truyenmo, Truyensac...).`
        });
        return;
      }

      res.status(400).json({
        error: `Không thể kết nối đến website nguồn (HTTP ${status}: ${fetchRes.statusText || 'Bị chặn hoặc lỗi máy chủ nguồn'})`
      });
      return;
    }

    const html = await fetchRes.text();
    const $ = cheerio.load(html);
    const origin = new URL(normalizedUrl).origin;

    // Title Extraction
    let title = $('h1.title, h1[itemprop="name"], .sect-title, .mRightCol h1, h3.title, .entry-title, h1')
      .first()
      .text()
      .trim();
    if (!title) {
      title = $('title').text().replace(/\s*[-|].*$/, '').trim() || 'Tiểu Thuyết';
    }

    // Author Extraction
    let author = $('a[itemprop="author"], .info-item:contains("Tác giả") .info-value, a.cate-item, .author, span[itemprop="author"]')
      .first()
      .text()
      .trim();
    if (!author) {
      $('p, div, span').each((_, el) => {
        const text = $(el).text();
        if (text.includes('Tác giả:')) {
          author = text.replace(/.*Tác giả:\s*/i, '').split('\n')[0].trim();
          return false;
        }
      });
    }
    if (!author) author = 'Đang cập nhật';

    // Description
    let description = $('div[itemprop="description"], .desc-text, .summary-content, .intro, .entry-content p')
      .first()
      .text()
      .trim() || undefined;

    // Sanitize Vietnamese text to prevent broken font diacritics
    title = sanitizeVietnameseText(title);
    author = sanitizeVietnameseText(author);
    if (description) {
      description = sanitizeVietnameseText(description);
    }

    // Cover Image extraction (checking lazy attributes, opengraph and background images)
    let coverUrl: string | undefined = undefined;
    const coverSelectors = [
      'div.book img',
      '.book-info-pic img',
      '.series-cover img',
      '.card img.img-fluid',
      '.card img',
      '.book-3d img',
      '.featured-image img',
      'img[itemprop="image"]',
      '.thumb img',
      '.thumbnail img',
      '.info-holder img',
      '.col-info-desc img',
      '.book-thumb img'
    ];

    for (const sel of coverSelectors) {
      const el = $(sel).first();
      if (el.length > 0) {
        const raw = el.attr('data-src') || el.attr('data-original') || el.attr('data-lazy-src') || el.attr('data-cfsrc') || el.attr('src');
        if (raw && !raw.startsWith('data:') && !raw.includes('placeholder') && !raw.includes('default-avatar')) {
          coverUrl = raw.trim();
          break;
        }
      }
    }

    if (!coverUrl) {
      const ogImage = $('meta[property="og:image"], meta[name="twitter:image"]').attr('content');
      if (ogImage && !ogImage.includes('logo') && !ogImage.includes('favicon')) {
        coverUrl = ogImage.trim();
      }
    }

    if (!coverUrl) {
      const bgStyle = $('div.book img, .series-cover .content, .book-thumb, .cover').attr('style');
      const bgMatch = bgStyle?.match(/url\(["']?([^"']+)["']?\)/);
      if (bgMatch && bgMatch[1]) {
        coverUrl = bgMatch[1].trim();
      }
    }

    if (coverUrl) {
      if (coverUrl.startsWith('//')) {
        coverUrl = `https:${coverUrl}`;
      } else if (!coverUrl.startsWith('http')) {
        try {
          coverUrl = new URL(coverUrl, origin).href;
        } catch {
          // ignore
        }
      }
    }

    // Genres / Tags
    const genres: string[] = [];
    $('a.cate-item, .series-gerne-item, .li--genres a, .tag-cloud a').each((_, el) => {
      const g = sanitizeVietnameseText($(el).text().trim());
      if (g && !genres.includes(g)) genres.push(g);
    });

    // Chapter List Extraction with Smart Deduplication
    const chapters: Array<{ id: string; index: number; title: string; url: string }> = [];
    const seenUrls = new Set<string>();
    let duplicateCount = 0;

    const normalizeChapterUrl = (raw: string) => {
      try {
        const u = new URL(raw, origin);
        u.search = '';
        u.hash = '';
        return u.href.replace(/\/+$/, '');
      } catch {
        return raw.trim().replace(/\/+$/, '');
      }
    };

    const chapterSelectors = [
      ...(chapterSelector && typeof chapterSelector === 'string' && chapterSelector.trim() ? [chapterSelector.trim()] : []),
      'ul.list-chapter a',
      '.episode-title a',
      '.list-chapters a',
      '#chapter-list a',
      '.chapter-list a',
      '.wp-block-table a',
      'ul.sub-menu a',
      '.entry-content ul li a'
    ];

    const extractChaptersFromPage = ($p: cheerio.CheerioAPI) => {
      let pageCount = 0;
      for (const sel of chapterSelectors) {
        let selFound = 0;
        $p(sel).each((_, el) => {
          const link = $p(el);
          const href = link.attr('href');
          const rawTitle = link.text().trim();
          if (href && rawTitle && !href.startsWith('javascript:') && !href.includes('#')) {
            try {
              const fullUrl = new URL(href, origin).href;
              const norm = normalizeChapterUrl(fullUrl);
              if (!seenUrls.has(norm)) {
                seenUrls.add(norm);
                const cTitle = sanitizeVietnameseText(rawTitle);
                chapters.push({
                  id: `chap-${chapters.length + 1}`,
                  index: chapters.length + 1,
                  title: cTitle,
                  url: fullUrl
                });
                pageCount++;
                selFound++;
              } else {
                duplicateCount++;
              }
            } catch {
              // ignore invalid url
            }
          }
        });
        if (selFound > 0) break;
      }
      return pageCount;
    };

    // Extract Page 1 chapters
    extractChaptersFromPage($);

    // Special logic for Docln / Hako if chapter list is grouped inside volumes
    if (chapters.length === 0 && (sourceDef.domain === 'docln.net' || normalizedUrl.includes('docln'))) {
      $('.volume-list .chapter-name a, .list-chapters li a').each((_, el) => {
        const link = $(el);
        const href = link.attr('href');
        const rawTitle = link.text().trim();
        if (href && rawTitle) {
          const fullUrl = new URL(href, origin).href;
          const norm = normalizeChapterUrl(fullUrl);
          if (!seenUrls.has(norm)) {
            seenUrls.add(norm);
            const cTitle = sanitizeVietnameseText(rawTitle);
            chapters.push({
              id: `chap-${chapters.length + 1}`,
              index: chapters.length + 1,
              title: cTitle,
              url: fullUrl
            });
          } else {
            duplicateCount++;
          }
        }
      });
    }

    // MULTI-PAGE TABLE OF CONTENTS (CRAWL FULL TOÀN BỘ CÁC TRANG MỤC LỤC)
    // Automatically discovers pagination like: 1, 2, 3, 4, 6, 11 > Cuối »
    const paginationSelector = 'ul.pagination a, .pagination a, .paging a, .page-nav a, .pagination-container a, #pagination a, .wp-pagenavi a, a[href*="trang-"], a[href*="page="], a[href*="/page/"]';
    const pageUrlMap = new Map<number, string>();
    let maxPageNum = 1;

    // Check hidden input / data tags
    const totalPageInput = $('input#total-page, input[name="total-page"], #total_page, #total-pages').val();
    if (totalPageInput) {
      const parsedTotal = parseInt(String(totalPageInput), 10);
      if (parsedTotal > 1) maxPageNum = Math.max(maxPageNum, parsedTotal);
    }

    // Scan pagination links on page 1
    $(paginationSelector).each((_, el) => {
      const link = $(el);
      const href = link.attr('href');
      const text = link.text().trim();
      if (!href || href.startsWith('javascript:') || href === '#') return;

      let fullPageUrl = '';
      try {
        fullPageUrl = new URL(href, origin).href;
      } catch {
        return;
      }

      // Check numeric label (e.g. "2", "3", "11")
      const numMatch = text.match(/^\d+$/);
      if (numMatch) {
        const pNum = parseInt(numMatch[0], 10);
        if (pNum >= 1 && pNum <= 500) {
          pageUrlMap.set(pNum, fullPageUrl);
          if (pNum > maxPageNum) maxPageNum = pNum;
        }
      }

      // Check link labeled "Cuối", "Last", "»" or title="Trang cuối"
      if (text.includes('Cuối') || text.includes('Last') || text.includes('»') || link.attr('title')?.toLowerCase().includes('cuối')) {
        const pageParamMatch = fullPageUrl.match(/(?:trang[-/]|page[=/]|page-)(\d+)/i);
        if (pageParamMatch) {
          const lastPageNum = parseInt(pageParamMatch[1], 10);
          if (lastPageNum > 1 && lastPageNum <= 500) {
            maxPageNum = Math.max(maxPageNum, lastPageNum);
            pageUrlMap.set(lastPageNum, fullPageUrl);
          }
        }
      }

      // Check page number pattern in href
      const anyPageMatch = fullPageUrl.match(/(?:trang[-/]|page[=/]|page-)(\d+)/i);
      if (anyPageMatch) {
        const pNum = parseInt(anyPageMatch[1], 10);
        if (pNum >= 1 && pNum <= 500) {
          pageUrlMap.set(pNum, fullPageUrl);
          if (pNum > maxPageNum) maxPageNum = pNum;
        }
      }
    });

    // If more than 1 page is detected, synthesize missing page URLs and crawl all pages
    if (maxPageNum > 1) {
      const sampleUrl = pageUrlMap.get(2) || pageUrlMap.get(maxPageNum) || '';
      let patternReplacer: ((page: number) => string) | null = null;

      if (sampleUrl) {
        if (/([?&]page=)\d+/i.test(sampleUrl)) {
          patternReplacer = (p: number) => sampleUrl.replace(/([?&]page=)\d+/i, `$1${p}`);
        } else if (/([?&]trang=)\d+/i.test(sampleUrl)) {
          patternReplacer = (p: number) => sampleUrl.replace(/([?&]trang=)\d+/i, `$1${p}`);
        } else if (/(\/trang-)\d+(\/?)/i.test(sampleUrl)) {
          patternReplacer = (p: number) => sampleUrl.replace(/(\/trang-)\d+(\/?)/i, `$1${p}$2`);
        } else if (/(\/page\/)\d+(\/?)/i.test(sampleUrl)) {
          patternReplacer = (p: number) => sampleUrl.replace(/(\/page\/)\d+(\/?)/i, `$1${p}$2`);
        }
      }

      if (!patternReplacer) {
        const cleanBase = normalizedUrl.replace(/\/+$/, '');
        if (cleanBase.includes('?')) {
          patternReplacer = (p: number) => `${cleanBase}&page=${p}`;
        } else {
          patternReplacer = (p: number) => `${cleanBase}/trang-${p}/`;
        }
      }

      // Populate pages from 2 to maxPageNum (cap at 60 pages ~ 3,000 chapters for safety)
      const cappedMaxPage = Math.min(maxPageNum, 60);
      for (let p = 2; p <= cappedMaxPage; p++) {
        if (!pageUrlMap.has(p)) {
          pageUrlMap.set(p, patternReplacer(p));
        }
      }

      // Concurrent fetching in batches of 4 pages
      const pagesToFetch = Array.from(pageUrlMap.entries())
        .filter(([pageNum]) => pageNum >= 2 && pageNum <= cappedMaxPage)
        .sort((a, b) => a[0] - b[0]);

      const batchSize = 4;
      for (let i = 0; i < pagesToFetch.length; i += batchSize) {
        const batch = pagesToFetch.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async ([pageNum, pageUrl]) => {
            try {
              const pRes = await fetch(pageUrl, {
                headers: COMMON_HEADERS,
                signal: AbortSignal.timeout(9000)
              });
              if (pRes.ok) {
                const pHtml = await pRes.text();
                const $p = cheerio.load(pHtml);
                extractChaptersFromPage($p);
              }
            } catch (pErr) {
              console.warn(`Failed to crawl TOC page ${pageNum} (${pageUrl}):`, pErr);
            }
          })
        );
        // Small breathing delay between batches
        await new Promise(r => setTimeout(r, 60));
      }
    }

    if (chapters.length === 0) {
      res.status(400).json({
        error: `Đã kết nối được tới ${sourceDef.name || 'website'} nhưng không tìm thấy danh sách chương nào. Hãy kiểm tra lại xem đây có phải trang giới thiệu tiểu thuyết không, hoặc dùng nút "Nguồn" > "Tự nhập nguồn mới" để cài đặt bộ chọn CSS danh sách chương.`
      });
      return;
    }

    // NATURAL READING ORDER & CLASSIFICATION (Mở đầu -> Chương 1 -> Chương 2 ... -> Phiên ngoại)
    const sortedChapters = sortChaptersInReadingOrder(chapters);

    res.json({
      metadata: {
        url: normalizedUrl,
        sourceDomain: sourceDef.domain,
        sourceId: sourceDef.id,
        engine: sourceDef.engine,
        title,
        author,
        description,
        coverUrl,
        genres
      },
      chapters: sortedChapters,
      totalPagesEstimated: maxPageNum,
      duplicatesRemoved: duplicateCount
    });
  } catch (err: any) {
    console.error('Error inspecting novel URL:', err);
    res.status(500).json({
      error: `Lỗi khi kiểm tra website: ${err.message || 'Timeout hoặc máy chủ không phản hồi'}`
    });
  }
});

/**
 * 3. POST /api/fetch-chapter - Extract clean content of a single chapter
 */
app.post('/api/fetch-chapter', async (req: Request, res: Response): Promise<void> => {
  const { chapterUrl, sourceDomain, contentSelector } = req.body;
  if (!chapterUrl || !isSafeUrl(chapterUrl)) {
    res.status(400).json({ error: 'URL chương không hợp lệ hoặc bị chặn' });
    return;
  }

  try {
    const fetchRes = await fetch(chapterUrl, {
      headers: {
        ...COMMON_HEADERS,
        'Referer': new URL(chapterUrl).origin
      },
      signal: AbortSignal.timeout(10000)
    });

    if (fetchRes.status === 429) {
      const retryAfter = fetchRes.headers.get('Retry-After');
      res.status(429).json({
        error: 'Rate limited (HTTP 429)',
        retryAfter: retryAfter ? parseInt(retryAfter, 10) : 5
      });
      return;
    }

    if (!fetchRes.ok) {
      res.status(fetchRes.status).json({
        error: `Không thể tải chương (HTTP ${fetchRes.status})`
      });
      return;
    }

    const html = await fetchRes.text();
    const $ = cheerio.load(html);

    // 1. Title
    const title = $('h2.chapter-title, h2.current-chapter, .chapter-title, .sect-title, h1')
      .first()
      .text()
      .trim() || 'Chương';

    // 2. Pre-clean affiliate clickwalls, Shopee locks, and transparent click-interceptor layers
    $('.affClick, .aff-click, #affClick, #affLink, .transparent-layer').remove();
    $('[class*="shopee"], [id*="shopee"], [href*="shopee"], [src*="click-here-to-unlock"], [src*="shopee"]').remove();
    $('a[href*="s.shopee.vn"], a[href*="shopee.vn"], a[href*="shop.tiktok.com"], a[href*="lazada.vn"], a[href*="tiki.vn"]').remove();

    // 3. Unhide hidden content containers used by novel sites to hide chapters behind Shopee ads
    $('.affActive, .aff-active, .hidden-chapter, .content-hidden').each((_: number, el: any) => {
      $(el).removeAttr('style');
      $(el).removeClass('d-none hidden');
    });

    // 4. Content Selectors from Hako & WebToEpub registries + Custom Selectors
    const contentSelectors = [
      ...(contentSelector && typeof contentSelector === 'string' && contentSelector.trim() ? [contentSelector.trim()] : []),
      'div.affActive',
      '.aff-active',
      '#chapter-c',
      'div.chapter-c',
      '#chapter-content',
      'div#chapter-content-render',
      '.reading-content',
      '.entry-content',
      '.truyen',
      'div.content'
    ];

    let contentEl: any = null;
    for (const sel of contentSelectors) {
      if ($(sel).length > 0 && $(sel).text().trim().length > 30) {
        contentEl = $(sel).first();
        break;
      }
    }

    if (!contentEl) {
      contentEl = $('article').first();
    }

    // 5. Clean ADS, Navigation, Script, Shopee banners, etc. (Anti-ad & Anti-clickwall filter)
    if (contentEl) {
      contentEl.find('script, noscript, style, iframe, form, button').remove();
      contentEl.find('.ads, .ad, [class*="ads"], [id*="ads"], [class*="banner"]').remove();
      contentEl.find('.affClick, .aff-click, #affClick, #affLink').remove();
      contentEl.find('.chapter-nav, .navigation, .nav-links, .social-share').remove();
      contentEl.find('p.signature').remove();
      contentEl.find('a[target="_blank"]').remove();

      // Filter out paragraphs containing Shopee clickwall phrases
      contentEl.find('p, div, span, h4').each((_: number, el: any) => {
        const text = $(el).text();
        if (
          text.includes('CLICK vào LIÊN KẾT') ||
          text.includes('mở ứng dụng Shopee') ||
          text.includes('MỞ ỨNG DỤNG SHOPEE') ||
          text.includes('ĐỂ ĐỌC TOÀN BỘ CHƯƠNG') ||
          text.includes('HÀNH ĐỘNG NÀY CHỈ THỰC HIỆN') ||
          text.includes('xin chân thành cảm ơn!')
        ) {
          $(el).remove();
        }
      });
      
      // Preserve illustrations that are actual images in content
      contentEl.find('img').each((_: number, img: any) => {
        const $img = $(img);
        const src = $img.attr('data-src') || $img.attr('data-original') || $img.attr('src');
        if (src && !src.includes('click-here') && !src.includes('shopee') && !src.includes('banner')) {
          $img.attr('src', src);
          $img.removeAttr('srcset');
        } else {
          $img.remove();
        }
      });

      const rawHtml = contentEl.html() || '<p>Không có nội dung hiển thị.</p>';
      const cleanHtml = sanitizeVietnameseHtml(rawHtml);
      const cleanTitle = sanitizeVietnameseText(title);

      res.json({
        title: cleanTitle,
        htmlContent: cleanHtml,
        images: []
      });
    } else {
      res.status(404).json({ error: 'Không tìm thấy vùng nội dung của chương này' });
    }
  } catch (err: any) {
    console.error('Error fetching chapter:', err);
    res.status(500).json({ error: `Lỗi tải chương: ${err.message}` });
  }
});

// Proxy for images to bypass strict CORS if needed
app.get('/api/proxy-image', async (req: Request, res: Response): Promise<void> => {
  const imageUrl = req.query.url as string;
  if (!imageUrl || !isSafeUrl(imageUrl)) {
    res.status(400).send('Invalid image URL');
    return;
  }

  try {
    let imageRes = await fetch(imageUrl, {
      headers: {
        'User-Agent': COMMON_HEADERS['User-Agent'],
        'Referer': new URL(imageUrl).origin,
        'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
      },
      signal: AbortSignal.timeout(10000)
    }).catch(() => null);

    // If initial fetch failed or was blocked by hotlink check (403), retry without Referer
    if (!imageRes || !imageRes.ok) {
      imageRes = await fetch(imageUrl, {
        headers: {
          'User-Agent': COMMON_HEADERS['User-Agent'],
          'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
        },
        signal: AbortSignal.timeout(10000)
      }).catch(() => null);
    }

    if (!imageRes || !imageRes.ok) {
      res.status(imageRes ? imageRes.status : 502).send('Image fetch failed');
      return;
    }

    const contentType = imageRes.headers.get('content-type') || 'image/jpeg';
    const buffer = Buffer.from(await imageRes.arrayBuffer());
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(buffer);
  } catch (err: any) {
    res.status(500).send('Proxy error');
  }
});

// ==========================================
// AUDIO TEST STUDIO - NOVEL TTS GENERATOR
// ==========================================

function vietnameseNumberToWords(num: number): string {
  const units = ['không', 'một', 'hai', 'ba', 'bốn', 'năm', 'sáu', 'bảy', 'tám', 'chín'];
  if (num < 10) return units[num];
  if (num === 10) return 'mười';
  if (num < 20) {
    const unit = num % 10;
    return `mười ${unit === 5 ? 'lăm' : unit === 1 ? 'một' : units[unit]}`;
  }
  if (num < 100) {
    const tens = Math.floor(num / 10);
    const unit = num % 10;
    let tensStr = tens === 1 ? 'mười' : `${units[tens]} mươi`;
    if (unit === 0) return tensStr;
    if (unit === 1) return `${tensStr} mốt`;
    if (unit === 5) return `${tensStr} lăm`;
    return `${tensStr} ${units[unit]}`;
  }
  if (num < 1000) {
    const hundreds = Math.floor(num / 100);
    const remainder = num % 100;
    let res = `${units[hundreds]} trăm`;
    if (remainder === 0) return res;
    if (remainder < 10) return `${res} lẻ ${units[remainder]}`;
    return `${res} ${vietnameseNumberToWords(remainder)}`;
  }
  return num.toString();
}

/**
 * Preprocesses novel text specifically for audiobook narration:
 * - Strips unpronounceable punctuation (quotes, braces, brackets, asterisks, bullet points).
 * - Converts chapter digits into natural spoken Vietnamese ("Chương 1" -> "Chương một").
 * - Replaces long repeating dots / dashes into clean natural pauses.
 * - Leaves punctuation strictly for intonation / natural sentence rhythm.
 */
function cleanAndPrepareStorySpeechText(rawText: string): string {
  if (!rawText) return '';

  let text = rawText
    // Strip HTML entities & replace with natural spoken equivalents
    .replace(/&nbsp;/gi, ' ')
    .replace(/&hellip;/gi, '...')
    .replace(/&quot;/gi, ' ')
    .replace(/&apos;/gi, ' ')
    .replace(/&mdash;/gi, ', ')
    .replace(/&ndash;/gi, ', ')
    .replace(/&amp;/gi, ' và ')
    .replace(/&/g, ' và ')
    // Strip HTML tags if any
    .replace(/<[^>]*>/g, ' ')
    .replace(/[<>]/g, ' ')
    // Strip zero-width & non-printable control characters
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B-\u200D\uFEFF]/g, '')
    // Strip watermarks and web noise
    .replace(/(truyenfull|wikicv|truyenmo|metruyenchu|tangthuvien|wattpad|truyenyy|sstruyen)[\w\.\-]*/gi, ' ')
    // Replace dialogue dashes at beginning of line with pause comma
    .replace(/^[\s\t]*[—–\-][\s\t]*/gm, ', ')
    // Convert chapter numbers into Vietnamese words for smooth audiobook narration
    .replace(/\b(chương|hồi|tập|phần)\s+(\d+)\b/gi, (_match, prefix, numStr) => {
      const num = parseInt(numStr, 10);
      if (!isNaN(num) && num < 1000) {
        return `${prefix} ${vietnameseNumberToWords(num)}`;
      }
      return `${prefix} ${numStr}`;
    })
    // Strip unpronounceable punctuation marks that TTS engines read out loud
    .replace(/[\"\'\“\”\«\»\‘\’\(\)\[\]\{\}\\\/\|]/g, ' ')
    .replace(/[\*\_\=\#\~\^]{2,}/g, ' ')
    // Normalize ellipses and duplicate question/exclamation marks
    .replace(/\.{2,}/g, '. ')
    .replace(/\?{2,}/g, '? ')
    .replace(/\!{2,}/g, '! ')
    // Replace colons in dialogue with natural comma pause
    .replace(/:\s+/g, ', ')
    // Collapse excess whitespace
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();

  return text;
}

function chunkSpeechText(text: string, maxLen = 175): string[] {
  const rawSentences = text.split(/(?<=[.?!;\n])\s+/);
  const chunks: string[] = [];
  let buffer = '';

  for (const s of rawSentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;

    if (trimmed.length <= maxLen) {
      if (!buffer) {
        buffer = trimmed;
      } else if ((buffer + ' ' + trimmed).length <= maxLen) {
        buffer = buffer + ' ' + trimmed;
      } else {
        chunks.push(buffer);
        buffer = trimmed;
      }
    } else {
      if (buffer) {
        chunks.push(buffer);
        buffer = '';
      }
      // Split long sentence by commas or words
      const sub = trimmed.split(/(?<=[,])\s+/);
      let cur = '';
      for (const piece of sub) {
        if ((cur + ' ' + piece).trim().length <= maxLen) {
          cur = (cur ? cur + ' ' + piece : piece).trim();
        } else {
          if (cur) chunks.push(cur);
          if (piece.length <= maxLen) {
            cur = piece;
          } else {
            const words = piece.split(' ');
            let wCur = '';
            for (const w of words) {
              if ((wCur + ' ' + w).trim().length <= maxLen) {
                wCur = (wCur ? wCur + ' ' + w : w).trim();
              } else {
                if (wCur) chunks.push(wCur);
                wCur = w;
              }
            }
            cur = wCur;
          }
        }
      }
      if (cur) chunks.push(cur);
    }
  }
  if (buffer) {
    chunks.push(buffer);
  }
  return chunks;
}

// 1. Preprocess & preview clean audiobook text
app.post('/api/audio-test/preprocess', (req: Request, res: Response) => {
  const { text } = req.body;
  if (!text || typeof text !== 'string') {
    res.status(400).json({ error: 'Nội dung văn bản không hợp lệ' });
    return;
  }

  const cleaned = cleanAndPrepareStorySpeechText(text);
  const chunks = chunkSpeechText(cleaned);
  const wordCount = cleaned.split(/\s+/).filter(Boolean).length;
  // Estimate ~140 words per minute for expressive reading
  const estimatedSeconds = Math.round((wordCount / 140) * 60);

  res.json({
    original: text,
    cleaned,
    chunks,
    stats: {
      wordCount,
      charCount: cleaned.length,
      chunkCount: chunks.length,
      estimatedSeconds
    }
  });
});

interface VoiceProfile {
  neuralVoice: 'vi-VN-NamMinhNeural' | 'vi-VN-HoaiMyNeural';
  pitch: string;
  rate: string;
  gender: 'male' | 'female';
  fallbackFfmpegFilter: string;
}

const VOICE_PROFILES: Record<string, VoiceProfile> = {
  // 1. Bình (Nam Miền Bắc Trầm Ấm): Rõ ràng, đĩnh đạc, ấm áp, hoàn toàn tự nhiên
  'vieneu-binh': {
    neuralVoice: 'vi-VN-NamMinhNeural',
    pitch: '-2Hz',
    rate: '-2%',
    gender: 'male',
    fallbackFfmpegFilter: 'asetrate=24000*0.80,aresample=24000,atempo=1.25,equalizer=f=180:t=q:w=1.2:g=2.5'
  },

  // 2. Trúc Ly (Nữ Miền Bắc Trong Trẻo): Tươi sáng, thanh thoát, ngắt nghỉ chân thực
  'vieneu-ly': {
    neuralVoice: 'vi-VN-HoaiMyNeural',
    pitch: '+8Hz',
    rate: '+3%',
    gender: 'female',
    fallbackFfmpegFilter: 'equalizer=f=3000:t=q:w=1.2:g=1.5,acompressor=threshold=-18dB:ratio=2:attack=20:release=200'
  },

  // 3. Ngọc (Nữ Miền Bắc Dịu Dàng): Êm ái, ngọt ngào, sâu lắng
  'vieneu-ngoc': {
    neuralVoice: 'vi-VN-HoaiMyNeural',
    pitch: '-4Hz',
    rate: '-5%',
    gender: 'female',
    fallbackFfmpegFilter: 'equalizer=f=800:t=q:w=1:g=1.2,equalizer=f=4000:t=q:w=1:g=-0.8'
  },

  // 4. Phạm Tuyên (Nam Kiếm Hiệp Hào Sảng): Trầm hùng, nội lực, hào khí
  'vieneu-tuyen': {
    neuralVoice: 'vi-VN-NamMinhNeural',
    pitch: '-14Hz',
    rate: '-6%',
    gender: 'male',
    fallbackFfmpegFilter: 'asetrate=24000*0.76,aresample=24000,atempo=1.31,equalizer=f=150:t=q:w=1.5:g=3.5'
  },

  // 5. Xuân Vĩnh (Nam Miền Nam Phóng Khoáng): Chân chất, mộc mạc, đậm chất Nam Bộ
  'vieneu-vinh': {
    neuralVoice: 'vi-VN-NamMinhNeural',
    pitch: '+5Hz',
    rate: '+4%',
    gender: 'male',
    fallbackFfmpegFilter: 'asetrate=24000*0.84,aresample=24000,atempo=1.19,equalizer=f=220:t=q:w=1.2:g=2.0'
  },

  // 6. Thục Đoan (Nữ Miền Nam Ấm Áp): Ngọt ngào, gần gũi, dịu dàng
  'vieneu-doan': {
    neuralVoice: 'vi-VN-HoaiMyNeural',
    pitch: '+2Hz',
    rate: '-2%',
    gender: 'female',
    fallbackFfmpegFilter: 'equalizer=f=1000:t=q:w=1:g=1.0,equalizer=f=3200:t=q:w=1:g=0.8'
  },

  // 7. Ngọc Huyền (Nữ MC Truyện Đêm Khuya): Chuẩn mực phát thanh viên, truyền cảm
  'vieneu-ngoc-huyen': {
    neuralVoice: 'vi-VN-HoaiMyNeural',
    pitch: '-8Hz',
    rate: '-6%',
    gender: 'female',
    fallbackFfmpegFilter: 'equalizer=f=240:t=q:w=1.2:g=1.5,equalizer=f=2800:t=q:w=1:g=1.0'
  },

  // 8. Thiện Minh (Nam Trầm Tĩnh Triết Lý): Khoan thai, điềm đạm, ấm áp
  'vieneu-thien-minh': {
    neuralVoice: 'vi-VN-NamMinhNeural',
    pitch: '-8Hz',
    rate: '-8%',
    gender: 'male',
    fallbackFfmpegFilter: 'asetrate=24000*0.78,aresample=24000,atempo=1.28,equalizer=f=180:t=q:w=1.5:g=2.8'
  },

  // 9. Thùy Dung (Nữ Miền Trung Da Diết): Nhẹ nhàng, da diết, cảm xúc
  'vieneu-thuy-dung': {
    neuralVoice: 'vi-VN-HoaiMyNeural',
    pitch: '0Hz',
    rate: '-4%',
    gender: 'female',
    fallbackFfmpegFilter: 'equalizer=f=1200:t=q:w=1:g=1.2'
  },

  // 10. Hải Đăng (Nam Khí Phách Hào Sảng): Trẻ trung, khí khái, dõng dạc
  'vieneu-hai-dang': {
    neuralVoice: 'vi-VN-NamMinhNeural',
    pitch: '+6Hz',
    rate: '+4%',
    gender: 'male',
    fallbackFfmpegFilter: 'asetrate=24000*0.83,aresample=24000,atempo=1.20,equalizer=f=200:t=q:w=1:g=2.0'
  },

  // 11. Tiêu chuẩn Nữ: 100% tự nhiên mượt mà
  'female': {
    neuralVoice: 'vi-VN-HoaiMyNeural',
    pitch: '0Hz',
    rate: '0%',
    gender: 'female',
    fallbackFfmpegFilter: 'acompressor=threshold=-18dB:ratio=2:attack=20:release=200'
  },
  'standard-female': {
    neuralVoice: 'vi-VN-HoaiMyNeural',
    pitch: '0Hz',
    rate: '0%',
    gender: 'female',
    fallbackFfmpegFilter: 'acompressor=threshold=-18dB:ratio=2:attack=20:release=200'
  },
  'standard': {
    neuralVoice: 'vi-VN-HoaiMyNeural',
    pitch: '0Hz',
    rate: '0%',
    gender: 'female',
    fallbackFfmpegFilter: 'acompressor=threshold=-18dB:ratio=2:attack=20:release=200'
  },

  // 12. Tiêu chuẩn Nam: Trầm ấm dễ nghe
  'male': {
    neuralVoice: 'vi-VN-NamMinhNeural',
    pitch: '0Hz',
    rate: '0%',
    gender: 'male',
    fallbackFfmpegFilter: 'asetrate=24000*0.80,aresample=24000,atempo=1.25,equalizer=f=180:t=q:w=1.2:g=2.5'
  },
  'standard-male': {
    neuralVoice: 'vi-VN-NamMinhNeural',
    pitch: '0Hz',
    rate: '0%',
    gender: 'male',
    fallbackFfmpegFilter: 'asetrate=24000*0.80,aresample=24000,atempo=1.25,equalizer=f=180:t=q:w=1.2:g=2.5'
  }
};

/**
 * Synthesize a speech chunk with Microsoft Edge Neural TTS.
 * Supports authentic Vietnamese Male (NamMinh) and Female (HoaiMy) voices with prosody.
 */
async function synthesizeWithEdgeTTS(
  text: string,
  profile: VoiceProfile,
  speed: number = 1.0
): Promise<Buffer> {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(profile.neuralVoice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);

    // Calculate rate adjusted with speed multiplier
    let rateStr = profile.rate;
    if (speed && speed !== 1.0) {
      const baseRatePercent = parseInt(profile.rate.replace('%', ''), 10) || 0;
      const speedOffset = Math.round((speed - 1.0) * 100);
      const totalRate = Math.max(-50, Math.min(100, baseRatePercent + speedOffset));
      rateStr = `${totalRate >= 0 ? '+' : ''}${totalRate}%`;
    }

    const { audioStream } = tts.toStream(text, {
      pitch: profile.pitch,
      rate: rateStr
    });

    const chunks: Buffer[] = [];
    return await new Promise<Buffer>((resolve, reject) => {
      const timer = setTimeout(() => {
        tts.close();
        reject(new Error('Edge TTS timeout (>8000ms)'));
      }, 8000);

      audioStream.on('data', (c: Buffer) => chunks.push(c));
      audioStream.on('end', () => {
        clearTimeout(timer);
        tts.close();
        resolve(Buffer.concat(chunks));
      });
      audioStream.on('error', (err: any) => {
        clearTimeout(timer);
        tts.close();
        reject(err);
      });
    });
  } catch (err) {
    tts.close();
    throw err;
  }
}

/**
 * Fetch a single audio subchunk via Google TTS (24kHz MP3).
 * Extremely fast (<200ms), robust, stateless HTTP GET.
 */
async function fetchGoogleTtsSubchunk(text: string): Promise<Buffer> {
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=vi&client=tw-ob`;
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Referer': 'https://translate.google.com/'
    },
    signal: AbortSignal.timeout(8000)
  });
  if (!res.ok) {
    throw new Error(`Google TTS HTTP ${res.status}`);
  }
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Splits text into natural grammatical clauses and full sentences (<=140 chars)
 * to preserve native human intonation, pitch inflections, and natural breathing rhythm.
 */
function splitTextIntoNaturalClauses(text: string, maxLen = 140): string[] {
  const rawSentences = text.split(/(?<=[.?!;\n])\s+/);
  const clauses: string[] = [];

  for (const s of rawSentences) {
    const trimmed = s.trim();
    if (!trimmed) continue;

    if (trimmed.length <= maxLen) {
      clauses.push(trimmed);
    } else {
      const subClauses = trimmed.split(/(?<=[,:\-—–]|\.\.\.)\s+/);
      let buffer = '';
      for (const piece of subClauses) {
        const p = piece.trim();
        if (!p) continue;
        if ((buffer + ' ' + p).trim().length <= maxLen) {
          buffer = (buffer ? buffer + ' ' + p : p).trim();
        } else {
          if (buffer) clauses.push(buffer);
          if (p.length <= maxLen) {
            buffer = p;
          } else {
            const words = p.split(/\s+/);
            let wBuf = '';
            for (const w of words) {
              if ((wBuf + ' ' + w).trim().length <= maxLen) {
                wBuf = (wBuf ? wBuf + ' ' + w : w).trim();
              } else {
                if (wBuf) clauses.push(wBuf);
                wBuf = w;
              }
            }
            buffer = wBuf;
          }
        }
      }
      if (buffer) clauses.push(buffer);
    }
  }

  return clauses;
}

/**
 * Synthesize text cleanly with full clause intonation and natural pacing.
 */
async function synthesizeGoogleTTS(text: string): Promise<Buffer> {
  const clauses = splitTextIntoNaturalClauses(text, 140);
  const bufs: Buffer[] = [];

  for (const clause of clauses) {
    if (!clause.trim()) continue;
    try {
      const b = await fetchGoogleTtsSubchunk(clause.trim());
      if (b && b.length > 50) bufs.push(b);
    } catch {
      // Continue next clause
    }
  }
  return bufs.length > 0 ? Buffer.concat(bufs) : Buffer.alloc(0);
}

/**
 * Robust fallback synthesizer with vocal formant / pitch adaptation.
 * Transforms male voices genuinely so they never sound female.
 */
async function synthesizeWithFallback(
  text: string,
  profile: VoiceProfile,
  speed: number = 1.0
): Promise<Buffer> {
  const rawGoogleAudio = await synthesizeGoogleTTS(text);
  if (!rawGoogleAudio || rawGoogleAudio.length === 0) {
    throw new Error('Dịch vụ giọng đọc tạm thời không phản hồi.');
  }

  const hasFfmpeg = fs.existsSync('/usr/bin/ffmpeg');
  let filter = profile.fallbackFfmpegFilter;
  if (speed && speed !== 1.0 && Math.abs(speed - 1.0) > 0.01) {
    const clampedSpeed = Math.max(0.5, Math.min(2.0, speed));
    filter = filter ? `${filter},atempo=${clampedSpeed}` : `atempo=${clampedSpeed}`;
  }

  if (hasFfmpeg && filter) {
    const tempDir = os.tmpdir();
    const sessionPrefix = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const inPath = path.join(tempDir, `${sessionPrefix}_in.mp3`);
    const outPath = path.join(tempDir, `${sessionPrefix}_out.mp3`);
    try {
      await fs.promises.writeFile(inPath, rawGoogleAudio);
      const cmd = `ffmpeg -y -i "${inPath}" -af "${filter}" -f mp3 -ac 1 -ar 24000 -b:a 64k "${outPath}"`;
      await execAsync(cmd, { timeout: 15000 });
      if (fs.existsSync(outPath)) {
        const processed = await fs.promises.readFile(outPath);
        if (processed.length > 200) {
          return processed;
        }
      }
    } catch (e) {
      console.warn('Fallback ffmpeg transform warning:', e);
    } finally {
      fs.unlink(inPath, () => {});
      fs.unlink(outPath, () => {});
    }
  }

  return rawGoogleAudio;
}

/**
 * Synthesizes a single chunk safely and quickly using the native Neural TTS engine.
 * Automatically tries Microsoft Neural voice first (NamMinh for Male, HoaiMy for Female)
 * and seamlessly falls back to Formant-tuned audio if needed.
 */
async function synthesizeSingleChunk(
  chunkText: string,
  profile: VoiceProfile,
  speed: number = 1.0
): Promise<Buffer> {
  const safeText = chunkText
    .replace(/&amp;/gi, ' và ')
    .replace(/&/g, ' và ')
    .replace(/[<>]/g, ' ')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u200B-\u200D\uFEFF]/g, '')
    .trim();
  if (!safeText) return Buffer.alloc(0);

  // 1. Try real neural voice first (Microsoft Edge Neural: NamMinh for Male, HoaiMy for Female)
  try {
    const edgeAudio = await synthesizeWithEdgeTTS(safeText, profile, speed);
    if (edgeAudio && edgeAudio.length > 100) {
      return edgeAudio;
    }
  } catch (err: any) {
    console.warn(`[TTS] Edge Neural TTS notice (${err.message}), using vocal fallback (${profile.gender})...`);
  }

  // 2. High-Speed Fallback with genuine vocal formant tuning
  return await synthesizeWithFallback(safeText, profile, speed);
}

/**
 * Core Speech Generation Engine:
 * - Real Vietnamese Neural TTS (NamMinh for authentic Male, HoaiMy for authentic Female)
 * - Per-persona prosody & timbre tuning
 * - Safe chunk synthesis (<= 250 chars)
 * - Lossless continuous MP3 output
 */
async function generateSpeechBuffer(
  text: string,
  voiceKey: string,
  speed: number = 1.0
): Promise<Buffer> {
  const cleaned = cleanAndPrepareStorySpeechText(text);
  if (!cleaned.trim()) {
    throw new Error('Không có nội dung văn bản để chuyển thành âm thanh');
  }

  const vKey = voiceKey.toLowerCase();
  const profile: VoiceProfile = VOICE_PROFILES[vKey] || (
    vKey.includes('male') || vKey.includes('binh') || vKey.includes('tuyen') || vKey.includes('vinh') || vKey.includes('thien') || vKey.includes('dang')
      ? VOICE_PROFILES['standard-male']
      : VOICE_PROFILES['standard-female']
  );

  // Chunk text into <= 250 character segments at sentence boundaries
  const chunks = chunkSpeechText(cleaned, 250);
  const chunkBuffers: Buffer[] = [];

  for (const chunk of chunks) {
    if (!chunk.trim()) continue;
    try {
      const res = await synthesizeSingleChunk(chunk.trim(), profile, speed);
      if (res && res.length > 100) {
        chunkBuffers.push(res);
      }
    } catch {
      // Retry once if subchunk network error
      try {
        const fbRes = await synthesizeWithFallback(chunk.trim(), profile, speed);
        if (fbRes && fbRes.length > 100) {
          chunkBuffers.push(fbRes);
        }
      } catch {}
    }
  }

  if (chunkBuffers.length === 0) {
    const emergencyBuffer = await synthesizeWithFallback(cleaned.slice(0, 300), profile, speed);
    if (emergencyBuffer.length > 0) {
      chunkBuffers.push(emergencyBuffer);
    } else {
      throw new Error('Dịch vụ giọng đọc tạm thời không phản hồi. Vui lòng thử lại sau giây lát.');
    }
  }

  return Buffer.concat(chunkBuffers);
}

// 2. Generate high-quality concatenated MP3 audiobook file with VieNeu-TTS neural voices
app.post('/api/audio-test/generate', async (req: Request, res: Response): Promise<void> => {
  const { text, title = 'Audio_Truyen', voice = 'vieneu-binh', speed = 1.0 } = req.body;
  if (!text || typeof text !== 'string' || !text.trim()) {
    res.status(400).json({ error: 'Nội dung văn bản không được để trống' });
    return;
  }

  try {
    const finalAudioBuffer = await generateSpeechBuffer(text, String(voice), Number(speed) || 1.0);
    const sanitizedTitle = sanitizeVietnameseText(title).replace(/[^\w\s-]/gi, '_').trim() || 'Audio_Truyen';

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', finalAudioBuffer.length);
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(sanitizedTitle)}.mp3"`);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(finalAudioBuffer);
  } catch (err: any) {
    console.error('Audio generation error:', err);
    res.status(500).json({ error: `Lỗi tạo audio: ${err.message || err}` });
  }
});

// Global API error handler
app.use((err: any, _req: Request, res: Response, _next: any) => {
  console.error('API Error:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: err?.message || 'Lỗi xử lý nội bộ máy chủ' });
  }
});

// Full-Stack Server Entry Point
async function startServer() {
  const isProduction = process.env.NODE_ENV === 'production';
  const httpServer = http.createServer(app);

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: {
          server: httpServer
        }
      },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.resolve(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[K Reader Full-Stack] Server listening on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer().catch((err) => {
    console.error('[K Reader Full-Stack] Server launch failed:', err);
    process.exit(1);
  });
}

export default app;
