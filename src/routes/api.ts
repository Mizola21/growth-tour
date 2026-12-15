import { Router, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import * as authController from '../controllers/auth.controller';
import * as bannerController from '../controllers/banner.controller';
import * as blogController from '../controllers/blog.controller';
import * as bookingInquiryController from '../controllers/bookingInquiry.controller';
import * as chatController from '../controllers/chat.controller';
import * as dashboardController from '../controllers/dashboard.controller';
import * as mediaController from '../controllers/media.controller';
import * as navigationMenuController from '../controllers/navigationMenu.controller';
import * as pageController from '../controllers/page.controller';
import * as publicController from '../controllers/public.controller';
import * as roleController from '../controllers/role.controller';
import * as settingsController from '../controllers/settings.controller';
import * as testimonialController from '../controllers/testimonial.controller';
import * as tourPackageController from '../controllers/tourPackage.controller';
import * as tourScheduleController from '../controllers/tourSchedule.controller';
import * as tripGalleryController from '../controllers/tripGallery.controller';
import * as userController from '../controllers/user.controller';
import { authorize } from '../middlewares/acl.middleware';
import { authenticate } from '../middlewares/auth.middleware';
import { uploadFlexibleImages } from '../middlewares/media.middleware';
import { validate } from '../middlewares/validate.middleware';
import { sendSuccess } from '../utils/response';

const router = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many login attempts. Please try again in 15 minutes.',
  },
});

const publicInquiryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many inquiry submissions. Please try again later.',
  },
});

const publicChatSessionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many chat session requests. Please try again later.',
  },
});

// ===== HEALTH =====
router.get('/health', (_req: Request, res: Response) => {
  const dbStates: Record<number, string> = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  return sendSuccess(
    res,
    {
      status: 'ok',
      service: 'growth-tour-backend',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      database: dbStates[mongoose.connection.readyState] ?? 'unknown',
    },
    'Service is healthy'
  );
});

// ===== AUTH =====
router.post(
  '/auth/login',
  loginLimiter,
  validate({ body: authController.loginSchema }),
  authController.login
);
router.get('/auth/me', authenticate, authController.me);
router.put(
  '/auth/profile',
  authenticate,
  validate({ body: authController.updateProfileSchema }),
  authController.updateProfile
);
router.put(
  '/auth/change-password',
  authenticate,
  validate({ body: authController.changePasswordSchema }),
  authController.changePassword
);

// ===== PUBLIC ROUTES =====
router.get('/public/home', publicController.getPublicHome);
router.get('/public/sitemap.xml', publicController.getPublicSitemapXml);
router.get('/public/settings', settingsController.publicGetSettings);
router.get('/public/menus', navigationMenuController.publicListMenus);
router.get('/public/banners', bannerController.publicListBanners);
router.get('/public/packages', tourPackageController.publicListPackages);
router.get('/public/packages/:slug', tourPackageController.publicGetPackageBySlug);
router.get('/public/blogs', blogController.publicListBlogs);
router.get('/public/blogs/:slug', blogController.publicGetBlogBySlug);
router.get('/public/testimonials', testimonialController.publicListTestimonials);
router.get('/public/galleries', tripGalleryController.publicListGalleries);
router.get('/public/pages/:slug', pageController.publicGetPageBySlug);
router.post(
  '/public/inquiries',
  publicInquiryLimiter,
  validate({ body: bookingInquiryController.createPublicInquirySchema }),
  bookingInquiryController.createPublicInquiry
);
router.post(
  '/public/chats/session',
  publicChatSessionLimiter,
  validate({ body: chatController.createChatSessionSchema }),
  chatController.createOrResumePublicChatSession
);
router.get('/public/chats/:roomId/messages', chatController.publicGetRoomMessages);

// ===== ADMIN: DASHBOARD =====
router.get('/admin/dashboard', authenticate, dashboardController.getAdminDashboard);

// ===== ADMIN: ROLES =====
router.get('/admin/roles', authenticate, authorize('roles', 'read'), roleController.listRoles);
router.get('/admin/roles/:id', authenticate, authorize('roles', 'read'), roleController.getRoleById);
router.post(
  '/admin/roles',
  authenticate,
  authorize('roles', 'create'),
  validate({ body: roleController.createRoleSchema }),
  roleController.createRole
);
router.put(
  '/admin/roles/:id',
  authenticate,
  authorize('roles', 'update'),
  validate({ body: roleController.updateRoleSchema }),
  roleController.updateRole
);
router.delete(
  '/admin/roles/:id',
  authenticate,
  authorize('roles', 'delete'),
  roleController.deleteRole
);

