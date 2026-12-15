import type { NextFunction, Request, Response } from 'express';
import { Blog } from '../models/blog.model';
import { BookingInquiry } from '../models/bookingInquiry.model';
import { ChatRoom } from '../models/chatRoom.model';
import { Page } from '../models/page.model';
import { Testimonial } from '../models/testimonial.model';
import { TourPackage } from '../models/tourPackage.model';
import { TourSchedule } from '../models/tourSchedule.model';
import { sendSuccess } from '../utils/response';

export const getAdminDashboard = async (
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<Response | void> => {
  try {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [
      activePackages,
      upcomingSchedules,
      newInquiries,
      totalInquiries,
      openChatRooms,
      unreadChatAgg,
      totalBlogs,
      totalTestimonials,
      totalPages,
      recentInquiries,
    ] = await Promise.all([
      TourPackage.countDocuments({ deletedAt: null, isPublished: true }),
      TourSchedule.countDocuments({
        deletedAt: null,
        status: { $ne: 'closed' },
        departureDate: { $gte: startOfToday },
      }),
      BookingInquiry.countDocuments({ status: 'new' }),
      BookingInquiry.countDocuments(),
      ChatRoom.countDocuments({ status: 'open' }),
      ChatRoom.aggregate<{ totalUnread: number }>([
        { $match: { status: 'open' } },
        { $group: { _id: null, totalUnread: { $sum: '$unreadByAdmin' } } },
      ]),
      Blog.countDocuments(),
      Testimonial.countDocuments(),
      Page.countDocuments(),
      BookingInquiry.find()
        .populate('packageId', 'title slug destination')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
    ]);

    const unreadChatByAdmin = unreadChatAgg[0]?.totalUnread ?? 0;

    return sendSuccess(
      res,
      {
        kpi: {
          activePackages,
          upcomingSchedules,
          newInquiries,
          totalInquiries,
          openChatRooms,
          unreadChatByAdmin,
          totalBlogs,
          totalTestimonials,
          totalPages,
        },
        recentInquiries,
      },
      'Dashboard summary fetched'
    );
  } catch (err) {
    return next(err);
  }
};
