import 'dotenv/config';
import { Banner } from '../models/banner.model';
import { Blog } from '../models/blog.model';
import { BlogCategory } from '../models/blogCategory.model';
import { NavigationMenu } from '../models/navigationMenu.model';
import { Page } from '../models/page.model';
import { Role, type PermissionActions, type RolePermissions } from '../models/role.model';
import { SiteSettings } from '../models/siteSettings.model';
import { Testimonial } from '../models/testimonial.model';
import { TourPackage } from '../models/tourPackage.model';
import { TourSchedule } from '../models/tourSchedule.model';
import { TripGallery } from '../models/tripGallery.model';
import { User } from '../models/user.model';
import { connectDatabase, disconnectDatabase } from './database';
import { logger } from './logger';

const fullAccess: PermissionActions = {
  read: true,
  create: true,
  update: true,
  delete: true,
};

const readOnly: PermissionActions = {
  read: true,
  create: false,
  update: false,
  delete: false,
};

const noAccess: PermissionActions = {
  read: false,
  create: false,
  update: false,
  delete: false,
};

const DEFAULT_ROLES: Array<{
  name: string;
  slug: string;
  description: string;
  isSystemRole: boolean;
  permissions: RolePermissions;
}> = [
  {
    name: 'Super Admin',
    slug: 'super_admin',
    description: 'Akses penuh ke seluruh modul sistem Growth Tour',
    isSystemRole: true,
    permissions: {
      users: fullAccess,
      roles: fullAccess,
      tourPackages: fullAccess,
      tourSchedules: fullAccess,
      inquiries: fullAccess,
      cms: fullAccess,
      chats: fullAccess,
      settings: fullAccess,
    },
  },
  {
    name: 'Admin Operasional',
    slug: 'admin_operasional',
    description: 'Mengelola paket wisata, jadwal keberangkatan, inquiry, dan live chat',
    isSystemRole: false,
    permissions: {
      users: noAccess,
      roles: noAccess,
      tourPackages: fullAccess,
      tourSchedules: fullAccess,
      inquiries: fullAccess,
      cms: fullAccess,
      chats: fullAccess,
      settings: readOnly,
    },
  },
  {
    name: 'Editor CMS',
    slug: 'editor_cms',
    description: 'Mengelola artikel, galeri, testimoni, banner, dan halaman dinamis CMS',
    isSystemRole: false,
    permissions: {
      users: noAccess,
      roles: noAccess,
      tourPackages: readOnly,
      tourSchedules: readOnly,
      inquiries: readOnly,
      cms: fullAccess,
      chats: noAccess,
      settings: readOnly,
    },
  },
];

// Curated & HTTP-verified Indonesian travel photography (Unsplash) and embeddable YouTube highlight
const MEDIA = {
  padarHero:
    'https://images.unsplash.com/photo-1533339577339-9007cb316e9c?auto=format&fit=crop&w=1600&q=85',
  padarCard:
    'https://images.unsplash.com/photo-1533339577339-9007cb316e9c?auto=format&fit=crop&w=1000&q=80',
  padarTrek:
    'https://images.unsplash.com/photo-1657788405193-c2039edaad6b?auto=format&fit=crop&w=1000&q=80',
  padarLush:
    'https://images.unsplash.com/photo-1736523075712-398e8a18767a?auto=format&fit=crop&w=1000&q=80',
  komodoSailing:
    'https://images.unsplash.com/photo-1793170206387-1d79d5efaa92?auto=format&fit=crop&w=1000&q=80',
  komodoBays:
    'https://images.unsplash.com/photo-1793245782236-1135fe4f4af6?auto=format&fit=crop&w=1000&q=80',
  komodoPinkBeach:
    'https://images.unsplash.com/photo-1736481637003-a64f57dc481f?auto=format&fit=crop&w=1000&q=80',
  komodoBayBoat:
    'https://images.unsplash.com/photo-1700591698073-833f3dc7127f?auto=format&fit=crop&w=1000&q=80',

  bromoHero:
    'https://images.unsplash.com/photo-1530172202330-0b30ddcfc7b5?auto=format&fit=crop&w=1600&q=85',
  bromoSunriseCard:
    'https://images.unsplash.com/photo-1530172202330-0b30ddcfc7b5?auto=format&fit=crop&w=1000&q=80',
  bromoLandscape:
    'https://images.unsplash.com/photo-1602154663343-89fe0bf541ab?auto=format&fit=crop&w=1000&q=80',
  bromoMist:
    'https://images.unsplash.com/photo-1666887799869-4fbeda25d17f?auto=format&fit=crop&w=1000&q=80',
  eastJavaVolcano:
    'https://images.unsplash.com/photo-1555058170-94d5f5016a2c?auto=format&fit=crop&w=1000&q=80',

  penidaHero:
    'https://images.unsplash.com/photo-1564092566747-4dd00afb59c8?auto=format&fit=crop&w=1600&q=85',
  penidaCard:
    'https://images.unsplash.com/photo-1564092566747-4dd00afb59c8?auto=format&fit=crop&w=1000&q=80',
  penidaDiamond:
    'https://images.unsplash.com/photo-1725591080289-55d487abe5ca?auto=format&fit=crop&w=1000&q=80',
  penidaBroken:
    'https://images.unsplash.com/photo-1672153920051-2906ac03d081?auto=format&fit=crop&w=1000&q=80',
  penidaCliffs:
    'https://images.unsplash.com/photo-1750600795910-850501bf712c?auto=format&fit=crop&w=1000&q=80',
  baliCoast:
    'https://images.unsplash.com/photo-1672243775840-5f978c5c781c?auto=format&fit=crop&w=1000&q=80',

  rajaAmpatHero:
    'https://images.unsplash.com/photo-1675377668882-1622cf13ef20?auto=format&fit=crop&w=1600&q=85',
  rajaAmpatCard:
    'https://images.unsplash.com/photo-1675377668882-1622cf13ef20?auto=format&fit=crop&w=1000&q=80',
  baliUbudHero:
    'https://images.unsplash.com/photo-1531662439848-a7ed93c51468?auto=format&fit=crop&w=1600&q=85',

  bromoHighlightVideo: 'https://www.youtube.com/watch?v=pfvYzb4YcWY',
};

