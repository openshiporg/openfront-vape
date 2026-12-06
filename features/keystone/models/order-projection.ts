import type { Context as KeystoneContext } from ".keystone/types";
import type { OrderPricingProjection } from "./commerce-projections";

// An order's money, payment and fulfilment figures are computed fields. Each one used to read the
// order again on its own, so a list of 50 orders showing six such figures made 300 separate reads.
// Here every figure asked for in the same step of a request shares one read per part, for all the
// orders at once. Nothing is kept after that step, so a figure read after a change is never stale.

const PARTS = {
  pricing: `
    id
    taxRate
    lineItems { id quantity moneyAmount { amount originalAmount } }
    discounts { id discountRule { type value } }
    shippingMethods { price }
    region { id taxRate currency { code noDivisionCurrency } }
  `,
  payments: `
    id
    payments {
      id amount amountRefunded status data createdAt
      paymentCollection { paymentSessions { id amount isSelected paymentProvider { name } } }
    }
    accountLineItems { id paymentStatus amount }
    currency { code symbol }
  `,
  fulfilment: `
    id
    lineItems { quantity }
    fulfillments { canceledAt shippingLabels { id } fulfillmentItems { quantity } }
  `,
} as const;

export type OrderPart = keyof typeof PARTS;

// Keystone refuses a list read above 100 rows.
const MAX_ROWS = 100;

type Waiter<V> = { id: string; resolve: (value: V) => void; reject: (error: unknown) => void };

function batcher<V>(read: (ids: string[]) => Promise<Map<string, V>>, missing: V, perRead: number) {
  let waiting: Waiter<V>[] = [];
  const flush = async () => {
    const batch = waiting;
    waiting = [];
    const ids = [...new Set(batch.map((w) => w.id))];
    for (let i = 0; i < ids.length; i += perRead) {
      const slice = new Set(ids.slice(i, i + perRead));
      const mine = batch.filter((w) => slice.has(w.id));
      try {
        const found = await read([...slice]);
        for (const w of mine) w.resolve(found.has(w.id) ? (found.get(w.id) as V) : missing);
      } catch (error) {
        for (const w of mine) w.reject(error);
      }
    }
  };
  return (id: string) =>
    new Promise<V>((resolve, reject) => {
      // setImmediate runs after every resolver of the current step has asked.
      if (waiting.length === 0) setImmediate(flush);
      waiting.push({ id, resolve, reject });
    });
}

type Loaders = {
  parts: Partial<Record<OrderPart, (id: string) => Promise<OrderPricingProjection | null>>>;
  tax?: (id: string) => Promise<number>;
};
const perRequest = new WeakMap<object, Loaders>();

function loaders(context: KeystoneContext): Loaders {
  let entry = perRequest.get(context);
  if (!entry) {
    entry = { parts: {} };
    perRequest.set(context, entry);
  }
  return entry;
}

export function loadOrderPart(context: KeystoneContext, orderId: string, part: OrderPart) {
  const entry = loaders(context);
  let load = entry.parts[part];
  if (!load) {
    load = batcher<OrderPricingProjection | null>(
      async (ids) => {
        const rows = (await context.sudo().query.Order.findMany({
          where: { id: { in: ids } },
          take: ids.length,
          query: PARTS[part],
        })) as unknown as Array<OrderPricingProjection & { id: string }>;
        return new Map(rows.map((row) => [row.id, row]));
      },
      null,
      MAX_ROWS
    );
    entry.parts[part] = load;
  }
  return load(orderId);
}

type QuoteRow = { order?: { id: string } | null; salesTaxAmount: number; exciseTaxAmount: number; localFeeAmount: number };
const QUOTE_SUM = "salesTaxAmount exciseTaxAmount localFeeAmount";
const sumQuote = (q: QuoteRow) => q.salesTaxAmount + q.exciseTaxAmount + q.localFeeAmount;

async function orderTaxAlone(context: KeystoneContext, orderId: string) {
  const quotes = (await context.sudo().query.RegulatedTaxQuote.findMany({
    where: { order: { id: { equals: orderId } }, status: { equals: "committed" } },
    take: 2,
    query: QUOTE_SUM,
  })) as unknown as QuoteRow[];
  if (quotes.length > 1) throw new Error("Order has ambiguous regulated tax evidence");
  return quotes[0] ? sumQuote(quotes[0]) : 0;
}

// Committed regulated tax for an order. More than one committed quote is ambiguous evidence and fails.
export function loadRegulatedOrderTax(context: KeystoneContext, orderId: string) {
  const entry = loaders(context);
  if (!entry.tax) {
    const ambiguous = () => new Error("Order has ambiguous regulated tax evidence");
    const read = batcher<number | Error>(
      async (ids) => {
        const quotes = (await context.sudo().query.RegulatedTaxQuote.findMany({
          where: { order: { id: { in: ids } }, status: { equals: "committed" } },
          take: MAX_ROWS,
          query: `order { id } ${QUOTE_SUM}`,
        })) as unknown as QuoteRow[];
        const out = new Map<string, number | Error>();
        // A full page may have cut rows off, which could hide a second quote: read each order on its own.
        if (quotes.length >= MAX_ROWS) {
          await Promise.all(
            ids.map(async (id) => out.set(id, await orderTaxAlone(context, id).catch((error: Error) => error)))
          );
          return out;
        }
        // Only the order with the doubtful evidence fails; the others on the page still show.
        for (const quote of quotes) {
          const id = quote.order?.id;
          if (!id) continue;
          out.set(id, out.has(id) ? ambiguous() : sumQuote(quote));
        }
        return out;
      },
      0,
      50
    );
    entry.tax = async (id) => {
      const value = await read(id);
      if (value instanceof Error) throw value;
      return value;
    };
  }
  return entry.tax(orderId);
}
