// Store pickup times for "Reserve online, pay in store". The merchant's counter hours, time zone,
// lead time and closed dates live in Store.metadata.pickup (no schema change):
//   { hours: { monday: "10am – 7pm", ..., sunday: "Closed" }, timeZone, leadMinutes, closedDates }
// The chosen time is Cart.metadata.pickupTime, copied to Order.metadata.pickupTime with the order.
// Pure: shared by the server (checks), the checkout (offers) and the dashboards (shows).

import { STOREFRONT_DAYS, type StorefrontDay, type StorefrontHours } from "./days";
import {
  PICKUP_LEAD_LIMITS,
  checkPickupTime,
  groupPickupSlots,
  hasReadableHours,
  hoursWithClosedDates,
  parseClosedDates,
  pickupOpenNow,
  pickupSlots,
  pickupTimeFull,
  timeZoneName,
  type PickupGroup,
  type PickupSettings,
} from "./pickup-slots";
import { parseHours } from "./open-now";

export const DEFAULT_VAPE_PICKUP_LEAD_MINUTES = 30;
export const DEFAULT_PICKUP_TIME_ZONE = "America/New_York";

export type StorePickup = {
  hours: StorefrontHours;
  timeZone: string;
  leadMinutes: number;
  closedDates: string[];
};

export type PickupTimes = { openNow: boolean; leadMinutes: number; timeZoneName: string; groups: PickupGroup[] };

/** What the order carries: the instant, the zone it was chosen in and the text staff read. */
export type OrderPickupTime = { at: string; timeZone: string; label: string; adjusted?: boolean };

const asObject = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

export function validTimeZone(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value.trim() }).format(new Date());
    return value.trim();
  } catch {
    return null;
  }
}

export function readStorePickup(metadata: unknown): StorePickup {
  const pickup = asObject(asObject(metadata).pickup);
  const rawHours = asObject(pickup.hours);
  const hours = Object.fromEntries(
    STOREFRONT_DAYS.map((day) => [day, typeof rawHours[day] === "string" ? String(rawHours[day]).trim() : ""]),
  ) as StorefrontHours;
  const lead = Number(pickup.leadMinutes);
  return {
    hours,
    timeZone: validTimeZone(pickup.timeZone) ?? DEFAULT_PICKUP_TIME_ZONE,
    leadMinutes:
      Number.isInteger(lead) && lead >= PICKUP_LEAD_LIMITS.min && lead <= PICKUP_LEAD_LIMITS.max ? lead : DEFAULT_VAPE_PICKUP_LEAD_MINUTES,
    closedDates: parseClosedDates(pickup.closedDates) ?? [],
  };
}

const settingsOf = (pickup: StorePickup): PickupSettings => ({ leadMinutes: pickup.leadMinutes, closedDates: pickup.closedDates });

/** Whether the merchant has posted counter hours we can read. Without them pickup is "when ready", as before. */
export function pickupTimesEnabled(pickup: StorePickup) {
  return hasReadableHours(pickup.hours);
}

/** Problems that stop a Store Settings save, keyed to the field label. */
export function validateStorePickup(input: { hours: Record<string, string>; timeZone: string; leadMinutes: number | string; closedDates: string }): string[] {
  const errors: string[] = [];
  for (const day of STOREFRONT_DAYS) {
    const text = String(input.hours?.[day] ?? "").trim();
    if (text && parseHours(text) === null) errors.push(`Pickup hours for ${day[0].toUpperCase()}${day.slice(1)}: write it like "10am – 7pm" or "Closed"`);
  }
  if (!validTimeZone(input.timeZone)) errors.push("Pickup time zone is not a time zone");
  const lead = Number(input.leadMinutes);
  if (!Number.isInteger(lead) || lead < PICKUP_LEAD_LIMITS.min || lead > PICKUP_LEAD_LIMITS.max) {
    errors.push(`Pickup lead time must be a whole number of minutes from ${PICKUP_LEAD_LIMITS.min} to ${PICKUP_LEAD_LIMITS.max}`);
  }
  if (parseClosedDates(input.closedDates) === null) errors.push("Closed dates must be written as YYYY-MM-DD, separated by commas");
  return errors;
}