const addDaysFromToday = (days: number): Date => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
};

const SAMPLE_PACKAGES = [
  {
    slug: 'labuan-bajo-sailing-3d2n',
    title: 'Labuan Bajo Sailing Komodo 3D2N',
    shortDescription:
      'Berlayar menggunakan kapal Phinisi mengunjungi Pulau Padar, Pink Beach, Pulau Komodo, dan Manta Point.',
    description:
      'Nikmati pengalaman liveaboard 3 hari 2 malam terbaik di Taman Nasional Komodo. Paket sudah termasuk kabin AC nyaman di kapal Phinisi, makan selama berlayar, dokumentasi drone & mirrorless, serta pemandu wisata lokal berpengalaman.',
    destination: 'Labuan Bajo',
    tripType: 'open_trip' as const,
    category: 'Sailing & Island Hopping',
    durationText: '3 Hari 2 Malam',
    durationDays: 3,
    price: 2950000,
    promoPrice: 2650000,
    minPax: 1,
    highlights: [
      'Trekking sunrise di puncak Pulau Padar',
      'Snorkeling bersama pari manta di Manta Point',
      'Bertemu langsung satwa purba Komodo di Pulau Komodo',
      'Bersantai di pasir merah muda Pink Beach',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Labuan Bajo - Pulau Kelor - Manjarite - Pulau Kalong',
        activities: [
          'Penjemputan dari hotel/bandara menuju Pelabuhan Labuan Bajo',
          'Trekking ringan & foto di Pulau Kelor',
          'Snorkeling di perairan jernih Manjarite',
          'Menikmati sunset dan ribuan kelelawar di Pulau Kalong',
        ],
        meals: 'Makan Siang, Makan Malam',
      },
      {
        day: 2,
        title: 'Pulau Padar - Pink Beach - Pulau Komodo - Taka Makassar - Manta Point',
        activities: [
          'Sunrise trekking di Pulau Padar',
          'Bermain air & bersantai di Pink Beach',
          'Trekking ditemani ranger di Pulau Komodo',
          'Snorkeling di Taka Makassar dan Manta Point',
        ],
        meals: 'Sarapan, Makan Siang, Makan Malam',
      },
      {
        day: 3,
        title: 'Pulau Kanawa - Kembali ke Labuan Bajo',
        activities: [
          'Snorkeling santai di terumbu karang Pulau Kanawa',
          'Berlayar kembali ke Pelabuhan Labuan Bajo',
          'Pengantaran kembali ke hotel atau bandara',
        ],
        meals: 'Sarapan, Makan Siang',
      },
    ],
    included: [
      'Transportasi antar-jemput bandara/hotel Labuan Bajo',
      'Kapal Phinisi kabin AC selama 3H2M',
      'Makan 7x, snack sore, kopi/teh & air mineral unlimited',
      'Alat snorkeling & pelampung',
      'Dokumentasi foto/video (drone, GoPro, mirrorless)',
      'Tour Leader & kru kapal berpengalaman',
    ],
    excluded: [
      'Tiket pesawat PP menuju Labuan Bajo (LBJ)',
      'Tiket masuk Taman Nasional Komodo (WNI/WNA)',
      'Pengeluaran pribadi dan tipping kru kapal',
    ],
    meetingPoints: [
      { name: 'Pelabuhan Labuan Bajo', time: '09:30 WITA' },
      { name: 'Bandara Internasional Komodo (LBJ)', time: '09:00 WITA' },
    ],
    thumbnail: { url: MEDIA.padarCard, key: null },
    gallery: [
      { url: MEDIA.padarTrek, key: null, caption: 'Jalur trekking puncak Pulau Padar di pagi hari' },
      { url: MEDIA.komodoSailing, key: null, caption: 'Berlayar senja di perairan Taman Nasional Komodo' },
      { url: MEDIA.komodoPinkBeach, key: null, caption: 'Kapal wisata bersandar di perairan jernih Pink Beach' },
      { url: MEDIA.komodoBayBoat, key: null, caption: 'Teluk berbukit eksotis sepanjang rute sailing Labuan Bajo' },
    ],
    seo: {
      metaTitle: 'Open Trip Labuan Bajo Sailing Phinisi 3D2N | Growth Tour',
      metaDescription:
        'Paket open trip Labuan Bajo 3 hari 2 malam naik kapal Phinisi ke Pulau Padar, Pink Beach, dan Komodo.',
      keywords: ['labuan bajo', 'open trip komodo', 'sailing phinisi', 'pulau padar'],
    },
    isFeatured: true,
    isPublished: true,
    scheduleOffsets: [
      { startOffsetDays: 14, quota: 16, bookedSeats: 6, status: 'open' as const },
      { startOffsetDays: 28, quota: 16, bookedSeats: 12, status: 'limited' as const },
    ],
  },
  {
    slug: 'bromo-midnight-private-trip',
    title: 'Bromo Midnight Private Trip dari Malang',
    shortDescription:
      'Petualangan private jeep 4x4 mengejar golden sunrise Gunung Bromo, Kawah Bromo, Pasir Berbisik, dan Bukit Teletubbies.',
    description:
      'Pilihan ideal untuk keluarga, pasangan, maupun rombongan kecil yang menginginkan privasi dan fleksibilitas waktu penuh. Berangkat tengah malam dari Malang dengan Jeep Hardtop 4x4 langsung menuju spot terbaik Sunrise Penanjakan.',
    destination: 'Bromo',
    tripType: 'private_trip' as const,
    category: 'Mountain & Sunrise',
    durationText: '1 Hari (Midnight)',
    durationDays: 1,
    price: 1850000,
    promoPrice: null,
    minPax: 2,
    highlights: [
      'Private Jeep 4x4 khusus grup Anda (tanpa digabung)',
      'Menyaksikan golden sunrise di Penanjakan / King Kong Hill',
      'Eksplorasi Kawah Bromo & Pura Luhur Poten',
      'Foto ikonik di Pasir Berbisik & Savana Bukit Teletubbies',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Malang - Sunrise Point - Kawah Bromo - Savana - Malang',
        activities: [
          '00:30 WIB penjemputan di hotel/stasiun area Kota Malang',
          '03:30 WIB tiba di area sunrise point, coffee break & menanti matahari terbit',
          '06:00 WIB menuju Lautan Pasir, Pura Luhur Poten, dan mendaki Kawah Bromo',
          '08:30 WIB mengunjungi Pasir Berbisik & Savana Bukit Teletubbies',
          '11:00 WIB perjalanan kembali menuju Malang (tiba ±13:00 WIB)',
        ],
        meals: 'Air Mineral & Coffee Break Pagi',
      },
    ],
    included: [
      'Private Jeep Hardtop 4x4 PP dari Kota Malang',
      'Driver sekaligus guide lokal berpengalaman',
      'Tiket masuk kawasan TNBTS (WNI)',
      'BBM, parkir, dan air mineral',
    ],
    excluded: [
      'Sewa kuda menuju kaki tangga Kawah Bromo',
      'Makan pribadi & sewa jaket hangat',
      'Selisih tiket masuk WNA (jika ada peserta mancanegara)',
    ],
    meetingPoints: [
      { name: 'Hotel / Stasiun Malang Kota', time: '00:30 WIB' },
      { name: 'Rest Area Tumpang', time: '01:15 WIB' },
    ],
    thumbnail: { url: MEDIA.bromoLandscape, key: null },
    gallery: [
      { url: MEDIA.bromoSunriseCard, key: null, caption: 'Panorama golden sunrise dari Penanjakan Gunung Bromo' },
      { url: MEDIA.bromoMist, key: null, caption: 'Selimut kabut pagi di kaldera Tengger Semeru' },
      { url: MEDIA.eastJavaVolcano, key: null, caption: 'Lanskap pegunungan vulkanik Jawa Timur' },
    ],
    seo: {
      metaTitle: 'Private Trip Bromo Midnight dari Malang | Growth Tour',
      metaDescription:
        'Sewa private jeep Bromo midnight dari Malang menuju Penanjakan, Kawah Bromo, Pasir Berbisik, dan Bukit Teletubbies.',
      keywords: ['bromo midnight', 'private trip bromo', 'wisata malang bromo'],
    },
    isFeatured: true,
    isPublished: true,
    scheduleOffsets: [
      { startOffsetDays: 7, quota: 5, bookedSeats: 0, status: 'open' as const },
      { startOffsetDays: 15, quota: 5, bookedSeats: 0, status: 'open' as const },
    ],
  },
  {
    slug: 'nusa-penida-explore-1-day',
    title: 'Nusa Penida West & East Explore 1 Day',
    shortDescription:
      'Jelajah tebing dramatis Kelingking Beach, Diamond Beach, Angel Billabong, dan Broken Beach dalam satu hari dari Sanur.',
    description:
      'Maksimalkan liburan Bali Anda dengan trip sehari penuh ke pulau eksotis Nusa Penida. Menggunakan fast boat dari Pelabuhan Sanur dan mobil AC nyaman di pulau bersama driver lokal yang juga siap membantu dokumentasi foto terbaik Anda.',
    destination: 'Bali',
    tripType: 'open_trip' as const,
    category: 'Beach & Island',
    durationText: '1 Hari',
    durationDays: 1,
    price: 750000,
    promoPrice: 650000,
    minPax: 1,
    highlights: [
      'Spot foto ikonik Kelingking Beach & Diamond Beach',
      'Kolam alami Angel Billabong & tebing lengkung Broken Beach',
      'Termasuk tiket Fast Boat PP Sanur - Nusa Penida',
      'Makan siang di restoran lokal menghadap laut',
    ],
    itinerary: [
      {
        day: 1,
        title: 'Sanur - Nusa Penida (Kelingking, Broken Beach, Angel Billabong, Diamond Beach)',
        activities: [
          '07:30 WITA registrasi & naik Fast Boat dari Pelabuhan Sanur',
          '08:30 WITA tiba di Nusa Penida, langsung menuju Kelingking Beach',
          '11:00 WITA mengunjungi Broken Beach dan Angel Billabong',
          '12:30 WITA makan siang di restoran lokal',
          '14:00 WITA eksplorasi Diamond Beach di sisi timur pulau',
          '16:30 WITA kembali ke pelabuhan Nusa Penida menuju Sanur',
        ],
        meals: 'Makan Siang',
      },
    ],
    included: [
      'Tiket Fast Boat PP Sanur - Nusa Penida',
      'Mobil ber-AC + BBM selama tur di Nusa Penida',
      'Driver sekaligus pemandu foto lokal',
      'Tiket masuk objek wisata & retribusi pulau',
      'Makan siang set menu & air mineral',
    ],
    excluded: [
      'Antar-jemput hotel Bali menuju Pelabuhan Sanur (opsional)',
      'Pengeluaran pribadi & tiket spot foto berbayar (Rumah Pohon/ayunan)',
    ],
    meetingPoints: [{ name: 'Pelabuhan Sanur, Denpasar', time: '07:15 WITA' }],
    thumbnail: { url: MEDIA.penidaCard, key: null },
    gallery: [
      { url: MEDIA.penidaDiamond, key: null, caption: 'Tebing kapur dan pasir putih Diamond Beach di sisi timur' },
      { url: MEDIA.penidaBroken, key: null, caption: 'Lengkungan batu karang alami di Broken Beach' },
      { url: MEDIA.penidaCliffs, key: null, caption: 'Panorama pesisir barat Nusa Penida' },
      { url: MEDIA.baliCoast, key: null, caption: 'Hamparan samudra biru dari puncak tebing Bali' },
    ],
    seo: {
      metaTitle: 'Paket Tour Nusa Penida 1 Hari dari Sanur | Growth Tour',
      metaDescription:
        'Wisata 1 hari Nusa Penida mengunjungi Kelingking Beach, Diamond Beach, Broken Beach, dan Angel Billabong termasuk fast boat PP.',
      keywords: ['nusa penida 1 day', 'tour bali', 'kelingking beach', 'diamond beach'],
    },
    isFeatured: true,
    isPublished: true,
    scheduleOffsets: [
      { startOffsetDays: 10, quota: 20, bookedSeats: 8, status: 'open' as const },
      { startOffsetDays: 21, quota: 20, bookedSeats: 4, status: 'open' as const },
    ],
  },
];

