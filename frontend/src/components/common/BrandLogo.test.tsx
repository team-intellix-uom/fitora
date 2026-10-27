import { render, screen } from '@testing-library/react';

import { BrandLogo, type BrandLogoTone, type BrandLogoVariant } from './BrandLogo';

const variants: BrandLogoVariant[] = ['icon', 'wordmark', 'full'];
const tones: BrandLogoTone[] = ['dark', 'light'];

describe('BrandLogo', () => {
  it.each(variants.flatMap((variant) => tones.map((tone) => [variant, tone] as const)))(
    '%s (%s) names the brand exactly once',
    (variant, tone) => {
      render(<BrandLogo variant={variant} tone={tone} />);
      expect(screen.getAllByRole('img', { name: 'fitora' })).toHaveLength(1);
    },
  );

  it('full shows the icon as a decorative image beside the wordmark', () => {
    const { container } = render(<BrandLogo variant="full" />);
    const images = container.querySelectorAll('img');
    expect(images).toHaveLength(2);
    expect(images[0]).toHaveAttribute('alt', '');
    expect(images[0]?.getAttribute('src')).toContain('fitora-icon');
    expect(images[1]).toHaveAttribute('alt', 'fitora');
  });

  it.each(tones)('uses the %s wordmark for tone %s', (tone) => {
    render(<BrandLogo variant="wordmark" tone={tone} />);
    expect(screen.getByRole('img', { name: 'fitora' }).getAttribute('src')).toContain(
      `fitora-wordmark-${tone}`,
    );
  });

  it('offers a WebP source with a PNG fallback', () => {
    const { container } = render(<BrandLogo variant="icon" />);
    const source = container.querySelector('source');
    expect(source).toHaveAttribute('type', 'image/webp');
    expect(source?.getAttribute('srcset')).toMatch(/\.webp/);
    expect(screen.getByRole('img', { name: 'fitora' }).getAttribute('src')).toMatch(/\.png/);
  });

  it('applies size and className', () => {
    render(<BrandLogo variant="icon" size="lg" className="lg:hidden" />);
    const img = screen.getByRole('img', { name: 'fitora' });
    expect(img).toHaveClass('h-10', 'w-10', 'lg:hidden');
  });
});
