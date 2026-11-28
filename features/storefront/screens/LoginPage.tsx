import { Metadata } from "next"

import LoginTemplate from "@/features/storefront/modules/account/templates/login-template"
import { getUser } from "@/features/storefront/lib/data/user"
import { getStore } from "@/features/storefront/lib/data/store"
import { livePolicies } from "@/features/platform/store-settings/lib/store-info"

// The sign-in and account slots render on the same route and this slot's title wins,
// so it names the page for whoever is looking at it.
export async function generateMetadata(): Promise<Metadata> {
  const user = await getUser()
  return user?.id
    ? { title: "Account", description: "Overview of your account activity." }
    : { title: "Sign in", description: "Sign in to your account." }
}

export async function LoginPage() {
  const store = await getStore()
  const policies = livePolicies(store?.metadata)
  return (
    <LoginTemplate
      publishedPolicies={{ privacy: Boolean(policies.privacy), terms: Boolean(policies.terms) }}
    />
  )
}
