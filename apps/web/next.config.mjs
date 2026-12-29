import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

// next/font reads the typefaces from fonts/google instead of asking Google on every build (see that folder).
process.env.NEXT_FONT_GOOGLE_MOCKED_RESPONSES = fileURLToPath(new URL("./fonts/google/index.cjs", import.meta.url));
// Webpack's cache (Vercel carries it from build to build) does not know about those files: without their fingerprint in
// its version one half of a build kept the old font styles and the pages asked for the new ones — no typeface applied.
const fontsVersion = createHash("sha1").update(readFileSync(new URL("./fonts/google/fonts.json", import.meta.url))).digest("hex").slice(0, 12);

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  webpack(config) {
    if (config.cache && typeof config.cache === "object") config.cache.version = `${config.cache.version ?? ""}|fonts-${fontsVersion}`;
    return config;
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Our pages are never shown inside somebody else's page (a click-through trap on the till or the ERP).
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
