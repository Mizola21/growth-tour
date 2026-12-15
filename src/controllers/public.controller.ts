import type { NextFunction, Request, Response } from 'express';
import { Banner } from '../models/banner.model';
import { Blog } from '../models/blog.model';
import { NavigationMenu } from '../models/navigationMenu.model';
import { Page } from '../models/page.model';
import { Testimonial } from '../models/testimonial.model';
import { TourPackage } from '../models/tourPackage.model';
import { TripGallery } from '../models/tripGallery.model';
import { sendSuccess } from '../utils/response';
import { getOrCreateSettings } from './settings.controller';

const escapeXml = (str: string): string =>
  str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const getSiteBaseUrl = (): string => {
  const configured =
    process.env.SITE_URL ||
    (process.env.CORS_ORIGIN || 'http://localhost:5173').split(',')[0]?.trim() ||
    'http://localhost:5173';
  return configured.replace(/\/+$/, '');
};

export const getPublicHome = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const [settings, banners, featuredPackages, latestBlogs, testimonials, galleries, menus] =
      await Promise.all([
        getOrCreateSettings(),
        Banner.find({ isActive: true }).sort({ order: 1, createdAt: -1 }).lean(),
        TourPackage.find({ isPublished: true, deletedAt: null, isFeatured: true })
          .select('-__v')
          .sort({ createdAt: -1 })
          .limit(6)
          .lean(),
        Blog.find({ isPublished: true })
          .select('-content -__v')
          .populate('categoryId', 'name slug')
          .populate('authorId', 'name avatar')
          .sort({ publishedAt: -1, createdAt: -1 })
          .limit(6)
          .lean(),
        Testimonial.find({ isVisible: true })
          .populate('packageId', 'title slug destination')
          .sort({ createdAt: -1 })
          .limit(8)
          .lean(),
        TripGallery.find({ isVisible: true })
          .populate('packageId', 'title slug destination')
          .sort({ order: 1, createdAt: -1 })
          .limit(12)
          .lean(),
        NavigationMenu.find({ isActive: true })
          .sort({ location: 1, order: 1, createdAt: 1 })
          .lean(),
      ]);

    return sendSuccess(
      res,
      {
        settings,
        banners,
        featuredPackages,
        latestBlogs,
        testimonials,
        galleries,
        menus,
      },
      'Homepage data fetched'
    );
  } catch (err) {
    return next(err);
  }
};

export const getPublicSitemapXml = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const baseUrl = getSiteBaseUrl();

    const [packages, blogs, pages] = await Promise.all([
      TourPackage.find({ isPublished: true, deletedAt: null })
        .select('slug updatedAt')
        .lean(),
      Blog.find({ isPublished: true }).select('slug updatedAt').lean(),
      Page.find({ isPublished: true }).select('slug updatedAt').lean(),
    ]);

    const urls: Array<{ loc: string; lastmod?: string; changefreq: string; priority: string }> = [
      { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
      { loc: `${baseUrl}/packages`, changefreq: 'daily', priority: '0.9' },
      { loc: `${baseUrl}/galleries`, changefreq: 'weekly', priority: '0.7' },
      { loc: `${baseUrl}/blogs`, changefreq: 'daily', priority: '0.8' },
    ];

    for (const pkg of packages) {
      urls.push({
        loc: `${baseUrl}/packages/${pkg.slug}`,
        lastmod: pkg.updatedAt ? new Date(pkg.updatedAt).toISOString() : undefined,
        changefreq: 'weekly',
        priority: '0.8',
      });
    }

    for (const blog of blogs) {
      urls.push({
        loc: `${baseUrl}/blogs/${blog.slug}`,
        lastmod: blog.updatedAt ? new Date(blog.updatedAt).toISOString() : undefined,
        changefreq: 'weekly',
        priority: '0.7',
      });
    }

    for (const page of pages) {
      urls.push({
        loc: `${baseUrl}/pages/${page.slug}`,
        lastmod: page.updatedAt ? new Date(page.updatedAt).toISOString() : undefined,
        changefreq: 'monthly',
        priority: '0.6',
      });
    }

    const xmlItems = urls
      .map(
        (u) =>
          `  <url>\n    <loc>${escapeXml(u.loc)}</loc>${
            u.lastmod ? `\n    <lastmod>${escapeXml(u.lastmod)}</lastmod>` : ''
          }\n    <changefreq>${u.changefreq}</changefreq>\n    <priority>${u.priority}</priority>\n  </url>`
      )
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlItems}\n</urlset>\n`;

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    return res.status(200).send(xml);
  } catch (err) {
    return next(err);
  }
};
