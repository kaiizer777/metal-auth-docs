import Link from "next/link";
import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const LINK_CLASS =
  "text-orange-300 underline underline-offset-2 hover:text-orange-200 light:text-orange-700 light:hover:text-orange-800";

const ARGON2_RUST = `use metal_auth::config::AppConfig;
use metal_auth::crypto::argon2::hash_password;

fn hash_example(password: &str, config: &AppConfig) -> Result<String, metal_auth::AppError> {
    hash_password(password, config)
}`;

const COOKIE_SOURCE_RUST = `use metal_auth::session::cookie::SessionCookieSource;

fn inspect_cookie_source(src: &impl SessionCookieSource) {
    let _ = (
        src.cookie_name(),
        src.idle_timeout_secs(),
        src.absolute_lifetime_secs(),
        src.cookie_path(),
        src.cookie_same_site(),
        src.cookie_secure(),
        src.cookie_domain(),
    );
}`;

const HARDENED_CONFIG_RUST = `use metal_auth::{Auth, Config};

async fn secure_auth() -> Result<Auth, Box<dyn std::error::Error>> {
    let mut cfg = Config::from_env()?;

    cfg.session.cookie_secure = true;
    cfg.session.cookie_same_site = "Lax".into();
    cfg.session.cookie_path = "/".into();
    cfg.session.idle_timeout_secs = 1800;
    cfg.session.absolute_lifetime_secs = 86_400;

    cfg.trust_proxy_hops = 1; // exactly one proxy you control
    cfg.allowed_origins = vec!["https://app.example.com".into()];

    // Router construction also requires a 64-hex TOTP_ENCRYPTION_KEY.
    cfg.validate()?;
    let auth = Auth::new(cfg).await?;
    Ok(auth)
}`;

