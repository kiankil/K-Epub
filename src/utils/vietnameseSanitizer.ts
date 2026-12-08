/**
 * Vietnamese Text & Typography Sanitizer
 * 
 * Fixes notorious Vietnamese font & diacritic encoding bugs, such as:
 * - Floating backticks/accents: "thấ´y bầ`u trời vùng đầ`m lầ`y" -> "thấy bầu trời vùng đầm lầy"
 * - Dislodged combining diacritical marks (\u0300-\u036F)
 * - Decomposed Unicode (NFD) -> Precomposed Unicode (NFC)
 * - Anti-crawl zero-width characters (\u200B, \u200C, \u200D, \uFEFF)
 * - Corrupted font artifacts and rogue punctuation inside words
 */

// Regular expression matching floating accent marks often injected by anti-crawler filters
// or bad OCR/TCVN-to-Unicode conversion:
// ` (\u0060), ´ (\u00B4), ˆ (\u02C6), ˜ (\u02DC), ˊ (\u02CA), ˋ (\u02CB), ˇ (\u02C7)
const FLOATING_ACCENT_CHARS = '[\u0060\u00B4\u02C6\u02DC\u02CA\u02CB\u02C7\u02BC]';
const COMBINING_MARKS = '[\u0300-\u036F]';

// Regex for Vietnamese vowels (both lower & upper, with and without tone marks)
const VN_VOWELS = '[a-zA-Z\u00C0-\u024F\u1EA0-\u1EF9]';

export function sanitizeVietnameseText(rawText: string): string {
  if (!rawText) return '';

  let text = rawText;

  // Step 1: Remove zero-width & non-printable stealth characters
  text = text.replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '');

  // Step 2: Canonical Unicode Normalization to Form C (NFC)
  // This merges base letters + combining diacritical marks into unified characters
  text = text.normalize('NFC');

  // Step 3: Remove rogue floating accents stuck between letters (e.g. thấ´y -> thấy, bầ`u -> bầu)
  // Case A: Letter + floating accent + letter (e.g. bầ`u, đầ`m, lầ`y, thấ´y)
  const betweenLettersRegex = new RegExp(`(${VN_VOWELS})\\s*${FLOATING_ACCENT_CHARS}+\\s*(${VN_VOWELS})`, 'g');
  text = text.replace(betweenLettersRegex, '$1$2');

  // Case B: Letter + combining marks that failed to merge + letter
  const combiningBetweenRegex = new RegExp(`(${VN_VOWELS})\\s*${COMBINING_MARKS}+\\s*(${VN_VOWELS})`, 'g');
  text = text.replace(combiningBetweenRegex, '$1$2');

  // Case C: Floating accents lingering directly after a vowel (e.g. "thấy´ ", "đầm` ")
  const trailingFloatingRegex = new RegExp(`(${VN_VOWELS})${FLOATING_ACCENT_CHARS}+`, 'g');
  text = text.replace(trailingFloatingRegex, '$1');

  // Step 4: Re-run NFC normalization to ensure clean unified glyphs
  text = text.normalize('NFC');

  // Step 5: Fix double spacing caused by removed artifacts
  text = text.replace(/[ \t]{2,}/g, ' ');

  return text;
}

/**
 * Sanitizes an entire HTML document or fragment while preserving HTML structure
 * and tags, ensuring all Vietnamese text inside nodes is clean and free of font glitches.
 */
export function sanitizeVietnameseHtml(rawHtml: string): string {
  if (!rawHtml) return '';

  // First pass: replace floating accents that occur inside text between tags
  // Using a replacer that only transforms content outside of HTML tags (<...>)
  return rawHtml.replace(/(>|^)([^<]+)(<|$)/g, (_match, prefix, content, suffix) => {
    return prefix + sanitizeVietnameseText(content) + suffix;
  });
}

/**
 * Generates a clean, valid file name for EPUB downloads with full Vietnamese UTF-8 support.
 * Keeps all Vietnamese accented letters (Tiểu Tổ Tông Huyền Môn) intact,
 * and only removes characters forbidden by Windows/macOS/Linux filesystems: \ / : * ? " < > |
 */
export function sanitizeFileName(rawTitle: string, extension: string = '.epub'): string {
  const sanitized = sanitizeVietnameseText(rawTitle || 'Truyen')
    // Remove characters forbidden in filenames on Windows/Linux/macOS
    .replace(/[\\/:*?"<>|\r\n\t]+/g, ' ')
    // Replace multiple spaces with a single space
    .replace(/\s{2,}/g, ' ')
    .trim();

  const base = sanitized || 'Truyen';
  const ext = extension.startsWith('.') ? extension : `.${extension}`;
  return `${base}${ext}`;
}