// ===== ADMIN: USERS =====
router.get('/admin/users', authenticate, authorize('users', 'read'), userController.listUsers);
router.get('/admin/users/:id', authenticate, authorize('users', 'read'), userController.getUserById);
router.post(
  '/admin/users',
  authenticate,
  authorize('users', 'create'),
  validate({ body: userController.createUserSchema }),
  userController.createUser
);
router.put(
  '/admin/users/:id',
  authenticate,
  authorize('users', 'update'),
  validate({ body: userController.updateUserSchema }),
  userController.updateUser
);
router.delete(
  '/admin/users/:id',
  authenticate,
  authorize('users', 'delete'),
  userController.deleteUser
);

// ===== ADMIN: MEDIA =====
router.post(
  '/admin/media/upload',
  authenticate,
  authorize('cms', 'create'),
  uploadFlexibleImages,
  mediaController.uploadMedia
);
router.delete(
  '/admin/media',
  authenticate,
  authorize('cms', 'delete'),
  mediaController.deleteMedia
);

// ===== ADMIN: TOUR PACKAGES =====
router.get(
  '/admin/packages',
  authenticate,
  authorize('tourPackages', 'read'),
  tourPackageController.adminListPackages
);
router.get(
  '/admin/packages/:id',
  authenticate,
  authorize('tourPackages', 'read'),
  tourPackageController.adminGetPackageById
);
router.post(
  '/admin/packages',
  authenticate,
  authorize('tourPackages', 'create'),
  validate({ body: tourPackageController.createTourPackageSchema }),
  tourPackageController.adminCreatePackage
);
router.put(
  '/admin/packages/:id',
  authenticate,
  authorize('tourPackages', 'update'),
  validate({ body: tourPackageController.updateTourPackageSchema }),
  tourPackageController.adminUpdatePackage
);
router.delete(
  '/admin/packages/:id',
  authenticate,
  authorize('tourPackages', 'delete'),
  tourPackageController.adminDeletePackage
);

// ===== ADMIN: TOUR SCHEDULES =====
router.get(
  '/admin/schedules',
  authenticate,
  authorize('tourSchedules', 'read'),
  tourScheduleController.listSchedules
);
router.get(
  '/admin/schedules/:id',
  authenticate,
  authorize('tourSchedules', 'read'),
  tourScheduleController.getScheduleById
);
router.post(
  '/admin/schedules',
  authenticate,
  authorize('tourSchedules', 'create'),
  validate({ body: tourScheduleController.createTourScheduleSchema }),
  tourScheduleController.createSchedule
);
router.put(
  '/admin/schedules/:id',
  authenticate,
  authorize('tourSchedules', 'update'),
  validate({ body: tourScheduleController.updateTourScheduleSchema }),
  tourScheduleController.updateSchedule
);
router.delete(
  '/admin/schedules/:id',
  authenticate,
  authorize('tourSchedules', 'delete'),
  tourScheduleController.deleteSchedule
);

// ===== ADMIN: INQUIRIES =====
router.get(
  '/admin/inquiries',
  authenticate,
  authorize('inquiries', 'read'),
  bookingInquiryController.adminListInquiries
);
router.patch(
  '/admin/inquiries/:id',
  authenticate,
  authorize('inquiries', 'update'),
  validate({ body: bookingInquiryController.updateInquirySchema }),
  bookingInquiryController.adminUpdateInquiry
);
router.delete(
  '/admin/inquiries/:id',
  authenticate,
  authorize('inquiries', 'delete'),
  bookingInquiryController.adminDeleteInquiry
);

// ===== ADMIN: BANNERS =====
router.get('/admin/banners', authenticate, authorize('cms', 'read'), bannerController.adminListBanners);
router.get(
  '/admin/banners/:id',
  authenticate,
  authorize('cms', 'read'),
  bannerController.adminGetBannerById
);
router.post(
  '/admin/banners',
  authenticate,
  authorize('cms', 'create'),
  validate({ body: bannerController.createBannerSchema }),
  bannerController.adminCreateBanner
);
router.put(
  '/admin/banners/:id',
  authenticate,
  authorize('cms', 'update'),
  validate({ body: bannerController.updateBannerSchema }),
  bannerController.adminUpdateBanner
);
router.delete(
  '/admin/banners/:id',
  authenticate,
  authorize('cms', 'delete'),
  bannerController.adminDeleteBanner
);

// ===== ADMIN: BLOG CATEGORIES & BLOGS =====
router.get(
  '/admin/blog-categories',
  authenticate,
  authorize('cms', 'read'),
  blogController.adminListBlogCategories
);
router.post(
  '/admin/blog-categories',
  authenticate,
  authorize('cms', 'create'),
  validate({ body: blogController.createBlogCategorySchema }),
  blogController.adminCreateBlogCategory
);
router.put(
  '/admin/blog-categories/:id',
  authenticate,
  authorize('cms', 'update'),
  validate({ body: blogController.updateBlogCategorySchema }),
  blogController.adminUpdateBlogCategory
);
router.delete(
  '/admin/blog-categories/:id',
  authenticate,
  authorize('cms', 'delete'),
  blogController.adminDeleteBlogCategory
);