export default function SecurityBaselinePage() {
  return (
    <div>
      <PageHeader
        kicker="2FA & Security"
        title="Security baseline"
        lede="Password hashing, cookie and CSRF hardening, proxy trust, CORS, and HTTP security headers."
      />

      <Section title="Password hashing (Argon2id)">
        <p>
          Passwords are hashed using Argon2id (<code>Version::V0x13</code>) via{" "}
          <code>hash_password</code>, producing a standard PHC string with a
          16-byte <code>OsRng</code> salt and 32-byte tag. The costs come from{" "}
          <code>AppConfig</code>; see{" "}
          <Link href="/docs/api-core-config" className={LINK_CLASS}>
            API: Core &amp; Config
          </Link>
          .
        </p>
        <Code code={ARGON2_RUST} lang="rust" />
        <p>
          On successful login, stored password hashes created with older Argon2
          parameters are rehashed to the configured cost. If a concurrent
          password change wins the race, the login fails instead of issuing a
          session for a superseded password.
        </p>
        <KeyTable
          rows={[
            ["m (memory cost)", "65536 KiB (64 MiB)"],
            ["t (iterations)", "3"],
            ["p (parallelism)", "4"],
            ["Salt / tag", "16-byte OsRng salt, 32-byte output tag"],
          ]}
        />
      </Section>

      <Section title="Session cookies">
        <p>
          <code>SessionCookieSource</code> controls cookie attributes and
          session lifetimes for browser transports. It is implemented for both{" "}
          <code>Config</code> and <code>SessionConfig</code>.
        </p>
        <Code code={COOKIE_SOURCE_RUST} lang="rust" />
        <KeyTable
          rows={[
            [
              "Name / path / domain",
              "SESSION_COOKIE_NAME (sid), SESSION_COOKIE_PATH (/), SESSION_COOKIE_DOMAIN (unset = host-only).",
            ],
            [
              "Idle / absolute",
              "SESSION_IDLE_TIMEOUT_SECS (1800) and SESSION_ABSOLUTE_LIFETIME_SECS (86400). Max-Age is the absolute lifetime.",
            ],
            [
              "SameSite / Secure",
              "Default Lax and true. SameSite=None requires Secure.",
            ],
            [
              "Cookie prefix validation",
              "Startup rejects __Host- unless cookie_secure is true, cookie_path is /, and no cookie_domain is set, and rejects __Secure- unless cookie_secure is true (case-insensitive per RFC 6265bis).",
            ],
            [
              "Multi-header resolution",
              "Session cookies are resolved across all Cookie header fields and fail closed on conflicting duplicates, stopping at the second distinct value.",
            ],
            [
              "Session HttpOnly",
              "Always set, not configurable. JavaScript cannot read the session token.",
            ],
            [
              "CSRF cookie",
              "Deliberately NOT HttpOnly and SameSite=Strict with no Max-Age: client JS must read it for double-submit.",
            ],
          ]}
        />
        <p>
          Rotation and revocation are covered in{" "}
          <Link href="/docs/sessions" className={LINK_CLASS}>
            Sessions
          </Link>
          .
        </p>
      </Section>

      <Section title="CSRF protection">
        <p>
          Mutating requests use the double-submit cookie pattern: the{" "}
          <code>csrf_token</code> cookie and the <code>X-CSRF-Token</code>{" "}
          header must both equal the authenticated session&apos;s stored token.
          Failures are 403 with <code>CSRF_TOKEN_MISSING</code> or{" "}
          <code>CSRF_TOKEN_INVALID</code>.
        </p>
        <KeyTable
          rows={[
            [
              "Bearer without session cookie",
              "CSRF is skipped: a bearer token is not ambient authority.",
            ],
            [
              "No cookie and no CSRF header",
              "Passes through: the request carries no ambient authority.",
            ],
            [
              "Safe methods",
              "GET, HEAD, OPTIONS, and TRACE bypass verification; the cookie is repaired when a session resolves.",
            ],
            [
              "Apple form_post callback",
              "Exempt because it authenticates with a signed OAuth state.",
            ],
          ]}
        />
        <p>
          Middleware details are on{" "}
          <Link href="/docs/middleware-csrf" className={LINK_CLASS}>
            Middleware: CSRF
          </Link>
          .
        </p>
      </Section>

      <Section title="Client IP and proxy hops">
        <p>
          <code>TRUST_PROXY_HOPS</code> is a u8, default 0. At 0, forwarded
          headers are ignored and the socket peer is the client address. At N,
          the Nth <code>X-Forwarded-For</code> entry from the right is used,
          across all header fields. <code>X-Real-IP</code> is never read. A
          short or unparsable list falls back to the peer; when neither
          exists, the key collapses to <code>127.0.0.1</code>.
        </p>
        <Callout variant="warning" title="Only count proxies you control">
          Each trusted hop is one proxy that appends to{" "}
          <code>X-Forwarded-For</code>. Setting a larger value than the real
          chain lets a client-supplied entry become the rate-limit key.
        </Callout>
      </Section>

      <Section title="TOTP encryption key">
        <p>
          <code>TOTP_ENCRYPTION_KEY</code> is exactly 64 hex characters (32
          bytes) and encrypts TOTP secrets at rest with AES-256-GCM. It is
          optional at parse time so non-router consumers can load a config, but
          building a router requires it. Treat it as a secret and never commit
          a real value.
        </p>
        <p>
          Enrollment and verification live on{" "}
          <Link href="/docs/totp-2fa" className={LINK_CLASS}>
            TOTP 2FA
          </Link>
          .
        </p>
      </Section>

      <Section title="CORS allowlist">
        <p>
          CORS uses exact origins with <code>allow_credentials(true)</code>. An
          empty <code>ALLOWED_ORIGINS</code> denies all cross-origin requests.
          Entries equal to <code>*</code> are filtered out, and a wildcard
          cannot be combined with credentials. <code>X-CSRF-Token</code> is
          always present in the allowed headers, so preflight succeeds for the
          double-submit header.
        </p>
      </Section>

      <Section title="Security headers">
        <p>
          <code>security_headers_middleware</code> attaches baseline defensive
          headers to every response, plus cache-prevention headers on auth and
          session routes.
        </p>
        <KeyTable
          rows={[
            [
              "Strict-Transport-Security",
              "max-age=63072000; includeSubDomains; preload (always set).",
            ],
            ["X-Content-Type-Options", "nosniff"],
            ["X-Frame-Options", "DENY"],
            [
              "Content-Security-Policy",
              "default-src 'self' (only when upstream did not set one).",
            ],
            ["Referrer-Policy", "strict-origin-when-cross-origin"],
            [
              "Cache-Control / Pragma",
              "no-store / no-cache on non-OPTIONS auth and session routes.",
            ],
          ]}
        />
        <Callout variant="info" title="Customizing CSP">
          <code>security_headers_middleware</code> only sets{" "}
          <code>Content-Security-Policy: default-src &apos;self&apos;</code>{" "}
          when no CSP header is already present, so downstream layers can
          override it. HSTS is unconditional.
        </Callout>
      </Section>

      <Section title="Hardened Config">
        <p>
          Load, tighten the public fields, validate, then build{" "}
          <code>Auth</code>. No field below is invented; all are on{" "}
          <code>Config</code> or its sub-configs. <code>Auth</code> requires at
          least one database feature.
        </p>
        <Code code={HARDENED_CONFIG_RUST} lang="rust" />
      </Section>

      <Section title="Route auth summary">
        <p>
          A short map of the route table; the full list is on{" "}
          <Link href="/docs/endpoints-core" className={LINK_CLASS}>
            Endpoints: Core
          </Link>
          .
        </p>
        <KeyTable
          rows={[
            [
              "Public, no CSRF",
              "signup, login, verify, password reset-request/reset, TOTP challenge verify/backup, OAuth callback (GET + POST).",
            ],
            [
              "Public + CSRF middleware only",
              "POST /auth/oauth/{provider} (OAuth begin; a request carrying a session cookie must present the CSRF pair).",
            ],
            [
              "Session required, no CSRF",
              "GET OAuth accounts.",
            ],
            [
              "Session required, CSRF required",
              "logout (optional session), /session*, /sessions, TOTP enroll/confirm/delete, OAuth POST /auth/oauth/{provider}/link/initiate, OAuth link POST/unlink.",
            ],
          ]}
        />
        <p>
          Flow pages:{" "}
          <Link href="/docs/sessions" className={LINK_CLASS}>
            Sessions
          </Link>
          ,{" "}
          <Link href="/docs/totp-2fa" className={LINK_CLASS}>
            TOTP 2FA
          </Link>
          ,{" "}
          <Link href="/docs/oauth-overview" className={LINK_CLASS}>
            OAuth overview
          </Link>
          . Backend and store details are on{" "}
          <Link href="/docs/storage-overview" className={LINK_CLASS}>
            Storage overview
          </Link>
          .
        </p>
        <Callout variant="security" title="Facebook OAuth trust boundary">
          Facebook logins trust the Facebook identity, never its email: a first
          login creates an unverified local account, email collisions never
          auto-link, and concurrent first logins for the same identity converge
          on one linked account. Proving the mailbox via email verification or
          password reset on a previously unverified account unlinks Facebook
          identities linked while it was unverified and revokes the
          account&apos;s sessions; Facebook identities linked after verification
          are kept.
        </Callout>
      </Section>
    </div>
  );
}
