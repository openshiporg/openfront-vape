import { notFound } from 'next/navigation';
import { PageBreadcrumbs } from '@/features/dashboard/components/PageBreadcrumbs';
import { OrderPageClient } from './OrderPageClient';
import { getOrder } from '@/features/platform/orders/actions';
import { keystoneClient } from '@/features/dashboard/lib/keystoneClient';
import { OrderComplianceSection } from '../components/OrderComplianceSection';
import { PickupOrderActions } from '../components/PickupOrderActions';
import { readOrderPickupTime } from '@/features/storefront/lib/pickup/store-pickup';
import { getPickupState } from '../actions/pickup-state';

interface OrderPageParams {
  params: Promise<{
    id: string;
  }>;
}

export async function OrderDetailPage({ params }: OrderPageParams) {
  const resolvedParams = await params;
  const itemId = resolvedParams.id;

  const response = await getOrder(itemId);

  // A missing or unreadable order is a 404, never a 500.
  const order = response.success ? response.data?.order : null;
  if (!order) notFound();

  // Extract UI configuration
  // Store pickup: every shipping method is the pickup option (see regulated/pickup.ts).
  const methods: any[] = order.shippingMethods || [];
  const isPickup = methods.length > 0 && methods.every((method: any) => method?.shippingOption?.data?.pickup === true);

  // Display only: the refund mutation re-checks both permissions on the server.
  const auth = await keystoneClient(`{ authenticatedItem { ... on User { role { canManageReturns canManagePayments } } } }`);
  const role = auth.success ? auth.data?.authenticatedItem?.role : null;
  const canRefund = !!(role?.canManageReturns && role?.canManagePayments);

  const pickup = isPickup ? await getPickupState(order.id) : null;

  const uiConfig = {
    hideDelete: false,
  };

  return (
    <>
      <PageBreadcrumbs
        items={[
          { type: 'link', label: 'Dashboard', href: '' },
          { type: 'page', label: 'Platform' },
          { type: 'link', label: 'Orders', href: '/platform/orders' },
          { type: 'page', label: `#${order.displayId || order.id}` },
        ]}
      />
      <OrderPageClient
        order={order}
        isPickup={isPickup}
        canRefund={canRefund}
        id={itemId}
        listKey="orders"
        fieldModes={{}}
        fieldPositions={{}}
        uiConfig={uiConfig}
        compliance={
          <>
            <PickupOrderActions
              orderId={order.id}
              status={order.status}
              isPickup={isPickup}
              payAtPickupPending={pickup ? pickup.payAtPickupPending : Boolean(order.payments?.some((payment: any) => payment.status === 'pending'))}
              paid={pickup ? pickup.paid : Boolean(order.payments?.some((payment: any) => payment.status === 'captured'))}
              canHandOver={pickup?.canHandOver ?? false}
              handedOver={order.status === 'completed'}
              pickupTime={isPickup ? readOrderPickupTime(order.metadata) : null}
            />
            <OrderComplianceSection orderId={order.id} />
          </>
        }
      />
    </>
  );
} 