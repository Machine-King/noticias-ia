/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
  },
  experimental: {
    // @xenova/transformers usa onnxruntime-node y sharp; tienen que ser
    // tratados como externos para que el bundling de Next no los rompa.
    serverComponentsExternalPackages: ["@xenova/transformers"],
  },
};

export default nextConfig;
