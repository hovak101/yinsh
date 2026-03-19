# Fix: next/image unconfigured host error

## Context
The `next/image` `<Image>` component in `auth-button.tsx` loads avatar images from `xbrvpsjdcvjzwfafchnh.supabase.co`. Next.js requires external image hostnames to be explicitly allowlisted in the config.

## Change

**`next.config.ts`** — Add `images.remotePatterns` with the Supabase storage hostname:

```ts
const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "xbrvpsjdcvjzwfafchnh.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
};
```

This is the only file that needs to change. No other components are affected — other avatar usages already use plain `<img>` tags.

## Verification
1. `npm run dev` — navigate to `/home` while signed in with an avatar; no error, avatar renders in nav
2. Users without avatars still see the initial-letter fallback (no `<Image>` rendered)