export function mergeStorePickup(
  metadata: unknown,
  input: { hours: Record<string, string>; timeZone: string; leadMinutes: number | string; closedDates: string },
): Record<string, unknown> {
  return {
    ...asObject(metadata),
    pickup: {
      hours: Object.fromEntries(STOREFRONT_DAYS.map((day) => [day, String(input.hours?.[day] ?? "").trim()])),
      timeZone: validTimeZone(input.timeZone) ?? DEFAULT_PICKUP_TIME_ZONE,
      leadMinutes: Number(input.leadMinutes),
      closedDates: parseClosedDates(input.closedDates) ?? [],
    },
  };
}

/** The checkout's offer: null when the store has posted no counter hours. */
export function pickupTimesFor(metadata: unknown, now = new Date()): PickupTimes | null {
  const pickup = readStorePickup(metadata);
  if (!pickupTimesEnabled(pickup)) return null;
  const settings = settingsOf(pickup);
  const slots = pickupSlots(pickup.hours, pickup.timeZone, settings, now);
  return {
    openNow: pickupOpenNow(pickup.hours, pickup.timeZone, settings, now),
    leadMinutes: pickup.leadMinutes,
    timeZoneName: timeZoneName(pickup.timeZone, now),
    groups: groupPickupSlots(slots, pickup.timeZone, now),
  };
}

/** This week's hours as the storefront shows them, holidays written in as "Closed". */
export function pickupHoursThisWeek(metadata: unknown, now = new Date()): Partial<Record<StorefrontDay, string>> {
  const pickup = readStorePickup(metadata);
  return hoursWithClosedDates(pickup.hours, pickup.timeZone, settingsOf(pickup), now);
}

export function orderPickupTime(at: Date, timeZone: string, adjusted = false): OrderPickupTime {
  return { at: at.toISOString(), timeZone, label: pickupTimeFull(at, timeZone), ...(adjusted ? { adjusted: true } : {}) };
}

/**
 * The strict check when the shopper picks a time (before any payment): empty is "as soon as
 * possible" and needs an open counter; a time must be one the checkout offers.
 */
export function checkShopperPickupTime(metadata: unknown, value: unknown, now = new Date()):
  | { ok: true; pickupTime: OrderPickupTime | null }
  | { ok: false; message: string } {
  const pickup = readStorePickup(metadata);
  if (!pickupTimesEnabled(pickup)) return { ok: true, pickupTime: null };
  const result = checkPickupTime(pickup.hours, pickup.timeZone, settingsOf(pickup), value, now);
  if (!result.ok) return { ok: false, message: result.message.replace("The store is closed", "The pickup counter is closed") };
  return { ok: true, pickupTime: result.scheduledFor ? orderPickupTime(result.scheduledFor, pickup.timeZone) : null };
}

/**
 * The time the order is placed with. Never refuses: the order is already reserved or paid by
 * now, so a time that has passed or an ASAP order while closed gets the first open time instead
 * (marked adjusted), the way a counter would.
 */
export function resolveOrderPickupTime(metadata: unknown, saved: unknown, now = new Date()): OrderPickupTime | null {
  const pickup = readStorePickup(metadata);
  if (!pickupTimesEnabled(pickup)) return null;
  const at = asObject(saved).at;
  const strict = checkShopperPickupTime(metadata, typeof at === "string" ? at : "", now);
  if (strict.ok) return strict.pickupTime;
  const first = pickupSlots(pickup.hours, pickup.timeZone, settingsOf(pickup), now)[0];
  return first ? orderPickupTime(first, pickup.timeZone, true) : null;
}

/** Order.metadata.pickupTime, when it is one. */
export function readOrderPickupTime(metadata: unknown): OrderPickupTime | null {
  const value = asObject(asObject(metadata).pickupTime);
  if (typeof value.at !== "string" || Number.isNaN(new Date(value.at).getTime())) return null;
  const timeZone = validTimeZone(value.timeZone) ?? DEFAULT_PICKUP_TIME_ZONE;
  return { at: value.at, timeZone, label: typeof value.label === "string" && value.label ? value.label : pickupTimeFull(value.at, timeZone), ...(value.adjusted ? { adjusted: true } : {}) };
}

/** Staff see a scheduled order as waiting until an hour before its pickup time. */
export const SCHEDULED_WINDOW_MINUTES = 60;
export function pickupIsLater(pickupTime: OrderPickupTime | null, now = new Date()) {
  return Boolean(pickupTime && new Date(pickupTime.at).getTime() - now.getTime() > SCHEDULED_WINDOW_MINUTES * 60_000);
}
