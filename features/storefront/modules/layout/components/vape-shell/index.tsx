import type { CSSProperties, ReactNode } from "react"
import { cookies } from "next/headers"

import { getStore } from "@/features/storefront/lib/data/store"
import { storeBrand } from "@/features/storefront/lib/vape-brand"
import AgeGate from "../age-gate"
import NicotineWarning from "../nicotine-warning"
import { AGE_COOKIE } from "../age-gate/constants"
import { BodyTheme } from "./body-theme"
import { denebSans } from "@/features/storefront/modules/common/components/deneb/fonts"

export default async function VapeShell({ children }: { children: ReactNode }) {
  const [store, cookieStore] = await Promise.all([getStore(), cookies()])
  const ageConfirmed = cookieStore.get(AGE_COOKIE)?.value === "1"
  const { hue } = storeBrand(store)
  const themeClass = `vape-sf ${denebSans.variable}`

  return (
    <div
      className={`${themeClass} min-h-screen antialiased`}
      style={{ "--vp-h": hue } as CSSProperties}
    >
      <BodyTheme className={themeClass} hue={hue} />
      <NicotineWarning store={store} />
      {children}
      <AgeGate storeName={store?.name || "Store"} confirmed={ageConfirmed} />
    </div>
  )
}
