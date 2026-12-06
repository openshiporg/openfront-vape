"use client"

import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import React, { useCallback, useRef } from "react"

/**
 * A Next.js `<Link />` that keeps the current country code in the url.
 *
 * A page holds dozens of links, and loading every linked page as soon as it scrolls into view
 * costs a phone several megabytes and queues renders on the server. A link here loads its page
 * when the shopper shows intent (pointer over it, finger down on it, keyboard focus), which is
 * early enough for the page to be ready by the time the click lands.
 */
const LocalizedClientLink = ({
  children,
  href,
  onMouseEnter,
  onTouchStart,
  onFocus,
  ...props
}: {
  children?: React.ReactNode
  href: string
  className?: string
  onClick?: () => void
  passHref?: true
  [x: string]: any
}) => {
  const params = useParams()
  const router = useRouter()
  const countryCode = typeof params?.countryCode === 'string' ? params.countryCode : ''
  const target = countryCode ? `/${countryCode}${href}` : href
  const loaded = useRef(false)

  const load = useCallback(() => {
    if (loaded.current || !target.startsWith("/")) return
    loaded.current = true
    router.prefetch(target)
  }, [router, target])

  return (
    <Link
      href={target}
      prefetch={false}
      onMouseEnter={(e) => { load(); onMouseEnter?.(e) }}
      onTouchStart={(e) => { load(); onTouchStart?.(e) }}
      onFocus={(e) => { load(); onFocus?.(e) }}
      {...props}
    >
      {children}
    </Link>
  )
}

export default LocalizedClientLink
