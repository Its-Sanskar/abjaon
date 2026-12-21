import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess, sendError } from '../../utils/response.util.js';
import { authenticate } from '../../middlewares/auth.middleware.js';
import { RequestWithId } from '../../middlewares/request-logger.js';

export const notificationRoutes = Router();

notificationRoutes.get('/', authenticate, async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { userId } = req.user!;
    const notifications = await prisma.notification.findMany({
      where: { recipientUserId: userId },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return sendSuccess(res, notifications);
  } catch (error) {
    next(error);
  }
});

notificationRoutes.post('/:id/read', authenticate, async (req: RequestWithId, res: Response, next: NextFunction) => {
  try {
    const { id } = req.params;
    const { userId } = req.user!;
    const updated = await prisma.notification.updateMany({
      where: {
        id,
        recipientUserId: userId,
      },
      data: { isRead: true, readAt: new Date() },
    });
    if (updated.count === 0) {
      return sendError(res, 'NOT_FOUND', 'Notification not found.', 404);
    }
    return sendSuccess(res, { success: true });
  } catch (error) {
    next(error);
  }
});
