"use client";
import { isEqual } from "lodash";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import { useIntersection } from "../../../../lib/hooks/use-in-view";
import { addToCart } from "@/features/storefront/lib/data/cart";
// Removed HttpTypes import
import { getProductPrice } from "@/features/storefront/lib/util/get-product-price";
import { productFacts } from "@/features/storefront/lib/util/vape-specs";
import LocalizedClientLink from "../../../common/components/localized-client-link";
import StatusDot from "../../../common/components/vape/status-dot";
import OptionSelect from "./option-select";
import ProductPrice from "../product-price";
import MobileActions from "./mobile-actions";
import { RiLoader2Fill } from "@remixicon/react";

// Define inline types based on GraphQL schema and component usage

// Corresponds to ProductOptionValue in schema
type ProductOptionValueInfo = {
  id: string;
  value: string;
  productOption?: { // Link back to the option - UPDATED
    id: string;
  } | null;
};

// Corresponds to ProductOption in schema
type ProductOptionInfoForActions = {
  id: string;
  title: string;
  name?: string | null;
  metadata?: Record<string, any>;
  productOptionValues?: ProductOptionValueInfo[];
};

// Corresponds to Price in schema
type PriceInfoForActions = {
    amount: number;
    currencyCode: string;
};

// Corresponds to ProductVariant in schema
type ProductVariantInfoForActions = {
  id: string;
  title?: string | null; // Correct field name from schema
  inventoryQuantity?: number | null; // Correct field name from schema
  allowBackorder?: boolean | null; // Correct field name from schema
  productOptionValues?: ProductOptionValueInfo[] | null; // Correct field name from schema - UPDATED
  prices?: PriceInfoForActions[] | null; // Correct field name from schema
};

// Corresponds to Region in schema
import { StoreRegion } from "@/features/storefront/types/storefront";

type RegionInfoForActions = StoreRegion;

// Corresponds to Product in schema
import { StoreProduct } from "@/features/storefront/types/storefront";

type ProductInfoForActions = StoreProduct;

type ProductActionsProps = {
  product: any; // Override strict types to prioritize JS logic
  region: any;
  disabled?: boolean;
  onVariantChange?: (variant: any) => void;
  category?: { title?: string | null; handle?: string | null } | null;
};

