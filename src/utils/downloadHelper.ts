/**
 * Safe Browser Download Utility
 * 
 * Fixes Chrome/Edge/Firefox "Failed - Network error" / "Download failed" (Lỗi Failed)
 * caused by premature URL.revokeObjectURL(), iframe sandboxing, or invalid MIME types.
 */
import { sanitizeFileName } from './vietnameseSanitizer';

// Global registry of created object URLs to prevent garbage collection during active download
const activeDownloadUrls = new Set<string>();

export function downloadBlobSafely(blob: Blob, rawFileName: string, extension: string = '.epub'): boolean {
  try {
    if (!blob || blob.size === 0) {
      console.error('downloadBlobSafely: Blob is empty or invalid');
      return false;
    }

    const cleanName = sanitizeFileName(rawFileName, extension);

    // Create a new Blob with explicit MIME type to prevent browser download refusal
    let mimeType = blob.type;
    if (extension === '.epub') {
      mimeType = 'application/epub+zip';
    } else if (extension === '.mp3') {
      mimeType = 'audio/mpeg';
    } else if (extension === '.jpg' || extension === '.jpeg') {
      mimeType = 'image/jpeg';
    }

    const normalizedBlob = new Blob([blob], { type: mimeType });
    const url = URL.createObjectURL(normalizedBlob);
    activeDownloadUrls.add(url);

    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = cleanName;
    a.setAttribute('download', cleanName);
    a.rel = 'noopener';

    document.body.appendChild(a);

    // Trigger click on a clean microtask
    setTimeout(() => {
      try {
        a.click();
      } catch (clickErr) {
        console.warn('Standard a.click failed, trying MouseEvent:', clickErr);
        const evt = new MouseEvent('click', { bubbles: true, cancelable: true, view: window });
        a.dispatchEvent(evt);
      } finally {
        setTimeout(() => {
          if (document.body.contains(a)) {
            document.body.removeChild(a);
          }
        }, 1000);
      }
    }, 50);

    // CRITICAL FIX: Do NOT revoke the object URL after 2 seconds!
    // Revoking prematurely causes Chrome to abort writing large files (like 7MB EPUBs)
    // and displays "Failed - Network error". Keep URL alive for 5 minutes before cleanup.
    setTimeout(() => {
      activeDownloadUrls.delete(url);
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }, 300000); // 5 minutes

    return true;
  } catch (err) {
    console.error('Failed to trigger download:', err);
    return false;
  }
}
