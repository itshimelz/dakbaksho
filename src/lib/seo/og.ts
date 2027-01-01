export const OG_APP_URL = (process.env.NEXT_PUBLIC_APP_URL || 'https://dakbaksho.org').replace(
  /\/+$/,
  ''
);

export const DEFAULT_OG_IMAGE_URL = `${OG_APP_URL}/og-image.jpg`;
export const DEFAULT_OG_WIDTH = 1200;
export const DEFAULT_OG_HEIGHT = 630;
export const DEFAULT_OG_ALT = 'Dakbaksho — Vintage Letter Post. Sealed slow-mail correspondence.';

export function buildDefaultOgImage(alt: string = DEFAULT_OG_ALT) {
  return {
    url: DEFAULT_OG_IMAGE_URL,
    secureUrl: DEFAULT_OG_IMAGE_URL,
    width: DEFAULT_OG_WIDTH,
    height: DEFAULT_OG_HEIGHT,
    type: 'image/jpeg' as const,
    alt,
  };
}
