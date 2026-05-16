/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Increase body limit for PDF uploads through Next.js to worker
  experimental: {
    serverActions: {
      bodySizeLimit: "30mb",
    },
  },
};

module.exports = nextConfig;
