/**
 * Unified EPUB Generator using JSZip
 * Produces compliant EPUB 3 files with UTF-8 Vietnamese support,
 * OPF, NCX, NAV, XHTML chapters, cover, and embedded illustrations.
 */
import JSZip from 'jszip';
import { NovelMetadata, ExtractedChapterContent } from '../types';

export interface GenerateEpubOptions {
  metadata: NovelMetadata;
  chapters: Array<{
    title: string;
    content: ExtractedChapterContent;
  }>;
  coverBlob?: Blob;
  onProgress?: (percent: number, stepText: string) => void;
}

export async function generateCompliantEpub(options: GenerateEpubOptions): Promise<Blob> {
  const { metadata, chapters, coverBlob, onProgress } = options;
  const zip = new JSZip();

  onProgress?.(5, 'Chuẩn bị cấu trúc EPUB...');

  // 1. mimetype: MUST be first and UNCOMPRESSED (store)
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });

  // 2. META-INF/container.xml
  const containerXml = `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`;
  zip.file('META-INF/container.xml', containerXml);

  const oebps = zip.folder('OEBPS')!;
  const textFolder = oebps.folder('Text')!;
  const imagesFolder = oebps.folder('Images')!;
  const stylesFolder = oebps.folder('Styles')!;

  // 3. CSS Stylesheet with distinct book title, chapter title and illustrations (Vietnamese typography optimized)
  const styleCss = `
@charset "utf-8";
body {
  margin: 5% 5%;
  padding: 0;
  text-align: justify;
  line-height: 1.85;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Palatino Linotype", Palatino, "Charter", "Georgia", "Times New Roman", serif;
  font-size: 1.1em;
  color: #1a1a1a;
  background-color: transparent;
  text-rendering: optimizeLegibility;
  -webkit-font-smoothing: antialiased;
}
.novel-breadcrumb {
  font-size: 0.85em;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: #64748b;
  text-align: center;
  margin-bottom: 0.4em;
  font-weight: 600;
}
.chapter-title {
  text-align: center;
  font-weight: bold;
  font-size: 1.4em;
  line-height: 1.35;
  margin-top: 0.2em;
  margin-bottom: 1.8em;
  padding-bottom: 0.8em;
  border-bottom: 1px solid #cbd5e1;
  color: #0f172a;
}
p {
  margin: 0.8em 0;
  text-indent: 1.5em;
}
img {
  max-width: 100%;
  height: auto;
  display: block;
  margin: 1.5em auto;
  border-radius: 6px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
}
.cover-container {
  text-align: center;
  padding: 2em 0;
}
.cover-image {
  max-width: 90%;
  max-height: 90vh;
  margin: 0 auto;
}
.novel-info-block {
  text-align: center;
  margin: 2em auto;
  padding: 1.8em;
  background: #f8fafc;
  border-radius: 12px;
  border: 1px solid #e2e8f0;
}
.novel-info-block h1 {
  font-size: 1.8em;
  color: #0f172a;
  margin-bottom: 0.5em;
}
.novel-description {
  margin: 2em auto;
  padding: 1.5em;
  background: #ffffff;
  border-left: 4px solid #6366f1;
  line-height: 1.8;
}
`;
  stylesFolder.file('style.css', styleCss);

  // 4. Handle Cover Image & Metadata
  let hasCover = false;
  let coverFilename = 'cover.jpg';
  let coverMime = 'image/jpeg';

  if (coverBlob) {
    try {
      const coverBuffer = await coverBlob.arrayBuffer();
      coverFilename = 'cover.jpg';
      coverMime = 'image/jpeg';

      // 1. Standard EPUB 3 Images directory referenced by manifest
      imagesFolder.file(coverFilename, coverBuffer);
      // 2. OEBPS root cover.jpg (read by Calibre, Kobo, and older EPUB 2 readers)
      oebps.file(coverFilename, coverBuffer);
      // 3. Zip root cover.jpg (read by fast thumbnail indexers and OS file managers)
      zip.file(coverFilename, coverBuffer);

      hasCover = true;

      // Cover XHTML with epub:type="cover" (Full bleed, viewport-friendly)
      const coverXhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="vi">
<head>
  <title>Bìa sách - ${escapeXml(metadata.title)}</title>
  <style type="text/css">
    @page { margin: 0; padding: 0; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      text-align: center;
      background-color: #020617;
    }
    .cover-wrapper {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    img.cover-image {
      max-width: 100%;
      max-height: 100vh;
      width: auto;
      height: auto;
      display: block;
      margin: 0 auto;
      object-fit: contain;
    }
  </style>
</head>
<body epub:type="cover">
  <div class="cover-wrapper">
    <img src="../Images/${coverFilename}" alt="Bìa sách" class="cover-image"/>
  </div>
</body>
</html>`;
      textFolder.file('cover.xhtml', coverXhtml);
    } catch {
      hasCover = false;
    }
  }

  // 5. Book Info / Title Page (Omits web source as requested, includes complete title, author, genres, synopsis)
  const descriptionHtml = metadata.description
    ? metadata.description
        .split(/\r?\n+/)
        .map(line => line.trim())
        .filter(Boolean)
        .map(para => `<p>${escapeXml(para)}</p>`)
        .join('\n    ')
    : '';

  const titleXhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="vi">
<head>
  <title>${escapeXml(metadata.title)} - Thông tin tác phẩm</title>
  <link rel="stylesheet" type="text/css" href="../Styles/style.css"/>
</head>
<body>
  <div class="novel-info-block">
    <h1>${escapeXml(metadata.title)}</h1>
    ${metadata.author ? `<p><strong>Tác giả:</strong> ${escapeXml(metadata.author)}</p>` : ''}
    ${metadata.genres && metadata.genres.length > 0 ? `<p><strong>Thể loại:</strong> ${escapeXml(metadata.genres.join(', '))}</p>` : ''}
    <p><strong>Tổng số chương:</strong> ${chapters.length} chương</p>
    <p><strong>Ngày tạo EPUB:</strong> ${new Date().toLocaleDateString('vi-VN')}</p>
  </div>
  ${
    descriptionHtml
      ? `<div class="novel-description"><h2>Văn án &amp; Giới thiệu tác phẩm</h2>\n    ${descriptionHtml}\n  </div>`
      : ''
  }
</body>
</html>`;
  textFolder.file('info.xhtml', titleXhtml);

  // 6. Process Chapters and Illustrations
  const manifestItems: string[] = [
    '<item id="style" href="Styles/style.css" media-type="text/css"/>',
    '<item id="info" href="Text/info.xhtml" media-type="application/xhtml+xml"/>'
  ];
  const spineItems: string[] = ['<itemref idref="info"/>'];
  const tocEntries: string[] = [
    `<navPoint id="navPoint-info" playOrder="1">
      <navLabel><text>Thông tin truyện</text></navLabel>
      <content src="Text/info.xhtml"/>
    </navPoint>`
  ];
  const navListItems: string[] = ['<li><a href="Text/info.xhtml">Thông tin truyện</a></li>'];

  if (hasCover) {
    manifestItems.unshift(
      `<item id="cover-image" href="Images/${coverFilename}" media-type="${coverMime}" properties="cover-image"/>`,
      '<item id="cover" href="Text/cover.xhtml" media-type="application/xhtml+xml"/>'
    );
    spineItems.unshift('<itemref idref="cover"/>');
  }

  const total = chapters.length;
  for (let i = 0; i < total; i++) {
    const chap = chapters[i];
    const chapIndex = i + 1;
    const fileId = `chapter_${chapIndex}`;
    const fileName = `${fileId}.xhtml`;

    onProgress?.(
      15 + Math.round((chapIndex / total) * 70),
      `Đóng gói chương ${chapIndex}/${total}: ${chap.title}`
    );

    let chapterBodyContent = chap.content.htmlContent;

    // Download and embed illustration images inside chapter if any
    if (chap.content.images && chap.content.images.length > 0) {
      for (const imgItem of chap.content.images) {
        try {
          const imgRes = await fetch(`/api/proxy-image?url=${encodeURIComponent(imgItem.originalUrl)}`);
          if (imgRes.ok) {
            const imgBuffer = await imgRes.arrayBuffer();
            imagesFolder.file(imgItem.localId, imgBuffer);
            manifestItems.push(
              `<item id="${imgItem.localId.replace(/[^\w-]/g, '_')}" href="Images/${imgItem.localId}" media-type="${imgItem.mimeType}"/>`
            );

            // Replace image URL with local relative EPUB path
            const escapedUrl = imgItem.originalUrl.replace(/([.*+?^${}()|[\]/\\])/g, '\\$1');
            chapterBodyContent = chapterBodyContent.replace(
              new RegExp(`src=["']${escapedUrl}["']`, 'gi'),
              `src="../Images/${imgItem.localId}"`
            );
          }
        } catch (imgErr) {
          console.warn(`Failed to embed illustration ${imgItem.originalUrl}:`, imgErr);
        }
      }
    }

    // Write chapter XHTML
    const chapterHtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="vi">
<head>
  <title>${escapeXml(metadata.title)} - ${escapeXml(chap.title)}</title>
  <link rel="stylesheet" type="text/css" href="../Styles/style.css"/>
</head>
<body>
  <div class="chapter-content">
    <div class="novel-breadcrumb">${escapeXml(metadata.title)}</div>
    <h2 class="chapter-title">${escapeXml(chap.title)}</h2>
    ${cleanHtmlForXhtml(chapterBodyContent)}
  </div>
</body>
</html>`;

    textFolder.file(fileName, chapterHtml);

    manifestItems.push(`<item id="${fileId}" href="Text/${fileName}" media-type="application/xhtml+xml"/>`);
    spineItems.push(`<itemref idref="${fileId}"/>`);

    const playOrder = (hasCover ? 2 : 1) + chapIndex;
    tocEntries.push(
      `<navPoint id="navPoint-${fileId}" playOrder="${playOrder}">
        <navLabel><text>${escapeXml(chap.title)}</text></navLabel>
        <content src="Text/${fileName}"/>
      </navPoint>`
    );
    navListItems.push(`<li><a href="Text/${fileName}">${escapeXml(chap.title)}</a></li>`);
  }

  // 7. EPUB 3 Navigation Document (nav.xhtml)
  const navXhtml = `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="vi">
<head>
  <title>Mục lục - ${escapeXml(metadata.title)}</title>
  <link rel="stylesheet" type="text/css" href="Styles/style.css"/>
</head>
<body>
  <nav epub:type="toc" id="toc">
    <h1>Mục lục</h1>
    <ol>
      ${navListItems.join('\n      ')}
    </ol>
  </nav>
</body>
</html>`;
  oebps.file('nav.xhtml', navXhtml);
  manifestItems.push('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>');

  // 8. EPUB 2 NCX Table of Contents (for maximum compatibility with legacy ereaders)
  const bookUuid = `urn:uuid:${generateSimpleUuid(metadata.title + metadata.url)}`;
  const ncxContent = `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1">
  <head>
    <meta name="dtb:uid" content="${bookUuid}"/>
    <meta name="dtb:depth" content="1"/>
    <meta name="dtb:totalPageCount" content="0"/>
    <meta name="dtb:maxPageNumber" content="0"/>
  </head>
  <docTitle>
    <text>${escapeXml(metadata.title)}</text>
  </docTitle>
  <docAuthor>
    <text>${escapeXml(metadata.author || 'Tác giả')}</text>
  </docAuthor>
  <navMap>
    ${tocEntries.join('\n    ')}
  </navMap>
</ncx>`;
  oebps.file('toc.ncx', ncxContent);
  manifestItems.push('<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>');

  // 9. content.opf (Package Document)
  const dateIso = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  const opfContent = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf">
    <dc:identifier id="BookId">${bookUuid}</dc:identifier>
    <dc:title>${escapeXml(metadata.title)}</dc:title>
    <dc:creator>${escapeXml(metadata.author || 'Đang cập nhật')}</dc:creator>
    <dc:language>vi</dc:language>
    <dc:publisher>K Reader Web Collector</dc:publisher>
    <dc:date>${dateIso}</dc:date>
    ${metadata.description ? `<dc:description>${escapeXml(metadata.description)}</dc:description>` : ''}
    ${metadata.genres && metadata.genres.length > 0 ? `<dc:subject>${escapeXml(metadata.genres.join(', '))}</dc:subject>` : ''}
    <meta property="dcterms:modified">${dateIso}</meta>
    ${hasCover ? '<meta name="cover" content="cover-image"/>' : ''}
  </metadata>
  <manifest>
    ${manifestItems.join('\n    ')}
  </manifest>
  <spine toc="ncx">
    ${spineItems.join('\n    ')}
  </spine>
  ${hasCover ? `
  <guide>
    <reference type="cover" title="Bìa sách" href="Text/cover.xhtml"/>
  </guide>` : ''}
</package>`;
  oebps.file('content.opf', opfContent);

  onProgress?.(92, 'Nén dữ liệu EPUB...');

  const blob = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/epub+zip',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 }
  });

  onProgress?.(100, 'Tạo EPUB hoàn tất!');
  return blob;
}

function escapeXml(unsafe: string): string {
  if (!unsafe) return '';
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cleanHtmlForXhtml(html: string): string {
  if (!html) return '<p>Nội dung đang được cập nhật.</p>';

  // Clean unclosed tags and format properly
  let cleaned = html
    .replace(/<br\s*>/gi, '<br/>')
    .replace(/<hr\s*>/gi, '<hr/>')
    .replace(/&nbsp;/gi, '&#160;')
    .replace(/<img([^>]*?)(?<!\/)>/gi, '<img$1 />');

  // Strip duplicate h1 or h2 that duplicates chapter title
  cleaned = cleaned.replace(/<h[12][^>]*class=["'][^"']*chapter-title[^"']*["'][^>]*>.*?<\/h[12]>/gi, '');

  // Wrap loose text or ensure tags
  if (!cleaned.includes('<p>') && !cleaned.includes('<div>')) {
    cleaned = cleaned
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0)
      .map((line) => `<p>${escapeXml(line)}</p>`)
      .join('\n');
  }

  return cleaned;
}

function generateSimpleUuid(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash << 5) - hash + seed.charCodeAt(i);
    hash |= 0;
  }
  const hex = Math.abs(hash).toString(16).padStart(8, '0');
  return `00000000-0000-4000-8000-${hex.padEnd(12, '0')}`;
}