export default function ProductActions({ product, region, disabled, onVariantChange, category }: ProductActionsProps) {
  const [options, setOptions] = useState<any>({});
  const [isAdding, setIsAdding] = useState(false);

  const addingRef = useRef(false);
  const [addError, setAddError] = useState<string | null>(null);

  const params = useParams();
  const countryCode = params?.countryCode as string;

  const variants = product.productVariants;

  const hasOnlyOneVariant = useMemo(() => {
    return variants?.length === 1;
  }, [variants]);

  useEffect(() => {
    // An option with no values (left empty in the dashboard) can never be
    // chosen, so it is left out; otherwise no variant would ever match and the
    // product could not be added to the cart.
    const optionObj: any = {};
    for (const option of product.productOptions || []) {
      if (option.productOptionValues && !option.productOptionValues.length) continue;
      Object.assign(optionObj, { [option.id]: undefined });
    }
    setOptions(optionObj);
  }, [product]);

  const variantRecord = useMemo(() => {
    const map: any = {};
    for (const variant of variants || []) {
      if (!variant.productOptionValues?.length || !variant.id) continue;
      const temp: any = {};
      for (const optionValue of variant.productOptionValues) {
        if (optionValue.productOption?.id && optionValue.value) {
          temp[optionValue.productOption.id] = optionValue.value;
        }
      }
      map[variant.id] = temp;
    }
    return map;
  }, [variants]);

  const variant = useMemo(() => {
    if (hasOnlyOneVariant && variants?.[0]?.id) {
      return variants[0];
    }
    let variantId: string | undefined;
    for (const key of Object.keys(variantRecord)) {
      if (isEqual(variantRecord[key], options)) {
        variantId = key;
      }
    }
    return variants?.find((v: any) => v.id === variantId);
  }, [options, variantRecord, variants, hasOnlyOneVariant]);

  useEffect(() => {
    onVariantChange?.(variant);
    // Emit custom event for other components to listen to
    window.dispatchEvent(new CustomEvent('variantChange', { detail: variant }));
  }, [variant, onVariantChange]);

  useEffect(() => {
    if (variants?.length === 1 && variants[0].id) {
      setOptions(variantRecord[variants[0].id] || {});
    }
  }, [variants, variantRecord]);

  const updateOptions = (update: any) => {
    setOptions({ ...options, ...update });
  };

  const inStock = useMemo(() => {
    if (!variant) return false;
    if (variant.inventoryQuantity <= 0) return false;
    if (variant.allowBackorder === false) return true;
    return true;
  }, [variant]);

  const actionsRef = useRef<HTMLDivElement>(null);
  const inView = useIntersection(actionsRef, "0px");

  const isValidVariant = useMemo(() => {
    if (hasOnlyOneVariant) return true;
    return variants?.some((v: any) => {
      if (!v.productOptionValues?.length) return false;
      const temp: any = {};
      for (const optionValue of v.productOptionValues) {
        if (optionValue.productOption?.id && optionValue.value) {
          temp[optionValue.productOption.id] = optionValue.value;
        }
      }
      return isEqual(temp, options);
    });
  }, [variants, options, hasOnlyOneVariant]);

  const handleAddToCart = async () => {
    if (addingRef.current || !variant?.id) return false;
    addingRef.current = true;
    setIsAdding(true);
    setAddError(null);
    try {
      const failure = await addToCart({ variantId: variant.id, quantity: 1, countryCode });
      if (typeof failure === "string") {
        setAddError("Couldn’t confirm this option was added. Check your bag and availability before retrying.");
        return false;
      }
      return true;
    } catch {
      setAddError("Couldn’t confirm the update. Check your bag before retrying.");
      return false;
    } finally {
      addingRef.current = false;
      setIsAdding(false);
    }
  };

  const facts = useMemo(() => productFacts(product, 3), [product]);
  const chosen = !!variant || hasOnlyOneVariant;
  const firstMissing = (product.productOptions || []).find((o: any) => o.productOptionValues?.length && !options[o.id]);
  const quantity = typeof variant?.inventoryQuantity === "number" ? variant.inventoryQuantity : null;
  const stock = !chosen
    ? { tone: "muted" as const, label: "Choose options" }
    : !isValidVariant && !hasOnlyOneVariant
    ? { tone: "muted" as const, label: "Unavailable" }
    : !inStock
    ? { tone: "danger" as const, label: "Out of stock" }
    : quantity !== null && quantity <= 5
    ? { tone: "warn" as const, label: `${quantity} left` }
    : { tone: "ok" as const, label: "In stock" };

  const buttonLabel = isAdding
    ? "Adding"
    : !variant && !hasOnlyOneVariant
    ? `Choose ${(firstMissing?.title || "an option").toLowerCase()}`
    : !inStock
    ? "Out of stock"
    : "Add to bag";

  return (
    <>
      <div className="deneb-pdp-actions flex flex-col" ref={actionsRef}>
        <div className="flex flex-col">
          <nav aria-label="Breadcrumb" className="deneb-pdp-crumbs flex flex-wrap items-center gap-x-2 text-[13px] text-[#3a3d42]">
            <LocalizedClientLink href="/store" className="inline-flex min-h-11 items-center hover:text-vp-ink hover:underline underline-offset-4">
              Shop all
            </LocalizedClientLink>
            {category?.title && (
              <>
                <span aria-hidden="true" className="text-vp-ink-3">/</span>
                <LocalizedClientLink
                  href={category.handle ? `/categories/${category.handle}` : "/store"}
                  className="inline-flex min-h-11 items-center hover:text-vp-ink hover:underline underline-offset-4"
                >
                  {category.title}
                </LocalizedClientLink>
              </>
            )}
          </nav>
          <h1
            className="deneb-pdp-title"
            data-testid="product-title"
          >
            {product.title}
          </h1>
          {facts.length > 0 && (
            <dl className="sr-only">
              {facts.map((f) => (
                <div key={f.label} className="grid grid-cols-[8rem_minmax(0,1fr)] items-baseline gap-3 border-b border-vp-line py-2">
                  <dt className="text-vp-ink-2">{f.label}</dt>
                  <dd className="font-vp-mono text-vp-ink">{f.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="deneb-pdp-price flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
            <ProductPrice product={product} variant={variant} region={region} />
            <span className="inline-flex items-baseline gap-1.5 text-[13px] text-[#3a3d42]" data-testid="product-stock">
              <StatusDot tone={stock.tone} />
              {stock.label}
            </span>
          </div>
        </div>

        {variants?.length > 1 && (
          <div className="deneb-pdp-options flex flex-col">
            {(product.productOptions || []).map((option: any) => (
              <OptionSelect
                key={option.id}
                option={option}
                current={options[option.id]}
                updateOption={updateOptions}
                title={option.title}
                disabled={!!disabled || isAdding}
              />
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={handleAddToCart}
          disabled={disabled || isAdding || ((!inStock || !variant || !isValidVariant) && !hasOnlyOneVariant)}
          className="deneb-pdp-add inline-flex h-[46px] w-full items-center justify-center gap-2 rounded-[4px] bg-[#0b0c0e] text-[18px] font-semibold text-white transition-opacity hover:opacity-90 disabled:bg-[#e6e8eb] disabled:text-[#5b6066]"
          data-testid="add-product-button"
        >
          {isAdding && <RiLoader2Fill className="size-4 animate-spin" />}
          {buttonLabel}
        </button>
        {addError && <p role="alert" className="text-sm text-[#b3261e]">{addError}</p>}
        <MobileActions
          addError={addError}
          product={product}
          variant={variant}
          region={region}
          options={options}
          updateOptions={updateOptions}
          inStock={inStock && isValidVariant}
          handleAddToCart={handleAddToCart}
          isAdding={isAdding}
          show={!inView}
          optionsDisabled={!!disabled || isAdding}
        />
      </div>
    </>
  );
}
