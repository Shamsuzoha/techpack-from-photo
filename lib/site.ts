// Names, addresses and links used across the pages.

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000')
).replace(/\/$/, '');

export const SITE_NAME = 'Tech pack from a photo';
export const REPO_URL = 'https://github.com/Shamsuzoha/techpack-from-photo';

/**
 * Whether the pages invite people to ask Clothing Bangladesh for a quote.
 * Off by default: some free hosting plans do not allow a page that advertises
 * a service. Set NEXT_PUBLIC_QUOTE_LINKS=1 where the plan allows it.
 */
export const QUOTE_LINKS = process.env.NEXT_PUBLIC_QUOTE_LINKS === '1';

// The business behind the duty rates and the tech pack template. These are its published details.
export const CB = {
  name: 'Clothing Bangladesh',
  url: 'https://clothingbangladesh.com',
  email: 'hello@clothingbangladesh.com',
  whatsapp: 'https://wa.me/8801340004420',
  minimum: 50, // pieces per design
};

export const cb = (path: string) => `${CB.url}${path}`;

/** True when this deployment has a way to reach the photo reader. */
export function aiEnabled(env: Record<string, string | undefined> = process.env): boolean {
  if (env.TECHPACK_AI === 'off') return false;
  if (env.TECHPACK_AI === 'anthropic') return true;
  return Boolean(env.ANTHROPIC_API_KEY || env.ANTHROPIC_AUTH_TOKEN || env.ANTHROPIC_PROFILE || env.AI_GATEWAY_API_KEY || env.VERCEL || env.VERCEL_OIDC_TOKEN || env.TECHPACK_MOCK === '1');
}
