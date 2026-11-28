import { releaseBlockers } from "@/features/regulated-commerce/core/release-gate";
import { keystoneContext } from "@/features/keystone/context";
import Wrapper from "@/features/storefront/modules/checkout/components/payment-wrapper";
import CheckoutForm from "@/features/storefront/modules/checkout/templates/checkout-form";
import CheckoutSummary from "@/features/storefront/modules/checkout/templates/checkout-summary";
import { retrieveCart } from "@/features/storefront/lib/data/cart";
import { getUser } from "@/features/storefront/lib/data/user";
import React from "react"
import LocalizedClientLink from "@/features/storefront/modules/common/components/localized-client-link"
import ChevronDown from "@/features/storefront/modules/common/icons/chevron-down"
import OpenfrontCTA from "@/features/storefront/modules/layout/components/openfront-cta"
import VapeShell from "@/features/storefront/modules/layout/components/vape-shell"
import Logo from "@/features/storefront/modules/layout/components/logo"
import InteractiveLink from "@/features/storefront/modules/common/components/interactive-link"
import StatusDot from "@/features/storefront/modules/common/components/vape/status-dot"
import { Metadata } from "next"
import { complianceReasonLines } from "@/features/storefront/modules/checkout/lib/compliance-reasons"

export const metadata = {
  title: "Checkout",
};

export async function CheckoutPage() {
  const [blockers, cart] = await Promise.all([releaseBlockers(keystoneContext), retrieveCart()]);
  const bagEmpty = !cart?.lineItems?.length;

  if (!cart || blockers.length || bagEmpty) {
    // An empty bag is not an outage: say so plainly, and keep the "isn't available" heading for a real stop.
    const onlyEmpty = bagEmpty && !blockers.length;
    const reasons = onlyEmpty
      ? ["Add something to your bag to check out."]
      : [...(bagEmpty ? ["Your bag is empty."] : []), ...complianceReasonLines(blockers)];
    return (
      <main className="mx-auto flex min-h-[50vh] w-full max-w-[1320px] flex-col justify-center gap-5 px-4 py-16 sm:px-6 sm:py-24">
        <h1 className="vp-sign text-[40px] text-vp-ink sm:text-[52px]">
          <StatusDot tone={blockers.length ? "danger" : "muted"} className="relative -top-[0.13em] mr-3 size-3" />
          {onlyEmpty ? "Your bag is empty." : "Checkout isn\u2019t available right now."}
        </h1>
        <ul className="flex flex-col gap-1 text-[15px] leading-[24px] text-vp-ink-2" data-testid="checkout-unavailable-reasons">
          {reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        <div>
          <LocalizedClientLink
            href={bagEmpty ? "/store" : "/cart"}
            className="inline-flex h-12 items-center justify-center rounded-[4px] bg-vp-ink px-6 text-[15px] font-medium text-vp-on-ink transition-opacity hover:opacity-90"
          >
            {bagEmpty ? "Shop all" : "Back to bag"}
          </LocalizedClientLink>
        </div>
      </main>
    );
  }

  const customer = await getUser();

  return (
    <div className="mx-auto grid w-full max-w-[1320px] grid-cols-1 gap-6 px-4 pt-6 pb-16 sm:px-6 sm:pt-10 lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-x-12 lg:gap-y-8 xl:gap-x-16">
      <h1 className="vp-sign text-[40px] text-vp-ink sm:text-[52px] lg:col-span-2">
        Checkout
      </h1>
      <CheckoutSummary cart={cart} />
      <div className="min-w-0 lg:col-start-1 lg:row-start-2">
        <Wrapper cart={cart}>
          <CheckoutForm cart={cart} customer={customer} />
        </Wrapper>
      </div>
    </div>
  );
}

export function CheckoutLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <VapeShell>
      <div className="relative w-full">
        <div className="border-b border-vp-line bg-vp-bg">
          <nav className="mx-auto flex h-16 w-full max-w-[1320px] items-center justify-between px-4 sm:px-6">
            <LocalizedClientLink
              href="/cart"
              aria-label="Back to bag"
              className="flex min-h-11 min-w-11 flex-1 basis-0 items-center gap-x-2 text-[14px] font-medium text-vp-ink-2 hover:text-vp-ink"
              data-testid="back-to-cart-link"
            >
              <ChevronDown className="rotate-90 shrink-0" size={16} />
              <span className="hidden sm:block">Back to bag</span>
            </LocalizedClientLink>
            <div>
              <Logo />
            </div>
            <div className="flex flex-1 basis-0 justify-end">
              <span className="whitespace-nowrap text-[12px] font-semibold text-vp-ink-2"><span className="max-sm:hidden">Adults </span>21+ only</span>
            </div>
          </nav>
        </div>
        <div className="relative" data-testid="checkout-container">{children}</div>
        <div className="flex w-full items-center justify-center py-4">
          <OpenfrontCTA />
        </div>
      </div>
    </VapeShell>
  )
}

export const NotFoundMetadata: Metadata = {
  title: "Page not found",
}

export function CheckoutNotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] max-w-[1320px] flex-col justify-center gap-4 px-4 py-24 sm:px-6">
      <span className="font-vp-mono text-[13px] text-vp-ink-3">404</span>
      <h1 className="vp-sign text-[44px] text-vp-ink sm:text-[56px]">Page not found</h1>
      <div className="mt-4">
        <InteractiveLink href="/cart">Back to bag</InteractiveLink>
      </div>
    </div>
  )
}
