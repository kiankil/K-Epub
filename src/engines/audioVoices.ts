export interface VieNeuVoice {
  id: string;
  name: string;
  speaker: string;
  gender: 'male' | 'female';
  region: 'Bắc' | 'Nam' | 'Trung' | 'Toàn quốc';
  badge: string;
  description: string;
  bestFor: string;
  sampleUrl?: string;
  sampleQuote?: string;
  pitch: number;
  ffmpegFilter?: string;
}

export const VIENEU_VOICES: VieNeuVoice[] = [
  {
    id: 'vieneu-binh',
    name: 'Bình (Nam - Miền Bắc Trầm Ấm)',
    speaker: 'Bình',
    gender: 'male',
    region: 'Bắc',
    badge: 'Tự Nhiên',
    description: 'Giọng nam miền Bắc đĩnh đạc, ấm áp, rõ chữ, truyền cảm, phong thái trưởng thành tự nhiên.',
    bestFor: 'Đô thị, hiện đại, lịch sử, nhân vật nam chín chắn',
    sampleUrl: '/assets/vieneu/binh-nam-bac.wav',
    sampleQuote: 'Anh chỉ muốn được nhìn nhận như là một huấn luyện viên.',
    pitch: 1.00,
    ffmpegFilter: 'equalizer=f=180:t=q:w=1.2:g=1.8,equalizer=f=2400:t=q:w=1:g=0.8,acompressor=threshold=-16dB:ratio=2:attack=20:release=200'
  },
  {
    id: 'vieneu-ly',
    name: 'Trúc Ly (Nữ - Miền Bắc Trong Trẻo)',
    speaker: 'Trúc Ly',
    gender: 'female',
    region: 'Bắc',
    badge: 'Tự Nhiên',
    description: 'Giọng nữ miền Bắc thanh thoát, trong trẻo, hoạt bát, ngắt nghỉ tự nhiên, chân thật không biến âm.',
    bestFor: 'Ngôn tình, thanh xuân vườn trường, nữ chủ, tiểu thư hoạt bát',
    sampleUrl: '/assets/vieneu/ly-nu-bac.wav',
    sampleQuote: 'Chúng ta có thể áp dụng logic tương tự với người khác.',
    pitch: 1.00,
    ffmpegFilter: 'equalizer=f=3000:t=q:w=1.2:g=1.5,acompressor=threshold=-18dB:ratio=2:attack=20:release=200'
  },
  {
    id: 'vieneu-ngoc',
    name: 'Ngọc (Nữ - Miền Bắc Dịu Dàng)',
    speaker: 'Ngọc',
    gender: 'female',
    region: 'Bắc',
    badge: 'Tự Nhiên',
    description: 'Giọng nữ miền Bắc ngọt ngào, dịu dàng, êm ái như lời ru, diễn cảm sâu lắng tự nhiên.',
    bestFor: 'Tâm lý, tình cảm, cổ trang, truyện nhẹ nhàng sâu lắng',
    sampleUrl: '/assets/vieneu/ngoc-nu-bac.wav',
    sampleQuote: 'Trong phòng rất tù mù, nên có thể dễ dàng che giấu nó.',
    pitch: 1.00,
    ffmpegFilter: 'equalizer=f=800:t=q:w=1:g=1.2,equalizer=f=4000:t=q:w=1:g=-0.8,acompressor=threshold=-18dB:ratio=2:attack=20:release=200'
  },
  {
    id: 'vieneu-tuyen',
    name: 'Phạm Tuyên (Nam - Kiếm Hiệp Hào Sảng)',
    speaker: 'Phạm Tuyên',
    gender: 'male',
    region: 'Bắc',
    badge: 'Tự Nhiên',
    description: 'Giọng nam miền Bắc trầm hùng, mạnh mẽ, uy nghiêm, nội lực nhưng giữ nguyên chất giọng chân thực.',
    bestFor: 'Tiên hiệp, kiếm hiệp, huyền huyễn, chiến tranh, đại chiến hào hùng',
    sampleUrl: '/assets/vieneu/tuyen-nam-bac.wav',
    sampleQuote: 'Bạn cầm khúc cây, và ném vào bãi cỏ xanh tươi rậm rạp ở đằng xa.',
    pitch: 1.00,
    ffmpegFilter: 'equalizer=f=160:t=q:w=1.5:g=2.2,equalizer=f=2500:t=q:w=1:g=0.8,acompressor=threshold=-15dB:ratio=2.2:attack=15:release=200'
  },
  {
    id: 'vieneu-vinh',
    name: 'Xuân Vĩnh (Nam - Miền Nam Phóng Khoáng)',
    speaker: 'Xuân Vĩnh',
    gender: 'male',
    region: 'Nam',
    badge: 'Tự Nhiên',
    description: 'Giọng nam miền Nam tự nhiên, phóng khoáng, chân thành, đậm chất Nam Bộ mộc mạc.',
    bestFor: 'Đời thực, giang hồ, hài hước, phiêu lưu miền Tây',
    sampleUrl: '/assets/vieneu/vinh-nam-nam.wav',
    sampleQuote: 'Đến cuối thế kỷ 19, ngành đánh bắt cá được thương mại hóa.',
    pitch: 1.00,
    ffmpegFilter: 'equalizer=f=220:t=q:w=1.2:g=1.5,acompressor=threshold=-16dB:ratio=2:attack=20:release=200'
  },
  {
    id: 'vieneu-doan',
    name: 'Thục Đoan (Nữ - Miền Nam Ấm Áp)',
    speaker: 'Thục Đoan',
    gender: 'female',
    region: 'Nam',
    badge: 'Tự Nhiên',
    description: 'Giọng nữ miền Nam ngọt ngào, mềm mại, truyền cảm, ấm áp và gần gũi như người kể chuyện.',
    bestFor: 'Tình cảm gia đình, văn học Nam Bộ, truyện nhẹ nhàng ấm cúng',
    sampleUrl: '/assets/vieneu/doan-nu-nam.wav',
    sampleQuote: 'Nuôi con theo phong cách Do Thái, không chỉ tốt cho đứa trẻ, mà còn tốt cho cả cha mẹ.',
    pitch: 1.00,
    ffmpegFilter: 'equalizer=f=1000:t=q:w=1:g=1.0,equalizer=f=3200:t=q:w=1:g=0.8,acompressor=threshold=-18dB:ratio=2:attack=20:release=200'
  },
  {
    id: 'vieneu-ngoc-huyen',
    name: 'Ngọc Huyền (Nữ MC - Truyện Đêm Khuya)',
    speaker: 'Ngọc Huyền',
    gender: 'female',
    region: 'Bắc',
    badge: 'Truyền Cảm',
    description: 'Giọng phát thanh viên đài truyền hình chuyên nghiệp, tròn vành rõ chữ, chiều sâu cuốn hút.',
    bestFor: 'Đọc truyện đêm khuya, trinh thám, kinh dị, radio dẫn chuyện',
    sampleUrl: '/assets/vieneu/ngoc-huyen-nu-mc.wav',
    sampleQuote: 'Mời quý thính giả cùng lắng nghe diễn biến chương truyện tiếp theo.',
    pitch: 1.00,
    ffmpegFilter: 'equalizer=f=240:t=q:w=1.2:g=1.5,equalizer=f=2800:t=q:w=1:g=1.0,acompressor=threshold=-16dB:ratio=2.2:attack=20:release=220'
  },
  {
    id: 'vieneu-thien-minh',
    name: 'Thiện Minh (Nam - Trầm Tĩnh Triết Lý)',
    speaker: 'Thiện Minh',
    gender: 'male',
    region: 'Bắc',
    badge: 'Tự Nhiên',
    description: 'Giọng nam trầm ấm, điềm đạm, khoan thai, nhịp điệu chiêm nghiệm thanh thản.',
    bestFor: 'Tu tiên đắc đạo, triết lý, suy ngẫm nhân sinh, huyền môn sâu sắc',
    sampleUrl: '/assets/vieneu/example-4.wav',
    sampleQuote: 'Tết là dịp mọi người háo hức đón chào một năm mới với nhiều hy vọng và mong ước.',
    pitch: 1.00,
    ffmpegFilter: 'equalizer=f=180:t=q:w=1.5:g=2.0,acompressor=threshold=-16dB:ratio=2:attack=25:release=250'
  },
  {
    id: 'vieneu-thuy-dung',
    name: 'Thùy Dung (Nữ - Miền Trung Da Diết)',
    speaker: 'Thùy Dung',
    gender: 'female',
    region: 'Trung',
    badge: 'Tự Nhiên',
    description: 'Giọng nữ miền Trung nhẹ nhàng, da diết, giàu cảm xúc trong từng đoạn đối thoại.',
    bestFor: 'Bi kịch, truyện tình buồn, hoài niệm quá khứ',
    sampleUrl: '/assets/vieneu/example-2.wav',
    sampleQuote: 'Trên thực tế, các nghi ngờ đã bắt đầu xuất hiện.',
    pitch: 1.00,
    ffmpegFilter: 'equalizer=f=1200:t=q:w=1:g=1.2,acompressor=threshold=-18dB:ratio=2:attack=20:release=200'
  },
  {
    id: 'vieneu-hai-dang',
    name: 'Hải Đăng (Nam - Khí Phách Hào Sảng)',
    speaker: 'Hải Đăng',
    gender: 'male',
    region: 'Bắc',
    badge: 'Tự Nhiên',
    description: 'Giọng nam trẻ tuổi, khí khái, dõng dạc, đầy nhiệt huyết thanh xuân.',
    bestFor: 'Nhiệt huyết, mạt thế, võng du, nhân vật chính thiếu niên anh dũng',
    sampleUrl: '/assets/vieneu/example-3.wav',
    sampleQuote: 'Cậu có nhìn thấy chân trời xa xôi kia không?',
    pitch: 1.00,
    ffmpegFilter: 'equalizer=f=2400:t=q:w=1.2:g=1.2,equalizer=f=200:t=q:w=1:g=1.0,acompressor=threshold=-16dB:ratio=2:attack=15:release=180'
  },
  {
    id: 'standard-female',
    name: 'Nữ Tiêu Chuẩn (Tự Nhiên Mượt Mà)',
    speaker: 'Tiêu chuẩn Nữ',
    gender: 'female',
    region: 'Toàn quốc',
    badge: 'Standard Natural',
    description: 'Giọng đọc nữ phổ thông chuẩn mực, tốc độ ổn định, âm thanh trong trẻo tự nhiên.',
    bestFor: 'Mọi thể loại truyện',
    pitch: 1.0,
    ffmpegFilter: 'acompressor=threshold=-18dB:ratio=2:attack=20:release=200'
  },
  {
    id: 'standard-male',
    name: 'Nam Tiêu Chuẩn (Trầm Ấm Dễ Nghe)',
    speaker: 'Tiêu chuẩn Nam',
    gender: 'male',
    region: 'Toàn quốc',
    badge: 'Standard Natural',
    description: 'Giọng đọc nam phổ thông, trầm đều, rõ chữ, âm lượng cân bằng.',
    bestFor: 'Mọi thể loại truyện',
    pitch: 1.0,
    ffmpegFilter: 'equalizer=f=180:t=q:w=1.2:g=1.5,acompressor=threshold=-16dB:ratio=2:attack=20:release=200'
  }
];

export function getVoiceById(id: string): VieNeuVoice {
  return VIENEU_VOICES.find((v) => v.id === id) || VIENEU_VOICES[0];
}
