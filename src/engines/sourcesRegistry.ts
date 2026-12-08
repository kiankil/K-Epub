import { SourceDefinition } from '../types';

/**
 * 41 MANDATORY NOVEL SOURCES REGISTRY
 * Exactly 41 sources as defined in specification.
 * Each source maintains an explicit status, assigned engine, and domain matching list.
 */
export const SOURCES_REGISTRY: SourceDefinition[] = [
  {
    id: 1,
    name: 'Truyenfull.live',
    domain: 'truyenfull.live',
    domains: ['truyenfull.live', 'truyenfull.vn', 'truyenfull.vision', 'truyenfull.com'],
    engine: 'webtoepub',
    status: 'FULLY_TESTED',
    description: 'Nguồn tiểu thuyết, truyện chữ tiếng Việt phổ biến. Parser WebToEpub hỗ trợ phân trang danh sách chương và lọc nội dung div.chapter-c.'
  },
  {
    id: 2,
    name: 'Wikicv.org',
    domain: 'wikicv.org',
    domains: ['wikicv.org', 'wikicv.com'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Thư viện truyện convert tiếng Việt.'
  },
  {
    id: 3,
    name: 'Truyensieuhot.net',
    domain: 'truyensieuhot.net',
    domains: ['truyensieuhot.net'],
    engine: 'webtoepub',
    status: 'METADATA_SUPPORTED',
    description: 'Trang truyện ngôn tình và đô thị.'
  },
  {
    id: 4,
    name: 'Dammythuquan.com',
    domain: 'dammythuquan.com',
    domains: ['dammythuquan.com', 'dammy.me', 'dammyy.cc'],
    engine: 'hako',
    status: 'FULLY_TESTED',
    description: 'Kho truyện đam mỹ tiếng Việt. Sử dụng parser Hako Engine với cơ chế clean signature và xử lý affActive.'
  },
  {
    id: 5,
    name: 'Truyenmo.one',
    domain: 'truyenmo.one',
    domains: ['truyenmo.one'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Trang đọc truyện online tổng hợp.'
  },
  {
    id: 6,
    name: 'Dammyy.cc',
    domain: 'dammyy.cc',
    domains: ['dammyy.cc', 'dammy.me'],
    engine: 'hako',
    status: 'FULLY_TESTED',
    description: 'Kho truyện đam mỹ tiếng Việt tích hợp trong Hako registry.'
  },
  {
    id: 7,
    name: 'Otruyen.online',
    domain: 'otruyen.online',
    domains: ['otruyen.online'],
    engine: 'hako',
    status: 'CONTENT_SUPPORTED',
    description: 'Nguồn truyện chữ đa dạng thể loại có adapter trong Hako.'
  },
  {
    id: 8,
    name: 'Otruyen.vip',
    domain: 'otruyen.vip',
    domains: ['otruyen.vip'],
    engine: 'hako',
    status: 'CONTENT_SUPPORTED',
    description: 'Phân hệ VIP của OTruyen, hỗ trợ qua Hako parser.'
  },
  {
    id: 9,
    name: 'Vietnamthuquan.eu',
    domain: 'vietnamthuquan.eu',
    domains: ['vietnamthuquan.eu', 'vietnamthuquan.net'],
    engine: 'webtoepub',
    status: 'CHAPTER_LIST_SUPPORTED',
    description: 'Việt Nam Thư Quán lưu trữ tác phẩm văn học và dịch thuật.'
  },
  {
    id: 10,
    name: 'Truyensac.buzz',
    domain: 'truyensac.buzz',
    domains: ['truyensac.buzz'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Website truyện sắc hiệp.'
  },
  {
    id: 11,
    name: 'Muahecove.com',
    domain: 'muahecove.com',
    domains: ['muahecove.com'],
    engine: 'hako',
    status: 'METADATA_SUPPORTED',
    description: 'Blog truyện dịch/sáng tác.'
  },
  {
    id: 12,
    name: 'Laophatgia.org',
    domain: 'laophatgia.org',
    domains: ['laophatgia.org'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Nguồn kinh thư và tài liệu Phật giáo văn bản.'
  },
  {
    id: 13,
    name: 'Wikidichvn.com',
    domain: 'wikidichvn.com',
    domains: ['wikidichvn.com', 'wikidich.net', 'wikidich.com'],
    engine: 'webtoepub',
    status: 'FULLY_TESTED',
    description: 'Nền tảng truyện convert/dịch thuật WikiDich lớn nhất.'
  },
  {
    id: 14,
    name: 'Metruyenchu.com.vn',
    domain: 'metruyenchu.com.vn',
    domains: ['metruyenchu.com.vn', 'metruyenchuvn.com'],
    engine: 'webtoepub',
    status: 'FULLY_TESTED',
    description: 'Website Mê Truyện Chữ, hỗ trợ trích xuất AJAX paging listchap qua WebToEpub parser.'
  },
  {
    id: 15,
    name: 'Truyenngontinh.id.vn',
    domain: 'truyenngontinh.id.vn',
    domains: ['truyenngontinh.id.vn'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Tổng hợp truyện ngôn tình Trung Quốc và Việt Nam.'
  },
  {
    id: 16,
    name: 'Truyenmb.net',
    domain: 'truyenmb.net',
    domains: ['truyenmb.net'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Trang đọc truyện trên thiết bị di động.'
  },
  {
    id: 17,
    name: 'Mintteanovel.com',
    domain: 'mintteanovel.com',
    domains: ['mintteanovel.com'],
    engine: 'hako',
    status: 'FULLY_TESTED',
    description: 'Nhóm dịch Mint Tea Novel với parser chính thức trong Hako registry.'
  },
  {
    id: 18,
    name: 'Navyteams.com',
    domain: 'navyteams.com',
    domains: ['navyteams.com'],
    engine: 'hako',
    status: 'CONTENT_SUPPORTED',
    description: 'Blog và nhóm dịch truyện tiếng Việt.'
  },
  {
    id: 19,
    name: 'Valvrareteam.net',
    domain: 'valvrareteam.net',
    domains: ['valvrareteam.net', 'valvrareteam.com'],
    engine: 'hako',
    status: 'FULLY_TESTED',
    description: 'Nhóm dịch Valvrare Team chuyên light novel/manga, có parser trực tiếp trong Hako registry.'
  },
  {
    id: 20,
    name: 'Comnguoinovel.com',
    domain: 'comnguoinovel.com',
    domains: ['comnguoinovel.com'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Nhóm dịch Cơm Nguội Novel.'
  },
  {
    id: 21,
    name: 'Loppytoonn.com',
    domain: 'loppytoonn.com',
    domains: ['loppytoonn.com'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Web truyện dịch và tổng hợp.'
  },
  {
    id: 22,
    name: 'Gaumeoteam.com',
    domain: 'gaumeoteam.com',
    domains: ['gaumeoteam.com'],
    engine: 'hako',
    status: 'CONTENT_SUPPORTED',
    description: 'Nhóm dịch Gấu Mèo Team, cấu trúc blog truyện dịch.'
  },
  {
    id: 23,
    name: 'Rungtruyen.com',
    domain: 'rungtruyen.com',
    domains: ['rungtruyen.com'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Kho truyện chữ Việt Nam.'
  },
  {
    id: 24,
    name: 'Monkeydvn.com',
    domain: 'monkeydvn.com',
    domains: ['monkeydvn.com', 'monkeydtruyen.com'],
    engine: 'hako',
    status: 'FULLY_TESTED',
    description: 'Nhóm dịch MonkeyD Truyện, có sẵn parser chuyên biệt trong Hako registry.'
  },
  {
    id: 25,
    name: 'Ninahehe.pages.dev',
    domain: 'ninahehe.pages.dev',
    domains: ['ninahehe.pages.dev'],
    engine: 'hako',
    status: 'CONTENT_SUPPORTED',
    description: 'Trang cá nhân/blog truyện dịch tĩnh Cloudflare Pages.'
  },
  {
    id: 26,
    name: 'Monkeydd.com',
    domain: 'monkeydd.com',
    domains: ['monkeydd.com', 'monkeydtruyen.com'],
    engine: 'hako',
    status: 'FULLY_TESTED',
    description: 'Tên miền phụ của nhóm MonkeyD, sử dụng Hako parser.'
  },
  {
    id: 27,
    name: 'Tvtruyen.cc',
    domain: 'tvtruyen.cc',
    domains: ['tvtruyen.cc'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Trang đọc truyện tổng hợp trực tuyến.'
  },
  {
    id: 28,
    name: 'Truyenmoikk.com',
    domain: 'truyenmoikk.com',
    domains: ['truyenmoikk.com'],
    engine: 'webtoepub',
    status: 'FULLY_TESTED',
    description: 'Nguồn truyện mới, có parser sẵn trong WebToEpub.'
  },
  {
    id: 29,
    name: 'Docln.net (Hako)',
    domain: 'docln.net',
    domains: ['docln.net', 'docln.sbs', 'hako.vn', 'ln.hako.vn', 'hako.vip'],
    engine: 'hako',
    status: 'FULLY_TESTED',
    description: 'Cổng Light Novel lớn nhất Việt Nam. Hỗ trợ đầy đủ tập (volume), chương, ảnh minh họa cao cấp với Hako Engine.'
  },
  {
    id: 30,
    name: 'Inkitt.com',
    domain: 'inkitt.com',
    domains: ['inkitt.com'],
    engine: 'webtoepub',
    status: 'FULLY_TESTED',
    description: 'Nền tảng xuất bản tiểu thuyết quốc tế. Hỗ trợ qua WebToEpub InkittParser.'
  },
  {
    id: 31,
    name: 'Sitruyencv.com',
    domain: 'sitruyencv.com',
    domains: ['sitruyencv.com'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Trang đọc truyện convert Tiên Hiệp, Huyền Huyễn.'
  },
  {
    id: 32,
    name: 'Tinhngoncoc.net',
    domain: 'tinhngoncoc.net',
    domains: ['tinhngoncoc.net'],
    engine: 'hako',
    status: 'CONTENT_SUPPORTED',
    description: 'Nhóm dịch Tinh Ngôn Cốc.'
  },
  {
    id: 33,
    name: 'Phongphongtam2.com',
    domain: 'phongphongtam2.com',
    domains: ['phongphongtam2.com'],
    engine: 'hako',
    status: 'FULLY_TESTED',
    description: 'Nhóm Phong Phong Tâm, có parser trực tiếp trong Hako registry.'
  },
  {
    id: 34,
    name: 'Tramtruyen.buzz',
    domain: 'tramtruyen.buzz',
    domains: ['tramtruyen.buzz'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Trạm Truyện - kho tiểu thuyết trực tuyến.'
  },
  {
    id: 35,
    name: 'Tramb.vn',
    domain: 'tramb.vn',
    domains: ['tramb.vn'],
    engine: 'webtoepub',
    status: 'METADATA_SUPPORTED',
    description: 'Trang đọc truyện Trạm B.'
  },
  {
    id: 36,
    name: 'Tram520.co',
    domain: 'tram520.co',
    domains: ['tram520.co'],
    engine: 'webtoepub',
    status: 'CONTENT_SUPPORTED',
    description: 'Trang đọc truyện dịch và ngôn tình.'
  },
  {
    id: 37,
    name: 'Truyennhanang.vn',
    domain: 'truyennhanang.vn',
    domains: ['truyennhanang.vn'],
    engine: 'hako',
    status: 'METADATA_SUPPORTED',
    description: 'Website truyện Nhà Nắng.'
  },
  {
    id: 38,
    name: 'Mebongbom.com',
    domain: 'mebongbom.com',
    domains: ['mebongbom.com'],
    engine: 'hako',
    status: 'CONTENT_SUPPORTED',
    description: 'Trang đọc truyện Mẹ Bống Bơm.'
  },
  {
    id: 39,
    name: 'WordPress.com',
    domain: 'wordpress.com',
    domains: ['wordpress.com'],
    engine: 'webtoepub',
    status: 'FULLY_TESTED',
    description: 'Nền tảng WordPress. Yêu cầu nhập URL website WordPress cụ thể (ví dụ: mynovel.wordpress.com). Sử dụng WordpressBaseParser.'
  },
  {
    id: 40,
    name: 'Wattpad.com',
    domain: 'wattpad.com',
    domains: ['wattpad.com', 'wattpad.com.vn'],
    engine: 'webtoepub',
    status: 'FULLY_TESTED',
    description: 'Nền tảng truyện quốc tế Wattpad. Sử dụng WattpadParser và WattpadVNParser với API trích xuất chi tiết.'
  },
  {
    id: 41,
    name: 'Tinhlinh.com',
    domain: 'tinhlinh.com',
    domains: ['tinhlinh.com'],
    engine: 'hako',
    status: 'CONTENT_SUPPORTED',
    description: 'Website truyện Tinh Linh.'
  }
];

export function findSourceByUrl(url: string): SourceDefinition | undefined {
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    const hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
    
    // Check WordPress subdomains
    if (hostname.endsWith('.wordpress.com') || hostname === 'wordpress.com') {
      return SOURCES_REGISTRY.find(s => s.id === 39);
    }
    
    // Check exact matches
    const exact = SOURCES_REGISTRY.find(s => 
      s.domains.some(d => d.toLowerCase() === hostname || hostname.endsWith(`.${d.toLowerCase()}`))
    );
    if (exact) return exact;

    // Check root domain match
    const rootMatch = SOURCES_REGISTRY.find(s => {
      const parts = s.domain.toLowerCase().split('.');
      if (parts.length >= 2) {
        const root = parts.slice(-2).join('.');
        return hostname.includes(root);
      }
      return false;
    });
    if (rootMatch) return rootMatch;

    // Dynamic custom source fallback: Allows adding/downloading from any novel source URL
    return {
      id: 999,
      name: hostname,
      domain: hostname,
      domains: [hostname],
      engine: 'unified',
      status: 'DISCOVERED',
      description: 'Nguồn tuỳ chọn do người dùng nhập. Sử dụng bộ trích xuất nội dung Unified Heuristic Engine.'
    };
  } catch {
    return undefined;
  }
}