router.get('/admin/blogs', authenticate, authorize('cms', 'read'), blogController.adminListBlogs);
router.get(
  '/admin/blogs/:id',
  authenticate,
  authorize('cms', 'read'),
  blogController.adminGetBlogById
);
router.post(
  '/admin/blogs',
  authenticate,
  authorize('cms', 'create'),
  validate({ body: blogController.createBlogSchema }),
  blogController.adminCreateBlog
);
router.put(
  '/admin/blogs/:id',
  authenticate,
  authorize('cms', 'update'),
  validate({ body: blogController.updateBlogSchema }),
  blogController.adminUpdateBlog
);
router.delete(
  '/admin/blogs/:id',
  authenticate,
  authorize('cms', 'delete'),
  blogController.adminDeleteBlog
);

// ===== ADMIN: TESTIMONIALS =====
router.get(
  '/admin/testimonials',
  authenticate,
  authorize('cms', 'read'),
  testimonialController.adminListTestimonials
);
router.post(
  '/admin/testimonials',
  authenticate,
  authorize('cms', 'create'),
  validate({ body: testimonialController.createTestimonialSchema }),
  testimonialController.adminCreateTestimonial
);
router.put(
  '/admin/testimonials/:id',
  authenticate,
  authorize('cms', 'update'),
  validate({ body: testimonialController.updateTestimonialSchema }),
  testimonialController.adminUpdateTestimonial
);
router.delete(
  '/admin/testimonials/:id',
  authenticate,
  authorize('cms', 'delete'),
  testimonialController.adminDeleteTestimonial
);

// ===== ADMIN: TRIP GALLERIES =====
router.get(
  '/admin/galleries',
  authenticate,
  authorize('cms', 'read'),
  tripGalleryController.adminListGalleries
);
router.post(
  '/admin/galleries',
  authenticate,
  authorize('cms', 'create'),
  validate({ body: tripGalleryController.createTripGallerySchema }),
  tripGalleryController.adminCreateGallery
);
router.put(
  '/admin/galleries/:id',
  authenticate,
  authorize('cms', 'update'),
  validate({ body: tripGalleryController.updateTripGallerySchema }),
  tripGalleryController.adminUpdateGallery
);
router.delete(
  '/admin/galleries/:id',
  authenticate,
  authorize('cms', 'delete'),
  tripGalleryController.adminDeleteGallery
);

// ===== ADMIN: DYNAMIC PAGES =====
router.get('/admin/pages', authenticate, authorize('cms', 'read'), pageController.adminListPages);
router.get(
  '/admin/pages/:id',
  authenticate,
  authorize('cms', 'read'),
  pageController.adminGetPageById
);
router.post(
  '/admin/pages',
  authenticate,
  authorize('cms', 'create'),
  validate({ body: pageController.createPageSchema }),
  pageController.adminCreatePage
);
router.put(
  '/admin/pages/:id',
  authenticate,
  authorize('cms', 'update'),
  validate({ body: pageController.updatePageSchema }),
  pageController.adminUpdatePage
);
router.delete(
  '/admin/pages/:id',
  authenticate,
  authorize('cms', 'delete'),
  pageController.adminDeletePage
);

// ===== ADMIN: NAVIGATION MENUS =====
router.get(
  '/admin/menus',
  authenticate,
  authorize('cms', 'read'),
  navigationMenuController.adminListMenus
);
router.post(
  '/admin/menus',
  authenticate,
  authorize('cms', 'create'),
  validate({ body: navigationMenuController.createMenuSchema }),
  navigationMenuController.adminCreateMenu
);
router.put(
  '/admin/menus/:id',
  authenticate,
  authorize('cms', 'update'),
  validate({ body: navigationMenuController.updateMenuSchema }),
  navigationMenuController.adminUpdateMenu
);
router.delete(
  '/admin/menus/:id',
  authenticate,
  authorize('cms', 'delete'),
  navigationMenuController.adminDeleteMenu
);

// ===== ADMIN: SITE SETTINGS =====
router.get(
  '/admin/settings',
  authenticate,
  authorize('settings', 'read'),
  settingsController.adminGetSettings
);
router.put(
  '/admin/settings',
  authenticate,
  authorize('settings', 'update'),
  validate({ body: settingsController.updateSettingsSchema }),
  settingsController.adminUpdateSettings
);

// ===== ADMIN: LIVE CHATS =====
router.get('/admin/chats', authenticate, authorize('chats', 'read'), chatController.adminListChatRooms);
router.get(
  '/admin/chats/:roomId/messages',
  authenticate,
  authorize('chats', 'read'),
  chatController.adminGetRoomMessages
);
router.patch(
  '/admin/chats/:roomId/assign',
  authenticate,
  authorize('chats', 'update'),
  validate({ body: chatController.assignChatRoomSchema }),
  chatController.adminAssignChatRoom
);
router.patch(
  '/admin/chats/:roomId/close',
  authenticate,
  authorize('chats', 'update'),
  chatController.adminCloseChatRoom
);

export default router;
