export const STOREFRONT_DAYS = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"] as const;
export type StorefrontDay = (typeof STOREFRONT_DAYS)[number];
export type StorefrontHours = Record<StorefrontDay, string>;
