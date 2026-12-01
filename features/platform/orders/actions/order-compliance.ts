'use server';

import { sessionContext } from '@/features/platform/lib/session-context';

export type OrderComplianceEvent = {
  id: string;
  eventType: string;
  resourceType: string;
  resourceId: string;
  reasonCode: string | null;
  occurredAt: string;
  decisionId: string | null;
};

export type OrderComplianceResult = { success: true; events: OrderComplianceEvent[]; canOpenLedger: boolean } | { success: false; error: string };

export async function getOrderCompliance(orderId: string): Promise<OrderComplianceResult> {
  const context = await sessionContext();
  if (!context.session?.itemId) return { success: false, error: 'Sign in again to view compliance records.' };
  try {
    // Staff who can open the order but not the compliance ledger (clerk, sales associate) still
    // need to know the order's checkout record exists. They get this order's events only, and only
    // the summary fields below; evidence, actors and payloads stay with compliance readers.
    const canReadLedger = Boolean(
      context.session?.data?.role?.canReadCompliance || context.session?.data?.role?.canManageCompliance
    );
    let reader = context.query;
    if (!canReadLedger) {
      const order = await context.query.Order.findOne({ where: { id: orderId }, query: 'id' }).catch(() => null);
      if (!order) return { success: false, error: "You don't have permission to view compliance records." };
      reader = context.sudo().query;
    }
    const rows = await reader.ComplianceEvent.findMany({
      where: {
        OR: [
          { order: { id: { equals: orderId } } },
          { resourceType: { equals: 'Order' }, resourceId: { equals: orderId } },
        ],
      },
      orderBy: [{ occurredAt: 'desc' }],
      take: 50,
      query: 'id eventType resourceType resourceId reasonCode occurredAt decision { id }',
    });
    return {
      success: true,
      canOpenLedger: canReadLedger,
      events: rows.map((row: any) => ({
        id: row.id,
        eventType: row.eventType,
        resourceType: row.resourceType,
        resourceId: row.resourceId,
        reasonCode: row.reasonCode ?? null,
        occurredAt: row.occurredAt,
        decisionId: canReadLedger ? row.decision?.id ?? null : null,
      })),
    };
  } catch (error) {
    const message = String((error as any)?.message || '');
    return {
      success: false,
      error: /access denied|not allowed|permission/i.test(message) ? "You don't have permission to view compliance records." : 'Unable to load compliance records.',
    };
  }
}
