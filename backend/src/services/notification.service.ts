import { prisma } from '../lib/prisma';
import { getRolesWithPermission } from '../auth/permissions';

type NotificationType =
  | 'PAYROLL_SCHEDULED'
  | 'PAYROLL_COMPLETED'
  | 'PAYROLL_FAILED'
  | 'DEPOSIT_SUCCESS'
  | 'LOW_BALANCE'
  | 'EMPLOYEE_ADDED'
  | 'GENERAL';
type NotificationChannel = 'IN_APP' | 'EMAIL' | 'SMS';

class NotificationService {
  async create(params: {
    companyId: string;
    userId: string;
    type: NotificationType;
    title: string;
    message: string;
    channel?: NotificationChannel;
  }) {
    return prisma.notification.create({
      data: {
        companyId: params.companyId,
        userId: params.userId,
        type: params.type,
        title: params.title,
        message: params.message,
        channel: params.channel || 'IN_APP',
      },
    });
  }

  async notifyCompanyAdmins(params: {
    companyId: string;
    type: NotificationType;
    title: string;
    message: string;
  }) {
    // Everyone who works with the money: owner, the approver, and HR who prepared it.
    const moneyRoles = getRolesWithPermission('wallet.read');
    const recipients = await prisma.user.findMany({
      where: {
        companyId: params.companyId,
        role: { in: moneyRoles },
        isActive: true,
      },
      select: { id: true },
    });

    const notifications = recipients.map((recipient: { id: string }) => ({
      companyId: params.companyId,
      userId: recipient.id,
      type: params.type,
      channel: 'IN_APP' as NotificationChannel,
      title: params.title,
      message: params.message,
    }));

    if (notifications.length > 0) {
      await prisma.notification.createMany({ data: notifications });
    }
  }
}

export const notificationService = new NotificationService();
