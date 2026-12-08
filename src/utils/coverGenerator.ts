/**
 * Fallback Book Cover Generator using HTML Canvas
 * Generates an elegant, high-resolution (600x900) JPEG book cover
 * whenever an online novel does not have a cover or image download fails.
 */

export async function generateFallbackBookCover(title: string, author: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 900;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    // Basic fallback if context is not available
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900">
      <rect width="600" height="900" fill="#0f172a"/>
      <text x="300" y="450" fill="#ffffff" font-size="32" text-anchor="middle">${title}</text>
    </svg>`;
    return new Blob([svg], { type: 'image/svg+xml' });
  }

  // 1. Background Gradient (Deep Indigo / Slate Luxury Theme)
  const grad = ctx.createLinearGradient(0, 0, 600, 900);
  grad.addColorStop(0, '#1e1b4b'); // deep indigo
  grad.addColorStop(0.4, '#0f172a'); // slate 900
  grad.addColorStop(1, '#020617'); // slate 950
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 600, 900);

  // 2. Subtle radial glow in the upper-center
  const radialGlow = ctx.createRadialGradient(300, 260, 20, 300, 260, 280);
  radialGlow.addColorStop(0, 'rgba(99, 102, 241, 0.25)');
  radialGlow.addColorStop(1, 'rgba(99, 102, 241, 0)');
  ctx.fillStyle = radialGlow;
  ctx.fillRect(0, 0, 600, 900);

  // 3. Elegant Decorative Double Borders
  ctx.strokeStyle = '#6366f1';
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 30, 540, 840);

  ctx.strokeStyle = 'rgba(165, 180, 252, 0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(40, 40, 520, 820);

  // 4. Header Badge / Category
  ctx.fillStyle = '#a5b4fc';
  ctx.font = 'bold 16px "Times New Roman", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('K READER • TUYỂN TẬP ĐẶC SẮC', 300, 110);

  ctx.strokeStyle = '#6366f1';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(220, 130);
  ctx.lineTo(380, 130);
  ctx.stroke();

  // 5. Book Title with Word Wrap
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 36px "Times New Roman", Georgia, serif';
  ctx.textAlign = 'center';

  const cleanTitle = title || 'Tiểu Thuyết';
  const words = cleanTitle.split(' ');
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const metrics = ctx.measureText(testLine);
    if (metrics.width > 460) {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  if (currentLine) lines.push(currentLine);

  // Vertical center calculation for title
  const startY = 320 - (lines.length * 24);
  lines.forEach((line, idx) => {
    // Text shadow for title
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 4;
    ctx.fillText(line, 300, startY + (idx * 52));
  });

  // Reset shadow
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;

  // 6. Divider line below title
  const dividerY = startY + (lines.length * 52) + 40;
  ctx.strokeStyle = 'rgba(99, 102, 241, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(180, dividerY);
  ctx.lineTo(420, dividerY);
  ctx.stroke();

  // 7. Author Name
  ctx.fillStyle = '#cbd5e1';
  ctx.font = 'italic 22px "Times New Roman", Georgia, serif';
  ctx.fillText(`Tác giả: ${author || 'Đang cập nhật'}`, 300, dividerY + 60);

  // 8. Bottom Seal / Watermark
  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('ĐỊNH DẠNG EPUB CHUẨN • HỖ TRỢ ĐỌC OFFLINE', 300, 810);

  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          // Fallback minimal blob
          resolve(new Blob([], { type: 'image/jpeg' }));
        }
      },
      'image/jpeg',
      0.92
    );
  });
}

/**
 * Normalizes any image Blob (WebP, PNG, AVIF, JPEG) into a pristine 100% compliant baseline JPEG.
 * This ensures that EPUB readers, Calibre, Windows Explorer, and Android/iOS thumbnail handlers
 * can always decode the cover image and display it as the file thumbnail.
 */
export async function normalizeCoverToJpeg(blob: Blob): Promise<Blob> {
  return new Promise((resolve) => {
    try {
      const img = new Image();
      const objectUrl = URL.createObjectURL(blob);
      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        try {
          const canvas = document.createElement('canvas');
          const width = img.naturalWidth || 600;
          const height = img.naturalHeight || 900;
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(blob);
            return;
          }
          // White background in case source image had transparency
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, width, height);
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(
            (jpegBlob) => {
              if (jpegBlob && jpegBlob.size > 500) {
                resolve(jpegBlob);
              } else {
                resolve(blob);
              }
            },
            'image/jpeg',
            0.95
          );
        } catch {
          resolve(blob);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        resolve(blob);
      };
      img.src = objectUrl;
    } catch {
      resolve(blob);
    }
  });
}

