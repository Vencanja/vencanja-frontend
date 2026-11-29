import type { NextConfig } from 'next';

import { STATIC_SECURITY_HEADERS } from './src/lib/security/headers';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Workspace packages ship TypeScript sources that Next.js must compile.
  transpilePackages: ['@uspomena/api', '@uspomena/shared'],
  // The repository keeps a single authoritative AGENTS.md at the root.
  agentRules: false,
  poweredByHeader: false,
  // SPEC §8.1: on every response, API included; the nonce CSP comes from proxy.ts.
  headers: async () => [{ source: '/:path*', headers: [...STATIC_SECURITY_HEADERS] }],
};

export default nextConfig;
