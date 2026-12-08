/**
 * Chapter Classifier & Natural Reading Order Sorter
 * 
 * Accurately classifies novel chapters into:
 * - 'prologue' (Mở đầu, Lời mở đầu, Tiết tử, Dẫn nhập, Văn án, Prologue)
 * - 'main' (Chương 1, Chương 2... Hồi 1, Chapter 1, Thứ 1 chương)
 * - 'epilogue' (Phiên ngoại, Ngoại truyện, Lời bạt, Hậu truyện, Epilogue)
 * 
 * Solves:
 * 1. Websites that display chapters in reverse order (newest first e.g. Chương 596 -> Chương 1).
 * 2. Placing "Mở đầu / Tiết tử" before Chương 1.
 * 3. Natural numerical sorting so Chương 2 comes before Chương 10 (not alphabetical 1, 10, 2).
 * 4. Placing "Phiên ngoại / Ngoại truyện" after the main storyline.
 */

export type ChapterType = 'prologue' | 'main' | 'epilogue' | 'other';

export interface ClassifiedChapterInfo {
  type: ChapterType;
  typeLabel: string; // "Mở đầu", "Chính văn", "Phiên ngoại"
  chapterNumber: number | null;
  sortKey: number;
  cleanTitle: string;
}

export function parseChapterInfo(rawTitle: string, originalIndex: number = 0): ClassifiedChapterInfo {
  const title = (rawTitle || '').trim();
  const lower = title.toLowerCase();

  // 1. Prologue detection
  const isPrologue = /^(mở\s*đầu|lời\s*mở\s*đầu|tiết\s*tử|dẫn\s*nhập|văn\s*án|giới\s*thiệu|khởi\s*đầu|prologue|chương\s*0\b|hồi\s*0\b|chap\s*0\b)/i.test(title) ||
    lower === 'mở đầu' || lower === 'lời mở đầu' || lower === 'tiết tử' || lower === 'văn án' || lower === 'prologue';

  // 2. Epilogue / Side story detection
  const isEpilogue = /(phiên\s*ngoại|ngoại\s*truyện|hậu\s*truyện|lời\s*bạt|epilogue|vĩ\s*thanh)/i.test(title);

  // 3. Extract chapter number
  let chapterNumber: number | null = null;

  // Patterns for chapter numbers
  const patterns = [
    /chương\s*(\d+(?:\.\d+)?)/i,
    /hồi\s*(\d+(?:\.\d+)?)/i,
    /chapter\s*(\d+(?:\.\d+)?)/i,
    /chap\s*(\d+(?:\.\d+)?)/i,
    /thứ\s*(\d+)\s*chương/i,
    /tập\s*\d+\s*[-:]\s*chương\s*(\d+)/i,
    /quyển\s*\d+\s*[-:]\s*chương\s*(\d+)/i,
    /c\s*(\d+)\b/i,
    /^(\d+)[\s:.-]/
  ];

  for (const pat of patterns) {
    const match = title.match(pat);
    if (match && match[1]) {
      const parsed = parseFloat(match[1]);
      if (!isNaN(parsed)) {
        chapterNumber = parsed;
        break;
      }
    }
  }

  // Determine type & sortKey
  if (isPrologue) {
    return {
      type: 'prologue',
      typeLabel: 'Mở đầu',
      chapterNumber: chapterNumber ?? 0,
      sortKey: 0 + (chapterNumber !== null && chapterNumber > 0 ? chapterNumber * 0.01 : 0),
      cleanTitle: title
    };
  }

  if (isEpilogue) {
    const epNum = chapterNumber ?? (originalIndex > 0 ? originalIndex : 1);
    return {
      type: 'epilogue',
      typeLabel: 'Phiên ngoại',
      chapterNumber,
      sortKey: 10_000_000 + epNum,
      cleanTitle: title
    };
  }

  if (chapterNumber !== null) {
    return {
      type: 'main',
      typeLabel: `Chương ${chapterNumber}`,
      chapterNumber,
      sortKey: 10_000 + chapterNumber,
      cleanTitle: title
    };
  }

  return {
    type: 'other',
    typeLabel: 'Nội dung',
    chapterNumber: null,
    sortKey: 500_000 + originalIndex,
    cleanTitle: title
  };
}

/**
 * Checks whether the incoming chapter list from a website is in descending order
 * (e.g. Chapter 596 first, Chapter 1 last).
 */
export function isDescendingOrder(chapters: Array<{ title: string; index?: number }>): boolean {
  if (chapters.length < 3) return false;

  const validNumbers: Array<{ arrayIndex: number; num: number }> = [];
  for (let i = 0; i < chapters.length; i++) {
    const info = parseChapterInfo(chapters[i].title, i);
    if (info.chapterNumber !== null && info.type === 'main') {
      validNumbers.push({ arrayIndex: i, num: info.chapterNumber });
    }
  }

  if (validNumbers.length < 3) return false;

  // Compare first 20% vs last 20%
  const sampleHead = validNumbers.slice(0, Math.min(5, validNumbers.length));
  const sampleTail = validNumbers.slice(-Math.min(5, validNumbers.length));

  const avgHead = sampleHead.reduce((acc, c) => acc + c.num, 0) / sampleHead.length;
  const avgTail = sampleTail.reduce((acc, c) => acc + c.num, 0) / sampleTail.length;

  return avgHead > avgTail;
}

/**
 * Sorts chapters into natural reading order:
 * 1. Prologue / Mở đầu (Index 1)
 * 2. Main Chapters (Chương 1, Chương 2 ... Chương N)
 * 3. Epilogue / Phiên ngoại
 * 
 * Automatically corrects reverse-order websites.
 */
export function sortChaptersInReadingOrder<T extends { title: string; url: string; id?: string; index?: number }>(
  rawChapters: T[],
  options?: { forceAscending?: boolean; reverse?: boolean }
): Array<T & { classification: ClassifiedChapterInfo }> {
  if (!rawChapters || rawChapters.length === 0) return [];

  // Step 1: Detect if website rendered chapters backwards (newest first)
  const isDescending = isDescendingOrder(rawChapters);

  // If descending and not explicitly asking to reverse, flip initially
  let workingList = [...rawChapters];
  if (isDescending && !options?.reverse) {
    workingList.reverse();
  } else if (options?.reverse) {
    workingList.reverse();
  }

  // Step 2: Parse and attach classification
  const classified = workingList.map((chap, idx) => {
    const info = parseChapterInfo(chap.title, idx);
    return {
      ...chap,
      classification: info,
      _originalOrder: idx
    };
  });

  // Step 3: Natural sort using sortKey
  classified.sort((a, b) => {
    if (a.classification.sortKey !== b.classification.sortKey) {
      return a.classification.sortKey - b.classification.sortKey;
    }
    return a._originalOrder - b._originalOrder;
  });

  // Step 4: Re-assign sequential indices (1..N)
  return classified.map((chap, newIdx) => {
    const cleanIndex = newIdx + 1;
    return {
      ...chap,
      id: `chap-${cleanIndex}`,
      index: cleanIndex
    };
  });
}
