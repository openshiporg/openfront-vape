import { cn } from '@/lib/utils';
import LocalizedClientLink from '@/features/storefront/modules/common/components/localized-client-link';
import { getStore } from '@/features/storefront/lib/data/store';
import { storeBrand } from '@/features/storefront/lib/vape-brand';

export function LogoMark({ svg, color, className }: { svg: string; color: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: svg }}
      style={{ filter: `hue-rotate(${color}deg)` }}
      className={cn('block shrink-0 [&>svg]:block [&>svg]:h-full [&>svg]:w-full', className)}
    />
  );
}

export default async function Logo({ size = 'md', tone = 'ink' }: { size?: 'md' | 'lg'; tone?: 'ink' | 'glass' }) {
  const store = await getStore();
  const storeName = store?.name || 'Store';
  const { logoSvg, logoColor } = storeBrand(store);

  return (
    <LocalizedClientLink
      href="/"
      className={cn('group inline-flex min-h-11 items-center gap-2', tone === 'glass' ? 'text-vp-gold' : 'text-[#16181b]')}
      data-testid="nav-store-link"
    >
      {logoSvg ? <LogoMark svg={logoSvg} color={logoColor} className={size === 'lg' ? 'size-6' : 'size-[19px]'} /> : null}
      <span
        className={cn(
          'font-semibold leading-none tracking-[-0.035em]',
          size === 'lg' ? 'text-[26px]' : 'text-[21px]'
        )}
      >
        {storeName}
      </span>
    </LocalizedClientLink>
  );
}
