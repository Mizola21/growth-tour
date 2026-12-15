import mongoose, { Schema, type Document } from 'mongoose';

export interface ISocialFeedItem {
  platform: string;
  url: string;
  thumbnailUrl?: string;
  caption?: string;
  embedCode?: string;
}

export interface ISiteSettings extends Document {
  brandName: string;
  tagline: string;
  logo: {
    url: string | null;
    key: string | null;
  };
  favicon: {
    url: string | null;
    key: string | null;
  };
  contact: {
    whatsappNumber: string;
    whatsappDefaultMessage: string;
    email: string;
    phone: string;
    address: string;
    operationalHours: string;
  };
  socialLinks: {
    instagram: string;
    tiktok: string;
    x: string;
    facebook: string;
    youtube: string;
  };
  socialFeedItems: ISocialFeedItem[];
  marketing: {
    googleAnalyticsId: string;
    googleAdsId: string;
    googleSearchConsoleMeta: string;
    googleBusinessProfileUrl: string;
  };
  security: {
    antiCopyProtection: boolean;
  };
  liveChat: {
    isEnabled: boolean;
    welcomeMessage: string;
    offlineMessage: string;
  };
  seo: {
    defaultMetaTitle: string;
    defaultMetaDescription: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const siteSettingsSchema = new Schema<ISiteSettings>(
  {
    brandName: { type: String, required: true, default: 'Growth Tour', trim: true },
    tagline: { type: String, default: 'Explore Indonesia with Trusted Local Experts', trim: true },
    logo: {
      url: { type: String, default: null },
      key: { type: String, default: null },
    },
    favicon: {
      url: { type: String, default: null },
      key: { type: String, default: null },
    },
    contact: {
      whatsappNumber: { type: String, default: '6281200000000', trim: true },
      whatsappDefaultMessage: {
        type: String,
        default: 'Halo Growth Tour, saya tertarik untuk konsultasi paket wisata.',
      },
      email: { type: String, default: 'hello@growthtour.id', trim: true },
      phone: { type: String, default: '+62 812-0000-0000', trim: true },
      address: { type: String, default: 'Jakarta, Indonesia' },
      operationalHours: { type: String, default: 'Senin - Minggu, 08:00 - 21:00 WIB' },
    },
    socialLinks: {
      instagram: { type: String, default: '' },
      tiktok: { type: String, default: '' },
      x: { type: String, default: '' },
      facebook: { type: String, default: '' },
      youtube: { type: String, default: '' },
    },
    socialFeedItems: {
      type: [
        {
          platform: { type: String, required: true, trim: true },
          url: { type: String, required: true, trim: true },
          thumbnailUrl: { type: String, default: '' },
          caption: { type: String, default: '' },
          embedCode: { type: String, default: '' },
        },
      ],
      default: [],
    },
    marketing: {
      googleAnalyticsId: { type: String, default: '' },
      googleAdsId: { type: String, default: '' },
      googleSearchConsoleMeta: { type: String, default: '' },
      googleBusinessProfileUrl: { type: String, default: '' },
    },
    security: {
      antiCopyProtection: { type: Boolean, default: false },
    },
    liveChat: {
      isEnabled: { type: Boolean, default: true },
      welcomeMessage: {
        type: String,
        default: 'Halo! Ada paket wisata yang ingin Anda tanyakan hari ini?',
      },
      offlineMessage: {
        type: String,
        default: 'Tim CS kami sedang offline. Tinggalkan pesan atau hubungi kami via WhatsApp.',
      },
    },
    seo: {
      defaultMetaTitle: { type: String, default: 'Growth Tour — Paket Wisata & Open Trip Indonesia' },
      defaultMetaDescription: {
        type: String,
        default:
          'Temukan paket open trip & private trip terbaik di Indonesia bersama Growth Tour.',
      },
    },
  },
  { timestamps: true }
);

export const SiteSettings = mongoose.model<ISiteSettings>('SiteSettings', siteSettingsSchema);
export default SiteSettings;
