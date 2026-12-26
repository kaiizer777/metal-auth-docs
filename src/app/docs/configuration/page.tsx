import Link from "next/link";
import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const CONFIG_FROM_ENV = `use metal_auth::Config;

fn load() -> Result<Config, metal_auth::ConfigError> {
    let cfg = Config::from_env()?;
    cfg.validate()?;
    Ok(cfg)
}`;

const CONFIG_FROM_LOOKUP = `use std::{collections::HashMap, env::VarError};
use metal_auth::Config;

fn load_from_map(
    values: &HashMap<String, String>,
) -> Result<Config, metal_auth::ConfigError> {
    Config::from_lookup(|key| {
        values
            .get(key)
            .cloned()
            .ok_or(VarError::NotPresent)
    })
}`;

const APP_CONFIG_RUST = `use metal_auth::{AppConfig, Config};

fn inspect_auth(cfg: &Config) -> Result<(), metal_auth::ConfigError> {
    let auth: &AppConfig = &cfg.auth;
    auth.validate()?;
    println!(
        "argon2 m={} t={} p={}",
        auth.argon2_m_cost, auth.argon2_t_cost, auth.argon2_p_cost,
    );
    Ok(())
}`;

const CLIENT_CONFIG_TSX = `// NEXT_PUBLIC_AUTH_URL is this app's own base URL, not a metal-auth
// setting. Inline NEXT_PUBLIC_* variables at build time.
const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3000";

export async function fetchCurrentSession(): Promise<Response> {
  const res = await fetch(AUTH_URL + "/auth/session/me", {
    credentials: "include", // send the session cookie cross-origin
  });
  if (!res.ok) {
    throw new Error("session request failed: " + res.status);
  }
  return res;
}`;

