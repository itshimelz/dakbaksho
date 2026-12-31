export const SOCIAL_HANDLE = 'yourdakbaksho';
export const TWITTER_SITE_HANDLE = `@${SOCIAL_HANDLE}`;

export interface SocialLinkItem {
  id: 'x' | 'facebook';
  label: string;
  handle: string;
  href: string;
  description: string;
}

export const SOCIAL_LINKS: readonly SocialLinkItem[] = [
  {
    id: 'x',
    label: 'X (Twitter)',
    handle: `@${SOCIAL_HANDLE}`,
    href: `https://x.com/${SOCIAL_HANDLE}`,
    description: 'Release notes, quiet product updates, and postal dispatches.',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    handle: `@${SOCIAL_HANDLE}`,
    href: `https://www.facebook.com/${SOCIAL_HANDLE}`,
    description: 'Community notices, new stamp editions, and announcements.',
  },
];
