# Hostinger staging deployment

This source package is for a separate Hostinger managed Node.js Web App. It
contains no environment file or credential. Enter environment values in
Hostinger before the build; do not import a production `.env` file.

## Build settings

- Framework: Next.js
- Node.js: 22.x
- Root directory: archive root (`package.json` is at the root)
- Install: Hostinger-managed `npm install`/`npm ci`
- Build command: `npm run build`
- Start command: `npm run start`
- Output directory, if requested: `.next`
- Entry file: leave unset for detected Next.js deployments

The staging package intentionally maps `npm run build` to
`next build --webpack`. Hostinger's current Linux image has glibc older than
the `GLIBC_2.29` required by Next.js 16.4.0's native Linux SWC/Turbopack
binding. Webpack can use Next's matching SWC WebAssembly fallback, which is
pinned in the package and placed in Next's fallback directory by a version-
checking `postinstall` script, so the build does not download it on demand.
The package uses `next.config.mjs` to avoid compiling a TypeScript config before
that fallback is available. Tailwind CSS is compiled through its official
PostCSS plugin for the Webpack build.

The deployment manifest omits repository-only lint, test, and catalogue-import
tooling. Run those checks in the repository before packaging; they are not
needed by Hostinger's install, build, or runtime.

## Required before the disabled staging build

- `NEXT_PUBLIC_SUPABASE_URL`: disposable staging project API URL
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: disposable staging publishable key
- `SITE_URL=https://aliceblue-koala-873696.hostingersite.com`: exact HTTPS
  origin of the separate staging website
- `STAGING_DEPLOYMENT=true`
- `STAGING_BASIC_AUTH_ENABLED=true`
- `STAGING_BASIC_AUTH_USERNAME`: staging-only username without spaces at either
  end, control characters, or a colon
- `STAGING_BASIC_AUTH_PASSWORD`: unique staging-only password of at least 24
  characters
- `ORDER_PLACEMENT_ENABLED=false`

These are the same eight variables used by the existing disabled staging Web
App. They may be preserved unchanged when uploading this package to that same
Hostinger application. They live in Hostinger, not in the ZIP, so replacing
application files does not require copying their values into the archive.
Before starting a build, confirm all eight names are still present and that
`ORDER_PLACEMENT_ENABLED` is exactly `false`; do not reveal their values in
screenshots or logs.

The three Basic Authentication variables are server-only. Never prefix them
with `NEXT_PUBLIC_`, put them in the ZIP, reuse production/admin credentials,
or expose them in logs. Enable Hostinger SSL and Force HTTPS before visiting
the site or entering the credentials.

## Intentionally absent while order placement is disabled

- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY`
- `TURNSTILE_EXPECTED_HOSTNAME`
- `TURNSTILE_EXPECTED_ACTION`
- `ORDER_SESSION_SIGNING_SECRET`
- `ORDER_SESSION_TTL_SECONDS`
- `ORDER_RATE_LIMIT_SECRET`
- `ORDER_GLOBAL_RATE_LIMIT_MAXIMUM`
- `ORDER_GLOBAL_RATE_LIMIT_WINDOW_SECONDS`
- `ORDER_SESSION_RATE_LIMIT_MAXIMUM`
- `ORDER_SESSION_RATE_LIMIT_WINDOW_SECONDS`
- `ORDER_EMAIL_RATE_LIMIT_MAXIMUM`
- `ORDER_EMAIL_RATE_LIMIT_WINDOW_SECONDS`
- `ORDER_IDEMPOTENCY_RATE_LIMIT_MAXIMUM`
- `ORDER_IDEMPOTENCY_RATE_LIMIT_WINDOW_SECONDS`

The order and order-session routes return their disabled responses before
loading the order backend configuration. Omitting these values applies least
privilege and makes an accidental feature-flag change fail closed.

For a later, separately approved staging order test, use the dedicated Managed
Turnstile widget whose exact hostname is
`aliceblue-koala-873696.hostingersite.com`, and keep it separate from the
production widget. Never reuse either widget's secret across environments. The
public site key is the only Turnstile value that may use a `NEXT_PUBLIC_`
prefix. It must be supplied by Hostinger before `npm run build`; never put it
in the ZIP. The server secret must be named `TURNSTILE_SECRET_KEY` without a
`NEXT_PUBLIC_` prefix. Set `TURNSTILE_EXPECTED_ACTION=place_cod_order` in the
widget and application configuration. Cloudflare test keys are rejected by the
application and must not be used. Copy each widget value from its own
Cloudflare dashboard entry; do not guess, derive, or reuse credentials.

The complete additional variable set for that future approved test is:

- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY`
- `TURNSTILE_EXPECTED_HOSTNAME=aliceblue-koala-873696.hostingersite.com`
- `TURNSTILE_EXPECTED_ACTION=place_cod_order`
- `ORDER_SESSION_SIGNING_SECRET`
- `ORDER_SESSION_TTL_SECONDS=3600`
- `ORDER_RATE_LIMIT_SECRET`
- `ORDER_GLOBAL_RATE_LIMIT_MAXIMUM=100`
- `ORDER_GLOBAL_RATE_LIMIT_WINDOW_SECONDS=300`
- `ORDER_SESSION_RATE_LIMIT_MAXIMUM=6`
- `ORDER_SESSION_RATE_LIMIT_WINDOW_SECONDS=900`
- `ORDER_EMAIL_RATE_LIMIT_MAXIMUM=4`
- `ORDER_EMAIL_RATE_LIMIT_WINDOW_SECONDS=3600`
- `ORDER_IDEMPOTENCY_RATE_LIMIT_MAXIMUM=8`
- `ORDER_IDEMPOTENCY_RATE_LIMIT_WINDOW_SECONDS=3600`

Adding those variables does not authorize order placement. Keep
`ORDER_PLACEMENT_ENABLED=false` until a separate, explicit staging-test
approval. Because `NEXT_PUBLIC_TURNSTILE_SITE_KEY` is build-time public
configuration, that approved test will require a new build after the variable
is configured.

Hostinger forwarding headers are not used as client identity. The distributed
limiter instead uses server-keyed hashes for a signed anonymous session,
normalized email, the idempotency key and a global circuit breaker. Keep the
documented default limits unless a reviewed staging exercise justifies a
change. Generate independent random values of at least 32 characters for
`ORDER_SESSION_SIGNING_SECRET` and `ORDER_RATE_LIMIT_SECRET`.

The application does not use a PostgreSQL `DATABASE_URL`. Do not add one.
`NEXT_PUBLIC_*` values are embedded during `next build`, so staging values must
be present before the build begins. Never build this package with production
Supabase values.

`STAGING_DEPLOYMENT=true` makes `/robots.txt` disallow all crawling and adds an
`X-Robots-Tag: noindex, nofollow, noarchive, nosnippet` response header across
the application. It also makes the server-side Next.js Proxy require Basic
Authentication for pages, APIs, and application assets before they reach the
application. Missing, malformed, or disabled staging authentication settings
fail closed. Valid credentials are removed from the request before it is
forwarded to application routes. Noindex is not access control; it remains
defense in depth rather than a replacement for this password gate.

Do not enable order placement until the separate staging Turnstile and abuse-
control verification plan has been approved and completed.
