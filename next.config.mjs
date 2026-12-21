/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
  experimental: { serverComponentsExternalPackages: ['ws', 'bcryptjs'] },
};
export default nextConfig;
