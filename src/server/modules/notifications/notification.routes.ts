import { Router, Response, NextFunction } from 'express';
import prisma from '../../config/prisma.js';
import { sendSuccess } from '../../utils/response.util.js';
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
    await prisma.notification.update({
      where: { id },
      data: { isRead: true, readAt: new Date() },
    });
    return sendSuccess(res, { success: true });
  } catch (error) {
    next(error);
  }
});
