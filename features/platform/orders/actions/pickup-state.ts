'use server';

import { permissions } from '@/features/keystone/access';
import { sessionContext } from '@/features/platform/lib/session-context';

export type PickupState = { payAtPickupPending: boolean; paid: boolean; canHandOver: boolean };

/**
 * Counter state for one order. Staff who can manage orders (who may take the counter payment)
 * get the payment state even when their role cannot browse Payment records; only the two
 * statuses are returned, never amounts or provider data.
 */
export async function getPickupState(orderId: string): Promise<PickupState> {
  const context = await sessionContext();
  const session = context.session;
  const none = { payAtPickupPending: false, paid: false, canHandOver: false };
  if (!session?.itemId || !permissions.canManageOrders({ session })) return none;
  const order = await context.query.Order.findOne({ where: { id: orderId }, query: 'id' }).catch(() => null);
  if (!order) return none;
  const payments = await context.sudo().prisma.payment.findMany({ where: { orderId }, select: { status: true } });
  return {
    payAtPickupPending: payments.some((payment: { status: string }) => payment.status === 'pending'),
    paid: payments.some((payment: { status: string }) => payment.status === 'captured'),
    canHandOver: permissions.canManageFulfillments({ session }),
  };
}