export default function Configuration() {
  return (
    <div>
      <PageHeader
        kicker="Getting Started"
        title="Configuration"
        lede="How Config, AppConfig, and environment variables control metal-auth."
      />

      <Section title="Loading configuration">
        <p>
          <code>Config::from_env()</code> reads the process environment and
          nothing else: it does not load a <code>.env</code> file and does not
          mutate process state. <code>Config::from_lookup(lookup)</code> builds
          the same shape from any source that implements{" "}
          <code>Fn(&amp;str) -&gt; Result&lt;String, std::env::VarError&gt;</code>.
          Call <code>Config::validate()</code> before serving traffic;{" "}
          <code>Auth::from_state</code> and <code>create_router</code> validate
          again.
        </p>
        <Code
          tabs={[
            { label: "From env", lang: "rust", code: CONFIG_FROM_ENV },
            { label: "From lookup", lang: "rust", code: CONFIG_FROM_LOOKUP },
          ]}
        />
        <Callout variant="note" title="Process environment only">
          <code>Auth::from_env()</code> is the only <code>Auth</code>{" "}
          constructor that reads the environment. If you use a local{" "}
          <code>.env</code> file, call <code>dotenvy::dotenv().ok()</code>{" "}
          before booting. See{" "}
          <Link
            href="/docs/api-core-config"
            className="text-orange-300 underline underline-offset-2 hover:text-orange-200 light:text-orange-700 light:hover:text-orange-800"
          >
            API: Core &amp; Config
          </Link>{" "}
          for the full <code>Config</code> surface.
        </Callout>
      </Section>

      <Section title="Config structure">
        <p>
          The top-level struct is <code>Config</code>. It holds the scalar
          server and database fields directly, plus five nested sub-configs and
          an optional Mongo section:
        </p>
        <KeyTable
          rows={[
            [
              "session (SessionConfig)",
              "Cookie name, domain, path, SameSite, Secure, idle/absolute lifetimes, and max active sessions.",
            ],
            [
              "rate_limit (RateLimitConfig)",
              "Sliding-window attempts, window length, login cooldown, and the enabled switch.",
            ],
            [
              "oauth (OAuthConfig)",
              "Global OAuth state settings and per-provider credentials.",
            ],
            [
              "totp (TotpConfig)",
              "Encryption key, issuer, TOTP rate limits, challenge TTL, and replay-log prune age.",
            ],
            [
              "auth (AppConfig)",
              "Argon2id costs, password length bounds, verification/reset token TTLs, and require_email_verification.",
            ],
            [
              "mongo (Option<MongoConfig>)",
              "MongoDB database name and the standalone/no-transaction switch; present only when configured.",
            ],
            [
              "Top-level fields",
              "database_url, backend, port, allowed_origins, allowed_methods, allowed_headers, max_connections, min_connections, base_url, email/outbox settings, and trust_proxy_hops.",
            ],
          ]}
        />
        <p>
          <code>AppConfig</code> is the auth-runtime subset at{" "}
          <code>cfg.auth</code>. It does not hold the database URL, base URL,
          port, pool sizing, or proxy hops; those live on <code>Config</code>.
          <code>AppConfig::from_lookup</code> reads its own keys with the same
          closure signature, and <code>AppConfig::validate()</code> enforces the
          OWASP ASVS minimums.
        </p>
        <Code code={APP_CONFIG_RUST} lang="rust" />
      </Section>

      <Section title="Environment variables">
        <p>
          All of these are read by <code>Config::from_env()</code> or{" "}
          <code>Config::from_lookup</code>, grouped by the sub-config or subsystem
          that consumes them.
        </p>

        <h3 className="pt-2 text-[15px] font-semibold text-zinc-200 light:text-zinc-900">
          Database
        </h3>
        <KeyTable
          rows={[
            [
              "DATABASE_URL",
              "Required. Scheme must match the backend; empty strings and unsupported schemes are rejected.",
            ],
            [
              "DATABASE_BACKEND",
              "Optional: postgres/postgresql, mysql, or mongodb. Inferred from the URL scheme, else Postgres. The matching Cargo feature must be enabled.",
            ],
            [
              "MONGO_DATABASE_NAME (fallback MONGO_DATABASE)",
              "Mongo database name. Defaults to metal_auth when the backend is mongodb. The primary name wins when both are set.",
            ],
            [
              "MONGO_ALLOW_NON_TRANSACTIONAL_STANDALONE",
              "false. Boolean. Only for a standalone MongoDB that cannot run transactions.",
            ],
            ["MAX_CONNECTIONS", "25. Must be greater than 0."],
          ]}
        />
        <p>
          Pool sizing and backend selection are covered in{" "}
          <Link
            href="/docs/storage-overview"
            className="text-orange-300 underline underline-offset-2 hover:text-orange-200 light:text-orange-700 light:hover:text-orange-800"
          >
            Storage overview
          </Link>
          .
        </p>

        <h3 className="pt-2 text-[15px] font-semibold text-zinc-200 light:text-zinc-900">
          Server and CORS
        </h3>
        <KeyTable
          rows={[
            ["PORT", "3000."],
            [
              "ALLOWED_ORIGINS",
              "Empty denies every cross-origin request. Comma list, trimmed, trailing / stripped. Entries equal to * are dropped by the CORS layer.",
            ],
            [
              "ALLOWED_HEADERS",
              "Authorization, Content-Type, X-CSRF-Token by default. Comma list. X-CSRF-Token is always appended when absent.",
            ],
            [
              "BASE_URL",
              "Required. http or https with an authority, no query, fragment, or userinfo.",
            ],
            [
              "TRUST_PROXY_HOPS",
              "0. u8. 0 ignores X-Forwarded-For; N uses the Nth entry from the right. X-Real-IP is never read.",
            ],
          ]}
        />

        <h3 className="pt-2 text-[15px] font-semibold text-zinc-200 light:text-zinc-900">
          Session cookies and lifetimes
        </h3>
        <KeyTable
          rows={[
            [
              "SESSION_COOKIE_NAME",
              "Default: sid. The name totp_challenge is reserved (config::TOTP_CHALLENGE_COOKIE, not crate-root re-exported) and SessionConfig::validate rejects it. Startup rejects __Host- unless cookie_secure is true, cookie_path is /, and no cookie_domain is set, and rejects __Secure- unless cookie_secure is true. Prefix recognition is case-insensitive per RFC 6265bis, so non-canonical casing is also rejected.",
            ],
            ["SESSION_COOKIE_DOMAIN", "Unset by default (host-only cookie)."],
            ["SESSION_COOKIE_PATH", "Default: / (site root)."],
            [
              "SESSION_COOKIE_SAME_SITE",
              "Lax. One of Lax, Strict, None. None requires Secure.",
            ],
            ["SESSION_COOKIE_SECURE", "true."],
            [
              "SESSION_IDLE_TIMEOUT_SECS",
              "1800. At least 60 and at most the absolute lifetime.",
            ],
            [
              "SESSION_ABSOLUTE_LIFETIME_SECS (legacy SESSION_ABSOLUTE_TIMEOUT_SECS)",
              "86400. At most 2592000 (30 days). The new name wins when both are set.",
            ],
            ["SESSION_MAX_ACTIVE_PER_USER", "5. At least 1."],
          ]}
        />
        <p>
          Cookie behavior and rotation are described in{" "}
          <Link
            href="/docs/sessions"
            className="text-orange-300 underline underline-offset-2 hover:text-orange-200 light:text-orange-700 light:hover:text-orange-800"
          >
            Sessions
          </Link>{" "}
          and{" "}
          <Link
            href="/docs/security-baseline"
            className="text-orange-300 underline underline-offset-2 hover:text-orange-200 light:text-orange-700 light:hover:text-orange-800"
          >
            Security baseline
          </Link>
          .
        </p>

        <h3 className="pt-2 text-[15px] font-semibold text-zinc-200 light:text-zinc-900">
          Rate limit
        </h3>
        <KeyTable
          rows={[
            ["RATE_LIMIT_ENABLED", "true."],
            ["RATE_LIMIT_MAX_ATTEMPTS", "10. At least 1 when enabled."],
            ["RATE_LIMIT_WINDOW_SECS", "900. At least 60 when enabled."],
            [
              "RATE_LIMIT_LOGIN_COOLDOWN_SECS",
              "900. At least 1 when enabled. Sets the lockout and Retry-After horizon.",
            ],
          ]}
        />
        <p>
          Key shapes and 429 handling are on{" "}
          <Link
            href="/docs/rate-limiting"
            className="text-orange-300 underline underline-offset-2 hover:text-orange-200 light:text-orange-700 light:hover:text-orange-800"
          >
            Rate limiting
          </Link>
          .
        </p>

        <h3 className="pt-2 text-[15px] font-semibold text-zinc-200 light:text-zinc-900">TOTP</h3>
        <KeyTable
          rows={[
            [
              "TOTP_ENCRYPTION_KEY",
              "Unset by default. When set it must be exactly 64 hex characters (32 bytes). Required to build a router.",
            ],
            ["TOTP_ISSUER", "metal-auth."],
            [
              "TOTP_RATE_LIMIT_IP_MAX_ATTEMPTS",
              "10. At least 3.",
            ],
            [
              "TOTP_RATE_LIMIT_USER_MAX_ATTEMPTS",
              "5. At least 3.",
            ],
            ["TOTP_RATE_LIMIT_WINDOW_SECS", "600. Greater than 0."],
            [
              "TOTP_CHALLENGE_TOKEN_TTL_SECS",
              "900. Between 300 and 1800.",
            ],
            [
              "TOTP_USED_CODE_PRUNE_AGE_SECS",
              "120 (four 30s steps). At least 120, at most 31536000.",
            ],
          ]}
        />
        <p>
          TOTP flows are documented in{" "}
          <Link
            href="/docs/totp-2fa"
            className="text-orange-300 underline underline-offset-2 hover:text-orange-200 light:text-orange-700 light:hover:text-orange-800"
          >
            TOTP 2FA
          </Link>
          .
        </p>

        <h3 className="pt-2 text-[15px] font-semibold text-zinc-200 light:text-zinc-900">
          Email and outbox
        </h3>
        <KeyTable
          rows={[
            ["EMAIL_DISPATCH_TIMEOUT_SECS", "10. Greater than 0."],
            [
              "ASYNC_EMAIL_DISPATCH",
              "true. false fails validation because the inline dispatch path was removed.",
            ],
            ["OUTBOX_POLL_INTERVAL_MS", "1000. Greater than 0."],
            ["OUTBOX_BATCH_SIZE", "50. Greater than 0."],
            ["OUTBOX_MAX_RETRIES", "5. At least 1."],
            ["OUTBOX_INITIAL_BACKOFF_SECS", "1. Greater than 0."],
            [
              "OUTBOX_MAX_BACKOFF_SECS",
              "300. At least the initial backoff.",
            ],
            [
              "OUTBOX_SENT_RETENTION_SECS",
              "604800 (7 days). Greater than 0.",
            ],
          ]}
        />
        <Callout variant="warning" title="Email sender requirement">
          Construction rejects configurations that require email verification
          without an email sender, instead of stranding verification and reset
          mail. Without a sender, the outbox worker logs once at startup that
          it is maintenance-only.
        </Callout>
        <p>
          Outbox delivery is covered in{" "}
          <Link
            href="/docs/email-hooks"
            className="text-orange-300 underline underline-offset-2 hover:text-orange-200 light:text-orange-700 light:hover:text-orange-800"
          >
            Email &amp; hooks
          </Link>
          .
        </p>

        <Callout variant="info" title="OAuth provider variables">
          Per-provider <code>OAUTH_&lt;PROVIDER&gt;_*</code> variables are
          documented with each provider in{" "}
          <Link
            href="/docs/oauth-overview"
            className="text-orange-300 underline underline-offset-2 hover:text-orange-200 light:text-orange-700 light:hover:text-orange-800"
          >
            OAuth overview
          </Link>
          .
        </Callout>
      </Section>

      <Section title="Struct-only fields">
        <p>
          These are fields on <code>Config</code>, not environment variables:
        </p>
        <KeyTable
          rows={[
            [
              "ALLOWED_METHODS",
              "from_lookup always sets GET, POST, PUT, DELETE, and OPTIONS.",
            ],
            [
              "min_connections",
              "DEFAULT_MIN_CONNECTIONS = 2. Not settable from the environment.",
            ],
            [
              "oauth.state_cookie_name",
              "Startup rejects OAUTH_STATE_COOKIE_NAME if it collides with the session, CSRF, or TOTP challenge cookie name.",
            ],
          ]}
        />
      </Section>

      <Section title="Defaults">
        <p>
          These constants live in <code>metal_auth::config</code>, not at the
          crate root. They are the compiled-in defaults used when the matching
          variable is absent.
        </p>
        <KeyTable
          rows={[
            ["DEFAULT_PORT", "3000"],
            ["DEFAULT_MAX_CONNECTIONS", "25"],
            ["DEFAULT_MIN_CONNECTIONS", "2"],
          ]}
        />
      </Section>

      <Section title="Client configuration (React)">
        <p>
          The browser client needs its own base URL and must send cookies with{" "}
          <code>credentials: &quot;include&quot;</code>.{" "}
          <code>NEXT_PUBLIC_AUTH_URL</code> is an app-level variable of the
          consuming frontend, not a metal-auth setting.
        </p>
        <Code code={CLIENT_CONFIG_TSX} lang="tsx" />
      </Section>
    </div>
  );
}
