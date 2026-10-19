import type { ClassValue } from 'clsx';

import { cn } from '@/lib/utils/cn';

/**
 * Tiny cva-style helper.
 *
 *   const button = variants({
 *     base: 'inline-flex',
 *     variants: { size: { sm: 'h-8', md: 'h-10' } },
 *     defaultVariants: { size: 'md' },
 *   });
 *   button({ size: 'sm', className: 'w-full' });
 */
type VariantDefinitions = Record<string, Record<string, ClassValue>>;

type VariantSelection<V extends VariantDefinitions> = {
  [K in keyof V]?: keyof V[K] | null;
};

interface VariantsConfig<V extends VariantDefinitions> {
  base?: ClassValue;
  variants: V;
  defaultVariants?: VariantSelection<V>;
}

export function variants<V extends VariantDefinitions>(config: VariantsConfig<V>) {
  return (props: VariantSelection<V> & { className?: ClassValue } = {}): string => {
    const variantClasses = (Object.keys(config.variants) as (keyof V)[]).map((key) => {
      const selected = props[key] ?? config.defaultVariants?.[key];
      return selected == null ? undefined : config.variants[key]?.[selected as string];
    });
    return cn(config.base, variantClasses, props.className);
  };
}

/** Extract the variant props of a `variants()` result, e.g. VariantProps<typeof button>. */
export type VariantProps<T> = T extends (props?: infer P) => string
  ? Omit<NonNullable<P>, 'className'>
  : never;
