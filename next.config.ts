import type { NextConfig } from "next";

const stagingDeployment =
  process.env.STAGING_DEPLOYMENT?.trim().toLowerCase() === "true";

function resolveSupabaseCspOrigins(): { https: string[]; wss: string[] } {
  const https = ["https://*.supabase.co"];
  const wss = ["wss://*.supabase.co"];
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!rawUrl) return { https, wss };

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      if (!https.includes(parsed.origin)) {
        https.push(parsed.origin);
      }
      const wsProtocol = parsed.protocol === "https:" ? "wss:" : "ws:";
      const wsOrigin = `${wsProtocol}//${parsed.host}`;
      if (!wss.includes(wsOrigin)) {
        wss.push(wsOrigin);
      }
    }
  } catch {
    // Ignore malformed NEXT_PUBLIC_SUPABASE_URL at build config time
  }

  return { https, wss };
}

function buildContentSecurityPolicy(): string {
  const { https: supabaseHttps, wss: supabaseWss } =
    resolveSupabaseCspOrigins();
  const scriptEval =
    process.env.NODE_ENV !== "production" ? " 'unsafe-eval'" : "";

  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    `script-src 'self' 'unsafe-inline'${scriptEval} https://js.stripe.com https://challenges.cloudflare.com`,
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: https://*.stripe.com https://m.stripe.network https://r.stripe.com ${supabaseHttps.join(" ")}`,
    "font-src 'self' data:",
    `connect-src 'self' https://api.stripe.com https://hooks.stripe.com https://js.stripe.com https://m.stripe.network https://r.stripe.com https://challenges.cloudflare.com ${supabaseHttps.join(" ")} ${supabaseWss.join(" ")}`,
    "frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://m.stripe.network https://r.stripe.com https://challenges.cloudflare.com",
    "worker-src 'self' blob:",
  ];

  return directives.join("; ");
}

const productionSecurityHeaders = [
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
  {
    key: "Content-Security-Policy",
    value: buildContentSecurityPolicy(),
  },
];

function getStagingHeaders(): Array<{ key: string; value: string }> {
  if (!stagingDeployment) return [];

  return [
    {
      key: "X-Robots-Tag",
      value: "noindex, nofollow, noarchive, nosnippet",
    },
  ];
}

function resolveImageRemotePatterns(): NonNullable<
  NextConfig["images"]
>["remotePatterns"] {
  const patterns: NonNullable<NextConfig["images"]>["remotePatterns"] = [
    {
      protocol: "https",
      hostname: "*.supabase.co",
      pathname: "/storage/v1/object/public/**",
    },
  ];

  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!rawUrl) return patterns;

  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      const protocol = parsed.protocol === "http:" ? "http" : "https";
      const isCoveredByWildcard =
        protocol === "https" && parsed.hostname.endsWith(".supabase.co");

      if (!isCoveredByWildcard) {
        patterns.push({
          protocol,
          hostname: parsed.hostname,
          ...(parsed.port ? { port: parsed.port } : {}),
          pathname: "/storage/v1/object/public/**",
        });
      }
    }
  } catch {
    // Ignore malformed NEXT_PUBLIC_SUPABASE_URL at build config time
  }

  return patterns;
}

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  trailingSlash: true,
  htmlLimitedBots: /.*/,
  images: {
    remotePatterns: resolveImageRemotePatterns(),
  },
  experimental: {
    cpus: 1,
  },
  headers() {
    return [
      {
        source: "/:path*",
        headers: [...productionSecurityHeaders, ...getStagingHeaders()],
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