const DEFAULT_MENUS = [
  { location: 'header' as const, label: 'Beranda', url: '/', order: 1 },
  { location: 'header' as const, label: 'Paket Tour', url: '/packages', order: 2 },
  { location: 'header' as const, label: 'Galeri', url: '/galleries', order: 3 },
  { location: 'header' as const, label: 'Blog', url: '/blogs', order: 4 },
  { location: 'header' as const, label: 'Tentang Kami', url: '/pages/tentang-kami', order: 5 },
  { location: 'header' as const, label: 'Kontak', url: '/contact', order: 6 },
  { location: 'footer' as const, label: 'Tentang Kami', url: '/pages/tentang-kami', order: 1 },
  {
    location: 'footer' as const,
    label: 'Syarat & Ketentuan',
    url: '/pages/syarat-ketentuan',
    order: 2,
  },
];

const DEFAULT_BANNERS = [
  {
    title: 'Jelajahi Pesona Labuan Bajo & Komodo',
    subtitle:
      'Open Trip Phinisi 3D2N berangkat setiap pekan dengan kabin AC, rute terkurasi, dan dokumentasi perjalanan lengkap.',
    ctaText: 'Lihat Paket Sailing',
    targetUrl: '/packages/labuan-bajo-sailing-3d2n',
    image: { url: MEDIA.padarHero, key: null },
    order: 1,
    isActive: true,
  },
  {
    title: 'Private Trip Bromo Golden Sunrise',
    subtitle:
      'Nikmati perjalanan pribadi tanpa digabung rombongan lain bersama jeep 4x4 dan pemandu lokal berpengalaman.',
    ctaText: 'Pesan Sekarang',
    targetUrl: '/packages/bromo-midnight-private-trip',
    image: { url: MEDIA.bromoHero, key: null },
    order: 2,
    isActive: true,
  },
  {
    title: 'Nusa Penida West & East dalam Sehari',
    subtitle:
      'Eksplorasi Kelingking Beach, Broken Beach, dan Diamond Beach dengan fast boat PP dari Sanur yang serba terurus.',
    ctaText: 'Jelajahi Nusa Penida',
    targetUrl: '/packages/nusa-penida-explore-1-day',
    image: { url: MEDIA.penidaHero, key: null },
    order: 3,
    isActive: true,
  },
];

