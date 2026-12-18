import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  webpack: (config) => {
    // pdfjs-dist optionally references 'canvas' in Node environments; stub it for browser bundles.
    config.resolve.alias.canvas = false;
    return config;
  },
};

export default nextConfig;
