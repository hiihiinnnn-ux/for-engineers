import type { NextConfig } from 'next';

const config: NextConfig = {
  distDir: process.env.FE_NEXT_DIST ?? '.next',
  devIndicators: false,
  transpilePackages: ['three'],
  poweredByHeader: false,
  logging: { incomingRequests: { ignore: [/exchange_token/, /api\/session\/launch/] } },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Permissions-Policy', value: 'geolocation=(), camera=(), microphone=()' },
      ],
    }];
  },
};
export default config;