const DEFAULT_BLOG_CATEGORIES = [
  { name: 'Tips Wisata', slug: 'tips-wisata' },
  { name: 'Destinasi Populer', slug: 'destinasi-populer' },
];

const TENTANG_KAMI_HTML = `
<h2>Kisah &amp; Filosofi Growth Tour</h2>
<p>Growth Tour lahir dari keyakinan sederhana bahwa perjalanan terbaik di Indonesia tidak seharusnya terasa terburu-buru, membingungkan, atau penuh biaya kejutan di tengah jalan. Berawal dari kecintaan tim kami menjelajahi rute-rute darat dan laut Nusantara, kami membangun operator perjalanan yang memadukan ketepatan operasional dengan kehangatan layanan pemandu lokal.</p>
<p>Bagi kami, setiap destinasi memiliki ritme sendiri—mulai dari jam paling tenang untuk mendaki puncak Pulau Padar, titik pandang terbaik sebelum matahari terbit di kaldera Bromo, hingga waktu penyeberangan laut paling nyaman menuju Nusa Penida. Seluruh detail tersebut kami kurasi agar peserta cukup hadir dan menikmati perjalanan sepenuhnya.</p>

<h2>Visi &amp; Misi</h2>
<p><strong>Visi:</strong> Menjadi mitra perjalanan terkurasi paling tepercaya di Indonesia yang menghadirkan pengalaman eksplorasi autentik, aman, dan berdampak positif bagi komunitas lokal di setiap destinasi.</p>
<ul>
  <li><strong>Kurasi Rute Mendalam:</strong> Menyusun itinerary berbasis pengalaman lapangan langsung agar waktu tempuh efisien dan setiap momen terasa lega.</li>
  <li><strong>Transparansi Harga Penuh:</strong> Mencantumkan seluruh rincian fasilitas <em>included</em>, <em>excluded</em>, titik kumpul, serta jadwal sejak halaman pertama tanpa biaya tersembunyi.</li>
  <li><strong>Standar Keselamatan Terukur:</strong> Memastikan armada darat, kapal wisata, dan perlengkapan aktivitas selalu melewati pemeriksaan rutin sebelum keberangkatan.</li>
  <li><strong>Pemberdayaan Pemandu Lokal:</strong> Bekerja sama langsung dengan kru kapal, sopir jeep, fotografer, dan pemandu bersertifikat yang lahir dan besar di daerah setempat.</li>
</ul>

<h2>Empat Pilar Layanan Kami</h2>
<h3>1. Rute Terkurasi</h3>
<p>Setiap paket dirancang berdasarkan riset musim, arus wisata, dan daya tarik autentik setempat. Kami menghindari jadwal yang terlalu padat sehingga peserta memiliki ruang untuk menikmati suasana dan mengabadikan momen dengan santai.</p>
<h3>2. Pemandu Lokal Tersertifikasi</h3>
<p>Tour leader dan kru lapangan kami memahami kondisi medan, dinamika cuaca, etika adat setempat, hingga prosedur pertolongan pertama. Mereka bukan sekadar penunjuk arah, melainkan pendamping perjalanan yang sigap membantu kebutuhan rombongan.</p>
<h3>3. Armada &amp; Akomodasi Terpilih</h3>
<p>Dari kapal Phinisi berkabin AC di Labuan Bajo, Jeep Hardtop 4x4 terawat di Bromo, hingga hotel dan restoran rekanan yang bersih, seluruh mitra layanan telah melalui kurasi berkala berdasarkan ulasan nyata peserta.</p>
<h3>4. Konsultasi Responsif</h3>
<p>Melalui Live Chat real-time di website maupun konsultasi langsung via WhatsApp, tim kami siap membantu sejak tahap pemilihan tanggal, penyesuaian itinerary private trip, hingga pendampingan selama hari keberangkatan.</p>

<h2>Rekam Jejak &amp; Jangkauan Destinasi</h2>
<p>Growth Tour berpengalaman menangani berbagai kebutuhan perjalanan: mulai dari <strong>Open Trip</strong> mingguan bagi solo traveler dan kelompok kecil, <strong>Private Trip</strong> keluarga, paket <strong>Honeymoon</strong> yang intim, hingga <strong>Corporate Outing &amp; Gathering</strong> perusahaan dengan penyesuaian aktivitas tim.</p>
<p>Jangkauan destinasi kami mencakup wilayah unggulan Indonesia seperti <strong>Gunung Bromo &amp; Jawa Timur</strong>, <strong>Bali &amp; Nusa Penida</strong>, <strong>Labuan Bajo &amp; Taman Nasional Komodo</strong>, <strong>Yogyakarta</strong>, <strong>Belitung</strong>, hingga ekspedisi laut di <strong>Raja Ampat</strong>.</p>

<h2>Komitmen Keselamatan &amp; Pariwisata Bertanggung Jawab</h2>
<p>Kenyamanan perjalanan selalu dimulai dari rasa aman. Sebelum setiap keberangkatan, tour leader memberikan <em>safety briefing</em> menyeluruh mengenai rute trekking, penggunaan pelampung saat snorkeling, serta protokol cuaca darurat. Seluruh paket dilengkapi opsi perlindungan asuransi perjalanan dan kontak darurat operasional selama trip berlangsung.</p>
<p>Kami juga berkomitmen menjaga kelestarian alam dan menghidupkan ekonomi setempat dengan menerapkan prinsip <em>leave no trace</em>, mengurangi plastik sekali pakai selama tur, serta memprioritaskan kuliner, penginapan, dan perajin UMKM lokal di setiap destinasi yang dikunjungi.</p>
`.trim();

