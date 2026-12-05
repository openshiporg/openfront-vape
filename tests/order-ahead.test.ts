// Order ahead for store pickup ("Reserve online, pay in store"): the times a shopper is offered,
// what the server accepts when they choose, and what the order is placed with.
// Run: npx tsx --test tests/order-ahead.test.ts
import test from "node:test";
import assert from "node:assert/strict";

import {
  checkShopperPickupTime,
  mergeStorePickup,
  pickupIsLater,
  pickupTimesFor,
  readOrderPickupTime,
  readStorePickup,
  resolveOrderPickupTime,
  validateStorePickup,
} from "../features/storefront/lib/pickup/store-pickup";

const hours = { monday: "10am - 7pm", tuesday: "10am - 7pm", wednesday: "10am - 7pm", thursday: "10am - 7pm", friday: "10am - 7pm", saturday: "10am - 7pm", sunday: "Closed" };
const metadata = { business: { legalName: "Cloud Nine Vapor LLC" }, pickup: { hours, timeZone: "America/New_York", leadMinutes: 30, closedDates: [] as string[] } };
const at = (iso: string) => new Date(iso);

test("no posted hours: no pickup times, nothing changes for the store", () => {
  assert.equal(pickupTimesFor({}), null);
  assert.deepEqual(checkShopperPickupTime({}, ""), { ok: true, pickupTime: null });
  assert.equal(resolveOrderPickupTime({}, { at: "2026-12-07T16:00:00.000Z" }), null);
  assert.equal(readStorePickup(undefined).leadMinutes, 30);
});

test("open counter: as soon as possible, or a later time today or on another day", () => {
  const now = at("2026-12-07T17:05:00Z"); // Monday 12:05 pm in Tampa
  const times = pickupTimesFor(metadata, now)!;
  assert.equal(times.openNow, true);
  assert.equal(times.timeZoneName, "Eastern Time");
  assert.deepEqual(times.groups.slice(0, 2).map((group) => group.label), ["Today", "Tomorrow"]);
  assert.equal(times.groups[0].slots[0].label, "12:45 PM"); // 30 minutes lead, on the quarter hour
  assert.equal(times.groups[0].slots.at(-1)!.label, "6:45 PM"); // never at or after closing
  assert.ok(!times.groups.some((group) => group.label.startsWith("Sun")), "Sunday is closed");
  assert.deepEqual(checkShopperPickupTime(metadata, "", now), { ok: true, pickupTime: null });
  const later = times.groups[1].slots[2].value;
  const chosen = checkShopperPickupTime(metadata, later, now);
  assert.ok(chosen.ok && chosen.pickupTime?.at === later && /Tue, Dec 8, 11:00 AM EST/.test(chosen.pickupTime.label));
});

test("closed counter: no ASAP, the next open times are offered; never a dead end", () => {
  const now = at("2026-12-06T03:00:00Z"); // Saturday 10 pm
  const times = pickupTimesFor(metadata, now)!;
  assert.equal(times.openNow, false);
  assert.equal(times.groups[0].label, "Mon, Dec 7"); // Sunday closed
  assert.equal(times.groups[0].slots[0].label, "10:30 AM");
  const asap = checkShopperPickupTime(metadata, "", now);
  assert.equal(asap.ok, false);
  // The order itself is never refused: ASAP while closed is placed for the first open time.
  const placed = resolveOrderPickupTime(metadata, { asap: true }, now)!;
  assert.equal(placed.at, times.groups[0].slots[0].value);
  assert.equal(placed.adjusted, true);
});

test("a time that is not offered is refused when chosen, and moved to the first open time at placement", () => {
  const now = at("2026-12-07T17:05:00Z");
  assert.equal(checkShopperPickupTime(metadata, "2026-12-07T23:30:00.000Z", now).ok, true); // 6:30 pm is offered
  assert.equal(checkShopperPickupTime(metadata, "2026-12-08T00:00:00.000Z", now).ok, false); // 7 pm is closing
  assert.equal(checkShopperPickupTime(metadata, "not a time", now).ok, false);
  const passed = resolveOrderPickupTime(metadata, { at: "2026-12-07T15:00:00.000Z" }, now)!; // 10 am, gone
  assert.equal(passed.adjusted, true);
  assert.equal(new Date(passed.at).getTime() > now.getTime(), true);
});

test("closed dates and settings validation", () => {
  const holiday = { ...metadata, pickup: { ...metadata.pickup, closedDates: ["2026-12-08"] } };
  const times = pickupTimesFor(holiday, at("2026-12-07T17:05:00Z"))!;
  assert.ok(!times.groups.some((group) => group.label === "Tomorrow"));
  assert.deepEqual(validateStorePickup({ hours, timeZone: "America/New_York", leadMinutes: "30", closedDates: "2026-12-25" }), []);
  assert.equal(validateStorePickup({ hours: { ...hours, monday: "whenever" }, timeZone: "Nowhere/City", leadMinutes: "-1", closedDates: "25/12" }).length, 4);
  const merged = mergeStorePickup({ business: { legalName: "x" } }, { hours, timeZone: "America/Chicago", leadMinutes: "15", closedDates: "2026-12-25, 2027-01-01" });
  assert.deepEqual(merged.business, { legalName: "x" });
  assert.deepEqual(readStorePickup(merged).closedDates, ["2026-12-25", "2027-01-01"]);
  assert.equal(readStorePickup(merged).leadMinutes, 15);
});

test("staff: a scheduled order waits until an hour before its time", () => {
  const order = readOrderPickupTime({ pickupTime: { at: "2026-12-08T16:00:00.000Z", timeZone: "America/New_York", label: "Tue, Dec 8, 11:00 AM EST" } })!;
  assert.equal(order.label, "Tue, Dec 8, 11:00 AM EST");
  assert.equal(pickupIsLater(order, at("2026-12-07T17:05:00Z")), true);
  assert.equal(pickupIsLater(order, at("2026-12-08T15:10:00Z")), false);
  assert.equal(readOrderPickupTime({ pickupTime: { asap: true } }), null);
});
