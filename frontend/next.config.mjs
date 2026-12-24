/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [{ protocol: "https", hostname: "**" }],
    // Vercel reduce gratis 5.000 fotos al mes y cuenta cada ancho como otra: solo
    // se admiten los dos que pide CoverImage.
    deviceSizes: [640],
    imageSizes: [256],
    // Al caducar, la misma foto vuelve a contar. Sin este mínimo de 31 días, las
    // de YouTube lo hacían cada dos horas.
    minimumCacheTTL: 31 * 24 * 3600,
  },
  experimental: {
    // @xenova/transformers usa onnxruntime-node y sharp; tienen que ser
    // tratados como externos para que el bundling de Next no los rompa.
    serverComponentsExternalPackages: ["@xenova/transformers"],
  },
};

export default nextConfig;
