"use client"

import { SegmentedButton, SegmentedTrack } from "@/features/storefront/modules/common/components/vape/segmented"
import type { PickupTimes } from "@/features/storefront/lib/pickup/store-pickup"

/**
 * Store pickup time, chosen at checkout only (the product page is a plain Add to bag). While the
 * counter is open the shopper takes "as soon as possible" or a later time; while it is closed the
 * next open times are offered and the first is already chosen, so an order can always be placed.
 * Controlled: the Delivery step saves the value when the shopper continues.
 */
export default function PickupTime({
  times,
  later,
  value,
  onLater,
  onChoose,
}: {
  times: PickupTimes
  later: boolean
  value: string
  onLater: (later: boolean) => void
  onChoose: (value: string) => void
}) {
  const all = times.groups.flatMap((group) => group.slots)
  const scheduling = all.length > 0 && (later || !times.openNow)
  const group = times.groups.find((entry) => entry.slots.some((slot) => slot.value === value)) ?? times.groups[0]
  const clock = group?.slots.find((slot) => slot.value === value)?.label
  const asapText = times.leadMinutes ? `Ready in about ${times.leadMinutes} minutes.` : "Ready when you get here."

  return (
    <div className="flex min-w-0 flex-col gap-3" data-testid="pickup-time">
      <p className="text-[15px] leading-[20px] font-medium text-vp-ink">Pickup time</p>
      {!times.openNow && (
        <p role="status" className="text-[14px] leading-[20px] text-vp-ink-2">
          {all.length
            ? "The pickup counter is closed right now. Choose a pickup time and your order will be ready then."
            : "The pickup counter is closed right now. Your order will be ready when it opens."}
        </p>
      )}
      {times.openNow && all.length > 0 && (
        <SegmentedTrack label="Pickup time">
          <SegmentedButton active={!scheduling} onClick={() => onLater(false)}>As soon as possible</SegmentedButton>
          <SegmentedButton active={scheduling} onClick={() => onLater(true)}>Schedule for later</SegmentedButton>
        </SegmentedTrack>
      )}
      {!scheduling && times.openNow && <p className="text-[14px] leading-[20px] text-vp-ink-2">{asapText}</p>}
      {scheduling && (
        <>
          <SegmentedTrack label="Pickup day" wrap>
            {times.groups.map((entry) => (
              <SegmentedButton
                key={entry.label}
                active={entry.label === group?.label}
                className="whitespace-nowrap"
                // Keep the same clock time on the new day when that day offers it.
                onClick={() => onChoose((entry.slots.find((slot) => slot.label === clock) ?? entry.slots[0]).value)}
              >
                {entry.label}
              </SegmentedButton>
            ))}
          </SegmentedTrack>
          <div
            role="group"
            aria-label={`Pickup time, ${group?.label ?? ""}`}
            className="grid max-h-60 grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-1 overflow-y-auto p-px"
          >
            {(group?.slots ?? []).map((slot) => (
              <SegmentedButton
                key={slot.value}
                active={slot.value === value}
                className="min-h-11 rounded-[4px] border border-vp-line font-vp-mono text-[13px] whitespace-nowrap"
                onClick={() => onChoose(slot.value)}
              >
                {slot.label}
              </SegmentedButton>
            ))}
          </div>
          <p aria-live="polite" className="text-[14px] leading-[20px] text-vp-ink-2">
            Pickup {group?.label === "Today" || group?.label === "Tomorrow" ? group.label.toLowerCase() : `on ${group?.label ?? ""}`} at{" "}
            <strong className="font-vp-mono text-vp-ink">{clock}</strong> · times in {times.timeZoneName}
          </p>
        </>
      )}
    </div>
  )
}
