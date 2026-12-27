// @ts-check

/** @type {import("next").NextConfig} */
const nextConfig = {
  /* Keep this staging copy in sync with the repository's next.config.ts. */
  cacheComponents: true,
  partialPrefetching: true,
  trailingSlash: true,
  htmlLimitedBots: /.*/,
  experimental: {
    cpus: 1,
  },
  headers() {
    const stagingDeployment =
      process.env.STAGING_DEPLOYMENT?.trim().toLowerCase() === "true";

    if (!stagingDeployment) return [];

    return [
      {
        source: "/:path*",
        headers: [
          {
            key: "X-Robots-Tag",
            value: "noindex, nofollow, noarchive, nosnippet",
          },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