const SYARAT_KETENTUAN_HTML = `
<h2>Ketentuan Pemesanan &amp; Keberangkatan</h2>
<p>Dengan melakukan pemesanan paket Open Trip maupun Private Trip melalui website resmi atau WhatsApp Growth Tour, peserta dianggap telah membaca dan menyetujui ketentuan layanan berikut.</p>
<h3>1. Konfirmasi &amp; Pembayaran</h3>
<ul>
  <li>Pemesanan dianggap terkonfirmasi setelah peserta menerima kode inquiry resmi dan menyelesaikan uang muka (DP) sesuai rincian paket.</li>
  <li>Pelunasan dilakukan paling lambat H-7 sebelum tanggal keberangkatan (atau sesuai kesepakatan tertulis untuk rombongan corporate).</li>
</ul>
<h3>2. Perubahan Jadwal &amp; Pembatalan</h3>
<ul>
  <li>Permintaan perubahan jadwal dapat diajukan maksimal H-14 sebelum keberangkatan dan bergantung pada ketersediaan slot kapal, jeep, atau akomodasi.</li>
  <li>Apabila terjadi kondisi kahar (<em>force majeure</em>) seperti cuaca ekstrem atau penutupan pelabuhan resmi oleh otoritas setempat, tim operasional akan menawarkan penjadwalan ulang atau penyesuaian rute yang aman.</li>
</ul>
<h3>3. Keselamatan &amp; Tanggung Jawab Peserta</h3>
<p>Setiap peserta wajib mengikuti arahan Tour Leader, mengenakan perlengkapan keselamatan selama aktivitas laut maupun pegunungan, serta menjaga kebersihan lingkungan di seluruh kawasan wisata.</p>
`.trim();

