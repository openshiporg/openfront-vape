import { assertCartAccess, withCartMutationLock } from "../security/cart-access";
import { cartIsPickup } from "../regulated/pickup";
import { shopperError } from "../lib/shopperError";
import { checkShopperPickupTime, pickupTimesEnabled, readOrderPickupTime, readStorePickup } from "../../storefront/lib/pickup/store-pickup";

/**
 * The shopper's pickup time for a "Reserve online, pay in store" cart: empty is "as soon as
 * possible" (the counter must be open), otherwise one of the times the checkout offers. It is
 * Cart.metadata.pickupTime only: it is not part of the compliance evidence or the payment, so
 * choosing a time never resets the age check, the carrier decision or the payment session.
 */
export default async function setActiveCartPickupTime(
  _root: unknown,
  { cartId, pickupAt }: { cartId: string; pickupAt?: string | null },
  context: any,
) {
  return withCartMutationLock(context, cartId, async (tx) => {
    await assertCartAccess(tx, cartId);
    const sudo = tx.sudo();
    const cart = await sudo.query.Cart.findOne({
      where: { id: cartId },
      query: "id metadata order { id } shippingMethods { id shippingOption { id data } }",
    });
    if (!cart || cart.order?.id) throw shopperError("Cart not found", "CART_NOT_FOUND");
    if (!cartIsPickup(cart)) throw shopperError("Choose store pickup before choosing a pickup time.", "PICKUP_NOT_SELECTED");
    const store = (await sudo.query.Store.findMany({ take: 1, query: "id metadata" }))[0];
    if (!pickupTimesEnabled(readStorePickup(store?.metadata))) {
      throw shopperError("This store has not posted pickup hours. Your order will be ready when the store has it ready.", "PICKUP_TIMES_NOT_OFFERED");
    }
    const result = checkShopperPickupTime(store?.metadata, pickupAt ?? "");
    if (!result.ok) throw shopperError(result.message, "PICKUP_TIME_UNAVAILABLE");
    const { pickupTime: _previous, ...rest } = cart.metadata && typeof cart.metadata === "object" && !Array.isArray(cart.metadata) ? cart.metadata : ({} as Record<string, unknown>);
    const metadata = result.pickupTime ? { ...rest, pickupTime: result.pickupTime } : { ...rest, pickupTime: { asap: true } };
    await sudo.prisma.cart.update({ where: { id: cartId }, data: { metadata } });
    return { pickupTime: readOrderPickupTime(metadata), asap: !result.pickupTime };
  });
}
