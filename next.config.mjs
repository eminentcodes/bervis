import { fileURLToPath } from 'node:url';

export default {
  poweredByHeader: false,
  reactStrictMode: true,
  outputFileTracingRoot: fileURLToPath(new URL('.', import.meta.url)),
  async redirects() {
    return [{ source: '/deploy', destination: '/contract', permanent: true }];
  },
};