const DEFAULT_PAGES = [
  {
    title: 'Tentang Kami',
    slug: 'tentang-kami',
    content: TENTANG_KAMI_HTML,
    heroImage: { url: MEDIA.rajaAmpatHero, key: null },
    seo: {
      metaTitle: 'Tentang Kami | Growth Tour',
      metaDescription:
        'Kenali kisah, visi misi, standar keselamatan, dan empat pilar layanan Growth Tour sebagai operator open trip dan private trip terkurasi di Indonesia.',
    },
    isPublished: true,
  },
  {
    title: 'Syarat & Ketentuan',
    slug: 'syarat-ketentuan',
    content: SYARAT_KETENTUAN_HTML,
    heroImage: { url: MEDIA.baliUbudHero, key: null },
    seo: {
      metaTitle: 'Syarat & Ketentuan | Growth Tour',
      metaDescription: 'Ketentuan pemesanan, pembayaran, perubahan jadwal, dan keselamatan perjalanan Growth Tour.',
    },
    isPublished: true,
  },
];

export const runSeed = async (): Promise<void> => {
  await connectDatabase();

  try {
    // 1. Upsert default roles
    const roleMap = new Map<string, string>();
    for (const roleDef of DEFAULT_ROLES) {
      const role = await Role.findOneAndUpdate(
        { slug: roleDef.slug },
        {
          $set: {
            name: roleDef.name,
            description: roleDef.description,
            isSystemRole: roleDef.isSystemRole,
            permissions: roleDef.permissions,
          },
          $setOnInsert: { slug: roleDef.slug },
        },
        { upsert: true, new: true }
      );
      roleMap.set(role.slug, role._id.toString());
    }
    logger.info({ count: DEFAULT_ROLES.length }, 'Default roles seeded');

    // 2. Ensure Super Admin user exists (never overwrite existing admin password/profile)
    const superAdminRoleId = roleMap.get('super_admin');
    if (!superAdminRoleId) {
      throw new Error('Failed to resolve super_admin role ID');
    }

    const adminEmail = (process.env.SEED_ADMIN_EMAIL || 'admin@growthtour.id').toLowerCase();
    const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'Admin123!';
    const adminName = process.env.SEED_ADMIN_NAME || 'Super Admin Growth Tour';

    let adminUser = await User.findOne({ email: adminEmail });
    if (!adminUser) {
      adminUser = await User.create({
        name: adminName,
        email: adminEmail,
        password: adminPassword,
        phone: '+6281200000000',
        roleId: superAdminRoleId,
        isActive: true,
      });
      logger.info({ email: adminEmail }, 'Initial Super Admin user created');
    }

    // 3. Upsert sample tour packages & sync verified demo media when missing
    const packageMap = new Map<string, string>();
    for (const pkgDef of SAMPLE_PACKAGES) {
      const { scheduleOffsets, ...packageData } = pkgDef;

      let pkg = await TourPackage.findOne({ slug: packageData.slug, deletedAt: null });
      if (!pkg) {
        pkg = await TourPackage.create(packageData);
        logger.info({ slug: pkg.slug }, 'Sample tour package created');
      } else {
        const updates: Record<string, unknown> = {};
        if (!pkg.thumbnail?.url) {
          updates.thumbnail = packageData.thumbnail;
        }
        if (!pkg.gallery || pkg.gallery.length === 0) {
          updates.gallery = packageData.gallery;
        }
        if (packageData.isFeatured && !pkg.isFeatured) {
          updates.isFeatured = true;
        }
        if (Object.keys(updates).length > 0) {
          pkg = (await TourPackage.findByIdAndUpdate(pkg._id, { $set: updates }, { new: true }))!;
          logger.info({ slug: pkg.slug }, 'Sample tour package media synced');
        }
      }
      packageMap.set(pkg.slug, pkg._id.toString());

      const existingScheduleCount = await TourSchedule.countDocuments({
        packageId: pkg._id,
        deletedAt: null,
      });

      if (existingScheduleCount === 0) {
        const schedulesToInsert = scheduleOffsets.map((offset) => {
          const departureDate = addDaysFromToday(offset.startOffsetDays);
          const returnDate = addDaysFromToday(
            offset.startOffsetDays + Math.max(0, packageData.durationDays - 1)
          );
          return {
            packageId: pkg._id,
            departureDate,
            returnDate,
            quota: offset.quota,
            bookedSeats: offset.bookedSeats,
            customPrice: null,
            status: offset.status,
            notes: 'Jadwal default hasil seeder awal',
          };
        });

        await TourSchedule.insertMany(schedulesToInsert);
      }
    }

    // 4. Singleton SiteSettings (never overwrite user-configured settings)
    const settingsExists = await SiteSettings.exists({});
    if (!settingsExists) {
      await SiteSettings.create({
        brandName: 'Growth Tour',
        tagline: 'Explore Indonesia with Trusted Local Experts',
        contact: {
          whatsappNumber: '6281200000000',
          whatsappDefaultMessage:
            'Halo Growth Tour, saya ingin konsultasi paket wisata yang tersedia.',
          email: 'hello@growthtour.id',
          phone: '+62 812-0000-0000',
          address: 'Jl. Wisata Nusantara No. 10, Jakarta Selatan, Indonesia',
          operationalHours: 'Senin - Minggu, 08:00 - 21:00 WIB',
        },
        socialLinks: {
          instagram: 'https://instagram.com/growthtour.id',
          tiktok: 'https://tiktok.com/@growthtour.id',
          x: '',
          facebook: 'https://facebook.com/growthtour.id',
          youtube: 'https://youtube.com/@growthtour',
        },
        liveChat: {
          isEnabled: true,
          welcomeMessage: 'Halo, ada rencana liburan ke mana? Tim CS Growth Tour siap membantu.',
          offlineMessage:
            'Tim CS kami sedang offline. Silakan tinggalkan pesan atau hubungi kami via WhatsApp.',
        },
      });
      logger.info('Default SiteSettings created');
    }

    // 5. NavigationMenu
    for (const menu of DEFAULT_MENUS) {
      await NavigationMenu.findOneAndUpdate(
        { location: menu.location, url: menu.url },
        {
          $setOnInsert: {
            ...menu,
            target: '_self',
            parentId: null,
            isActive: true,
          },
        },
        { upsert: true }
      );
    }
    logger.info('Default NavigationMenus seeded');

    // 6. Banners (upsert by order and fill verified hero image when empty)
    for (const bannerDef of DEFAULT_BANNERS) {
      const existingBanner = await Banner.findOne({ order: bannerDef.order });
      if (!existingBanner) {
        await Banner.create(bannerDef);
      } else if (!existingBanner.image?.url) {
        await Banner.findByIdAndUpdate(existingBanner._id, {
          $set: {
            title: bannerDef.title,
            subtitle: bannerDef.subtitle,
            ctaText: bannerDef.ctaText,
            targetUrl: bannerDef.targetUrl,
            image: bannerDef.image,
          },
        });
      }
    }
    logger.info({ count: DEFAULT_BANNERS.length }, 'Default Banners synced');

    // 7. Blog Categories & Articles
    const categoryMap = new Map<string, string>();
    for (const cat of DEFAULT_BLOG_CATEGORIES) {
      const doc = await BlogCategory.findOneAndUpdate(
        { slug: cat.slug },
        { $setOnInsert: cat },
        { upsert: true, new: true }
      );
      categoryMap.set(doc.slug, doc._id.toString());
    }

    const defaultBlogs = [
      {
        title: '5 Persiapan Wajib Sebelum Sailing Phinisi di Labuan Bajo',
        slug: 'persiapan-wajib-sailing-labuan-bajo',
        excerpt:
          'Panduan perlengkapan, waktu terbaik berkunjung, dan tips anti mabuk laut sebelum naik kapal Phinisi di Taman Nasional Komodo.',
        content:
          '<p>Berlayar di Labuan Bajo adalah salah satu pengalaman terbaik di Indonesia. Pastikan Anda membawa sunblock ramah terumbu karang, sepatu trekking ringan untuk Pulau Padar, dry bag untuk gadget, serta obat anti mabuk laut bila diperlukan.</p><p>Musim terbaik berkunjung umumnya antara April hingga Oktober saat cuaca cerah dan ombak cenderung tenang.</p>',
        categoryId: categoryMap.get('tips-wisata') ?? null,
        thumbnail: { url: MEDIA.komodoBays, key: null },
        tags: ['labuan bajo', 'tips sailing', 'komodo'],
        seo: {
          metaTitle: '5 Persiapan Wajib Sailing Labuan Bajo | Blog Growth Tour',
          metaDescription:
            'Simak daftar perlengkapan dan tips penting sebelum mengikuti open trip sailing Phinisi di Labuan Bajo.',
        },
        authorId: adminUser._id,
        isPublished: true,
        publishedAt: new Date(),
      },
      {
        title: 'Waktu Terbaik Berburu Golden Sunrise di Gunung Bromo',
        slug: 'waktu-terbaik-sunrise-gunung-bromo',
        excerpt:
          'Kenali perbedaan musim kemarau vs penghujan di kawasan Bromo agar foto sunrise dan lautan awan Anda maksimal.',
        content:
          '<p>Untuk mendapatkan pemandangan golden sunrise yang jernih di Penanjakan atau King Kong Hill, bulan Juni hingga September merupakan periode favorit dengan suhu udara sejuk dan langit cerah.</p><p>Jangan lupa mengenakan jaket tebal, sarung tangan, dan kupluk karena suhu dini hari dapat turun hingga di bawah 10 derajat Celsius.</p>',
        categoryId: categoryMap.get('destinasi-populer') ?? null,
        thumbnail: { url: MEDIA.bromoSunriseCard, key: null },
        tags: ['bromo', 'sunrise', 'jawa timur'],
        seo: {
          metaTitle: 'Waktu Terbaik Berburu Sunrise Gunung Bromo | Blog Growth Tour',
          metaDescription:
            'Panduan memilih bulan terbaik dan perlengkapan hangat untuk private trip Bromo Midnight.',
        },
        authorId: adminUser._id,
        isPublished: true,
        publishedAt: new Date(),
      },
    ];

    for (const post of defaultBlogs) {
      const existingPost = await Blog.findOne({ slug: post.slug });
      if (!existingPost) {
        await Blog.create(post);
      } else if (!existingPost.thumbnail?.url) {
        await Blog.findByIdAndUpdate(existingPost._id, {
          $set: { thumbnail: post.thumbnail },
        });
      }
    }
    logger.info('Default Blog categories & articles synced');

    // 8. Testimonials (seed only if empty)
    const testimonialCount = await Testimonial.countDocuments();
    if (testimonialCount === 0) {
      await Testimonial.insertMany([
        {
          clientName: 'Raka Pratama',
          clientOrigin: 'Jakarta',
          packageId: packageMap.get('labuan-bajo-sailing-3d2n') ?? null,
          tripDate: addDaysFromToday(-45),
          rating: 5,
          comment:
            'Kapal Phinisinya bersih, makanan enak, dan tour leader sangat sigap membantu ambil foto drone di Pulau Padar.',
          isVisible: true,
        },
        {
          clientName: 'Nadia Kusuma',
          clientOrigin: 'Bandung',
          packageId: packageMap.get('bromo-midnight-private-trip') ?? null,
          tripDate: addDaysFromToday(-30),
          rating: 5,
          comment:
            'Private trip Bromo bersama keluarga berjalan lancar. Driver jeep ramah, tepat waktu, dan spot sunrisenya mendapat sudut pandang terbaik.',
          isVisible: true,
        },
        {
          clientName: 'Dimas Wijaya',
          clientOrigin: 'Surabaya',
          packageId: packageMap.get('nusa-penida-explore-1-day') ?? null,
          tripDate: addDaysFromToday(-18),
          rating: 5,
          comment:
            'Itinerary Nusa Penida padat tetapi tetap santai. Sangat terbantu karena tiket fast boat dan makan siang sudah terurus rapi.',
          isVisible: true,
        },
      ]);
      logger.info('Default Testimonials created');
    }

    // 9. Trip Galleries (upsert verified photos + real Bromo highlight video, replacing legacy placeholder video)
    const defaultGalleries = [
      {
        title: 'Sunrise Puncak Pulau Padar',
        caption: 'Dokumentasi grup Open Trip Labuan Bajo 3D2N bersama Growth Tour.',
        mediaType: 'image' as const,
        media: { url: MEDIA.padarLush, key: null },
        videoUrl: null,
        packageId: packageMap.get('labuan-bajo-sailing-3d2n') ?? null,
        order: 1,
        isVisible: true,
      },
      {
        title: 'Highlight Video Bromo Midnight Private Trip',
        caption: 'Cuplikan perjalanan Jeep 4x4 menuju Penanjakan & Kawah Bromo.',
        mediaType: 'video' as const,
        media: { url: MEDIA.bromoLandscape, key: null },
        videoUrl: MEDIA.bromoHighlightVideo,
        packageId: packageMap.get('bromo-midnight-private-trip') ?? null,
        order: 2,
        isVisible: true,
      },
      {
        title: 'Tebing Kapur Diamond Beach Nusa Penida',
        caption: 'Eksplorasi sisi timur Nusa Penida dengan air laut sebening kristal.',
        mediaType: 'image' as const,
        media: { url: MEDIA.penidaDiamond, key: null },
        videoUrl: null,
        packageId: packageMap.get('nusa-penida-explore-1-day') ?? null,
        order: 3,
        isVisible: true,
      },
      {
        title: 'Berlayar Senja di Perairan Komodo',
        caption: 'Momen matahari terbenam dari dek kapal Phinisi di Taman Nasional Komodo.',
        mediaType: 'image' as const,
        media: { url: MEDIA.komodoSailing, key: null },
        videoUrl: null,
        packageId: packageMap.get('labuan-bajo-sailing-3d2n') ?? null,
        order: 4,
        isVisible: true,
      },
      {
        title: 'Kabut Pagi Kaldera Tengger Bromo',
        caption: 'Lapisan awan tipis menyelimuti kawasan Bromo sesaat setelah fajar.',
        mediaType: 'image' as const,
        media: { url: MEDIA.bromoMist, key: null },
        videoUrl: null,
        packageId: packageMap.get('bromo-midnight-private-trip') ?? null,
        order: 5,
        isVisible: true,
      },
      {
        title: 'Pesona Kepulauan Nusantara',
        caption: 'Ragam rute kepulauan eksotis untuk private trip dan corporate outing.',
        mediaType: 'image' as const,
        media: { url: MEDIA.rajaAmpatCard, key: null },
        videoUrl: null,
        packageId: null,
        order: 6,
        isVisible: true,
      },
    ];

    for (const galDef of defaultGalleries) {
      const existingGal = await TripGallery.findOne({ title: galDef.title });
      if (!existingGal) {
        await TripGallery.create(galDef);
      } else {
        const needsMediaUpdate =
          !existingGal.media?.url ||
          (existingGal.videoUrl && existingGal.videoUrl.includes('dQw4w9WgXcQ'));
        if (needsMediaUpdate) {
          await TripGallery.findByIdAndUpdate(existingGal._id, {
            $set: {
              media: galDef.media,
              videoUrl: galDef.videoUrl,
              caption: galDef.caption,
              order: galDef.order,
            },
          });
        }
      }
    }
    logger.info({ count: defaultGalleries.length }, 'Default TripGalleries synced');

    // 10. Dynamic Pages (update Tentang Kami & Syarat Ketentuan with enriched editorial content & hero image)
    for (const pageDef of DEFAULT_PAGES) {
      await Page.findOneAndUpdate(
        { slug: pageDef.slug },
        {
          $set: {
            title: pageDef.title,
            content: pageDef.content,
            heroImage: pageDef.heroImage,
            seo: pageDef.seo,
            isPublished: pageDef.isPublished,
          },
          $setOnInsert: { slug: pageDef.slug },
        },
        { upsert: true }
      );
    }
    logger.info('Default Dynamic Pages synced');

    logger.info('Database seeding completed successfully');
  } finally {
    await disconnectDatabase();
  }
};

if (require.main === module) {
  runSeed()
    .then(() => process.exit(0))
    .catch((err) => {
      logger.fatal({ err }, 'Database seeding failed');
      process.exit(1);
    });
}
