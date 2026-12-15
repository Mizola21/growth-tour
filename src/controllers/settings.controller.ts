import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { SiteSettings, type ISiteSettings } from '../models/siteSettings.model';
import { sendSuccess } from '../utils/response';
import { safeDeleteFromR2 } from '../utils/uploader';

const mediaRefSchema = z.object({
  url: z.string().url().nullable(),
  key: z.string().nullable(),
});

const socialFeedItemSchema = z.object({
  platform: z.string().trim().min(1).max(40),
  url: z.string().trim().url(),
  thumbnailUrl: z.string().trim().optional().default(''),
  caption: z.string().trim().max(400).optional().default(''),
  embedCode: z.string().optional().default(''),
});

export const updateSettingsSchema = z.object({
  brandName: z.string().trim().min(2).max(120).optional(),
  tagline: z.string().trim().max(240).optional(),
  logo: mediaRefSchema.optional(),
  favicon: mediaRefSchema.optional(),
  contact: z
    .object({
      whatsappNumber: z.string().trim().max(30).optional(),
      whatsappDefaultMessage: z.string().trim().max(500).optional(),
      email: z.string().trim().email().or(z.literal('')).optional(),
      phone: z.string().trim().max(40).optional(),
      address: z.string().trim().max(500).optional(),
      operationalHours: z.string().trim().max(160).optional(),
    })
    .optional(),
  socialLinks: z
    .object({
      instagram: z.string().trim().max(300).optional(),
      tiktok: z.string().trim().max(300).optional(),
      x: z.string().trim().max(300).optional(),
      facebook: z.string().trim().max(300).optional(),
      youtube: z.string().trim().max(300).optional(),
    })
    .optional(),
  socialFeedItems: z.array(socialFeedItemSchema).optional(),
  marketing: z
    .object({
      googleAnalyticsId: z.string().trim().max(80).optional(),
      googleAdsId: z.string().trim().max(80).optional(),
      googleSearchConsoleMeta: z.string().trim().max(300).optional(),
      googleBusinessProfileUrl: z.string().trim().max(400).optional(),
    })
    .optional(),
  security: z
    .object({
      antiCopyProtection: z.boolean().optional(),
    })
    .optional(),
  liveChat: z
    .object({
      isEnabled: z.boolean().optional(),
      welcomeMessage: z.string().trim().max(500).optional(),
      offlineMessage: z.string().trim().max(500).optional(),
    })
    .optional(),
  seo: z
    .object({
      defaultMetaTitle: z.string().trim().max(160).optional(),
      defaultMetaDescription: z.string().trim().max(320).optional(),
    })
    .optional(),
});

export const getOrCreateSettings = async (): Promise<ISiteSettings> => {
  let settings = await SiteSettings.findOne();
  if (!settings) {
    settings = await SiteSettings.create({});
  }
  return settings;
};

export const publicGetSettings = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const settings = await getOrCreateSettings();
    return sendSuccess(res, settings, 'Site settings fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminGetSettings = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const settings = await getOrCreateSettings();
    return sendSuccess(res, settings, 'Site settings fetched');
  } catch (err) {
    return next(err);
  }
};

export const adminUpdateSettings = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const payload = req.body as z.infer<typeof updateSettingsSchema>;
    const settings = await getOrCreateSettings();

    const oldLogoKey = settings.logo?.key ?? null;
    const oldFaviconKey = settings.favicon?.key ?? null;

    if (payload.brandName !== undefined) settings.brandName = payload.brandName;
    if (payload.tagline !== undefined) settings.tagline = payload.tagline;
    if (payload.logo !== undefined) settings.logo = payload.logo;
    if (payload.favicon !== undefined) settings.favicon = payload.favicon;
    if (payload.contact !== undefined) {
      settings.contact = { ...settings.contact, ...payload.contact };
    }
    if (payload.socialLinks !== undefined) {
      settings.socialLinks = { ...settings.socialLinks, ...payload.socialLinks };
    }
    if (payload.socialFeedItems !== undefined) {
      settings.socialFeedItems = payload.socialFeedItems;
    }
    if (payload.marketing !== undefined) {
      settings.marketing = { ...settings.marketing, ...payload.marketing };
    }
    if (payload.security !== undefined) {
      settings.security = { ...settings.security, ...payload.security };
    }
    if (payload.liveChat !== undefined) {
      settings.liveChat = { ...settings.liveChat, ...payload.liveChat };
    }
    if (payload.seo !== undefined) {
      settings.seo = { ...settings.seo, ...payload.seo };
    }

    await settings.save();

    if (payload.logo !== undefined && oldLogoKey && oldLogoKey !== payload.logo.key) {
      safeDeleteFromR2(oldLogoKey);
    }
    if (payload.favicon !== undefined && oldFaviconKey && oldFaviconKey !== payload.favicon.key) {
      safeDeleteFromR2(oldFaviconKey);
    }

    return sendSuccess(res, settings, 'Site settings updated');
  } catch (err) {
    return next(err);
  }
};
