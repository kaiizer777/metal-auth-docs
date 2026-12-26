import Link from "next/link";
import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const LINK_CLASS =
  "text-orange-300 underline underline-offset-2 hover:text-orange-200 light:text-orange-700 light:hover:text-orange-800";

const RATE_LIMITER_CONFIG_RUST = `use std::sync::Arc;
use metal_auth::config::RateLimitConfig;
use metal_auth::ratelimit::{RateLimiter, DEFAULT_MAX_ENTRIES};
use metal_auth::{DatabaseStore, SharedStateStore};

fn build_limiter(
    store: &Arc<dyn DatabaseStore>,
) -> Result<RateLimiter, metal_auth::AppError> {
    let config = RateLimitConfig::default();
    config.validate()?;
    let shared_state_store: Arc<dyn SharedStateStore> = store.shared_state_store();
    Ok(RateLimiter::with_config_and_capacity(
        config,
        DEFAULT_MAX_ENTRIES,
        shared_state_store,
    ))
}

fn build_limiter_default_capacity(
    config: RateLimitConfig,
    store: Arc<dyn SharedStateStore>,
) -> RateLimiter {
    RateLimiter::with_config(config, store)
}`;

const RATE_LIMIT_KEYS_RUST = `use metal_auth::{rate_limit_key, RateLimiter};

fn key_examples(ip: &str, account: &str, user_id: uuid::Uuid) -> Vec<String> {
    vec![
        rate_limit_key("login", account), // login|user@example.com
        format!("ip:{ip}"),
        RateLimiter::format_account_key("account", account),
        RateLimiter::totp_ip_key(ip),
        RateLimiter::totp_user_key(user_id),
        RateLimiter::totp_enroll_ip_key(ip),
        RateLimiter::totp_confirm_ip_key(ip),
    ]
}`;

const RATE_LIMIT_RUST = `use metal_auth::ratelimit::RateLimitRejection;

fn describe(rejection: RateLimitRejection) -> String {
    let retry = rejection.retry_after().map_or_else(
        || "no Retry-After".to_string(),
        |secs| format!("retry after {secs}s"),
    );
    // #[non_exhaustive]: always keep a wildcard arm.
    match rejection {
        RateLimitRejection::Lockout(_) => format!("lockout, {retry}"),
        RateLimitRejection::Exceeded(_) => format!("window exceeded, {retry}"),
        RateLimitRejection::CapacityExhausted => {
            format!("store capacity exhausted, {retry}")
        }
        RateLimitRejection::StoreUnavailable => {
            format!("store unavailable, {retry}")
        }
        _ => format!("other rejection, {retry}"),
    }
}`;

const HTTP_REQUEST_SH = `# Repeat until the limiter rejects.
curl -i -X POST https://auth.example.com/auth/login \\
  -H "Content-Type: application/json" \\
  -d '{"email":"user@example.com","password":"example-password"}'`;

const HTTP_429_JSON = `{
  "code": "RATE_LIMIT_EXCEEDED",
  "message": "Too many requests, please try again later"
}`;

const CLIENT_RETRY_TSX = `const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3000";
const MAX_RETRIES = 3;

function readCookie(name: string): string | null {
  const prefix = name + "=";
  const entry = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : null;
}

function isIdempotent(method: string): boolean {
  return method === "GET" || method === "HEAD";
}

function backoffWithJitter(attempt: number): number {
  const cap = 2 ** attempt * 500;
  return cap / 2 + Math.random() * (cap / 2);
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(signal.reason);
    }, { once: true });
  });
}

export async function authFetch(
  path: string,
  init: RequestInit,
  signal: AbortSignal,
): Promise<Response> {
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    const headers = new Headers(init.headers);
    const csrf = readCookie("csrf_token");
    if (csrf) headers.set("X-CSRF-Token", csrf);

    const res = await fetch(AUTH_URL + path, {
      ...init,
      credentials: "include",
      headers,
      signal,
    });

    if (res.status === 401) return res; // re-authenticate, never retry
    if (res.status === 403) {
      const { code } = await res.clone().json();
      const csrfFailure =
        code === "CSRF_TOKEN_MISSING" || code === "CSRF_TOKEN_INVALID";
      if (!csrfFailure || attempt > 0) return res;
      continue; // csrf_token is readable: retry once with a fresh header
    }
    if (res.status !== 429) return res;
    if (!isIdempotent(init.method ?? "GET") || attempt === MAX_RETRIES) {
      return res; // login/verify POST: let the user decide
    }

    const retryAfter = Number(res.headers.get("Retry-After"));
    const delayMs =
      retryAfter > 0 ? retryAfter * 1000 : backoffWithJitter(attempt);
    await sleep(delayMs, signal);
  }
  throw new Error("retry loop exhausted");
}`;

export default function RateLimitingPage() {
  return (
    <div>
      <PageHeader
        kicker="2FA & Security"
        title="Rate limiting"
        lede="Sliding-window rate limiting backed by a shared database store, shared across replicas."
      />

      <Section title="Limiter construction">
        <p>
          <code>metal_auth</code> includes a sliding-window rate limiter
          backed by a shared database store. Limits are shared across
          replicas per backend. Both constructors require the shared store:{" "}
          <code>RateLimiter::with_config(config, store)</code> uses the
          default capacity, and{" "}
          <code>with_config_and_capacity(config, max_entries, store)</code>{" "}
          takes the capacity explicitly. The store is an{" "}
          <code>Arc&lt;dyn SharedStateStore&gt;</code> obtained from{" "}
          <code>DatabaseStore::shared_state_store()</code>.{" "}
          <code>DEFAULT_MAX_ENTRIES = 100_000</code> is passed as the
          store-side <code>max_entries</code>. At capacity, the store prunes
          expired rows first, then evicts the unlocked row with the
          soonest-expiring entry; <code>CapacityExhausted</code> is returned
          only when no evictable row exists or{" "}
          <code>max_entries == 0</code>. Existing keys are exempt from that
          capacity check.
        </p>
        <Code code={RATE_LIMITER_CONFIG_RUST} lang="rust" />
        <Callout variant="info" title="Shared database store">
          Rate-limit state lives in the shared database store, so every
          replica enforces the same window per backend.
        </Callout>
        <p>
          Login charging: login pre-charges the IP key only via{" "}
          <code>check_ip</code>. The account key is charged only after
          failed credentials, via <code>record_failed_account_attempt</code>,
          which charges the same <code>account:</code> key as{" "}
          <code>check_account</code> without gating the response — the
          original credential error is still returned. A successful login
          resets the account budget on a best-effort basis. Signup still
          uses <code>check_dual</code>, and password reset still uses{" "}
          <code>check_password_reset</code>.
        </p>
        <p>
          All checks are async and awaited: <code>allow</code>,{" "}
          <code>check_ip</code>, <code>check_account</code>,{" "}
          <code>check_dual</code>, <code>check_password_reset</code>,{" "}
          <code>check_rate_limit</code>, and the TOTP checks.{" "}
          <code>reset</code> and <code>reset_account</code> are async and
          return <code>Result&lt;(), AppError&gt;</code>;{" "}
          <code>remaining_cooldown</code> returns{" "}
          <code>Result&lt;Option&lt;u64&gt;, AppError&gt;</code>;{" "}
          <code>cleanup</code> is async and returns{" "}
          <code>Result&lt;u64, AppError&gt;</code>.
        </p>
        <p>
          Shared-state surface, in <code>src/db/store.rs</code> and
          re-exported at the crate root and under <code>db::</code>: the{" "}
          <code>SharedStateStore</code> trait with{" "}
          <code>record_rate_hit</code>, <code>record_rate_hits_dual</code>,{" "}
          <code>pop_rate_attempt</code>, <code>reset_rate_key</code>,{" "}
          <code>remaining_cooldown</code>, <code>prune_expired</code>, and{" "}
          <code>claim_oauth_state</code>; <code>RateHitOutcome</code> (
          <code>Admitted {"{ newly_inserted }"}</code>,{" "}
          <code>Exceeded {"{ retry_after_secs, newly_inserted }"}</code>,{" "}
          <code>Lockout {"{ retry_after_secs, newly_inserted }"}</code>,{" "}
          <code>CapacityExhausted</code>); <code>RateHitSpec</code> with{" "}
          <code>window</code>, <code>max_attempts</code>, and{" "}
          <code>cooldown</code>; <code>RateHitRejection</code> (
          <code>Exceeded(u64)</code>, <code>Lockout(u64)</code>,{" "}
          <code>CapacityExhausted</code>); and{" "}
          <code>DualRateHitOutcome</code> (<code>Admitted</code>,{" "}
          <code>FirstRejected</code>, <code>SecondRejected</code>).
        </p>
      </Section>

      <Section title="Key shapes">
        <p>
          <code>rate_limit_key(action, identifier)</code> formats{" "}
          <code>{"{action}|{identifier}"}</code>. The limiter&apos;s account
          keys truncate the identifier to 255 UTF-8 bytes. The limiter also
          builds its own keys for the general and TOTP budgets.
        </p>
        <Code code={RATE_LIMIT_KEYS_RUST} lang="rust" />
        <KeyTable
          rows={[
            ["ip:{ip}", "General per-IP bucket from check_ip."],
            ["account:{account}", "Per-account bucket from check_account."],
            ["totp:ip:{ip}", "TOTP verify/backup attempt budget per IP."],
            ["totp:user:{uuid}", "TOTP verify/backup attempt budget per user."],
            [
              "totp:enroll:{ip|user}",
              "Separate enrollment budget; same per-IP/user maxima.",
            ],
            [
              "totp:confirm:{ip|user}",
              "Separate confirmation budget; same per-IP/user maxima.",
            ],
          ]}
        />
      </Section>

      <Section title="Configuration">
        <KeyTable
          rows={[
            ["RATE_LIMIT_ENABLED", "true."],
            ["RATE_LIMIT_MAX_ATTEMPTS", "10. At least 1 when enabled."],
            ["RATE_LIMIT_WINDOW_SECS", "900. At least 60 when enabled."],
            [
              "RATE_LIMIT_LOGIN_COOLDOWN_SECS",
              "900. At least 1 when enabled. Lockout and Retry-After horizon.",
            ],
            ["TOTP_RATE_LIMIT_IP_MAX_ATTEMPTS", "10. At least 3."],
            ["TOTP_RATE_LIMIT_USER_MAX_ATTEMPTS", "5. At least 3."],
            ["TOTP_RATE_LIMIT_WINDOW_SECS", "600. Greater than 0."],
          ]}
        />
        <p>
          The general limiter honours <code>RATE_LIMIT_ENABLED</code>. TOTP
          checks run even when it is <code>false</code>: the switch must not
          disable second-factor brute-force protection. Enrollment and
          confirmation use separate key namespaces but the same per-IP/user
          maxima. TOTP window exhaustion rejects as{" "}
          <code>RateLimitRejection::Exceeded</code>, never{" "}
          <code>Lockout</code>. A store failure on any check instead maps
          to <code>StoreUnavailable</code>.
        </p>
      </Section>

      <Section title="Rejection and Retry-After">
        <p>
          <code>RateLimitRejection</code> is <code>#[non_exhaustive]</code>, so
          matches need a wildcard arm. <code>retry_after()</code> returns{" "}
          <code>None</code> for <code>CapacityExhausted</code> and for{" "}
          <code>StoreUnavailable</code>.
        </p>
        <KeyTable
          rows={[
            [
              "Lockout(u64)",
              "Active lockout in whole seconds; retry_after() returns Some(seconds).",
            ],
            [
              "Exceeded(u64)",
              "Window quota exceeded; carries the seconds until the oldest attempt leaves the window.",
            ],
            [
              "CapacityExhausted",
              "Store at capacity with no evictable row for a new key, or max_entries == 0; retry_after() returns None. Distinct cause from StoreUnavailable, same no-header shape.",
            ],
            [
              "StoreUnavailable",
              "Shared store could not record the attempt; HTTP 429 with no Retry-After. Rust Display is \"rate limiter store unavailable\"; wire code stays RATE_LIMIT_EXCEEDED.",
            ],
            [
              "status_code() / error_code()",
              "Always HTTP 429 and ErrorCode::RateLimitExceeded.",
            ],
          ]}
        />
        <Code code={RATE_LIMIT_RUST} lang="rust" />
        <p>
          Auth routes emit <code>Retry-After</code> only for{" "}
          <code>Lockout</code>. TOTP routes emit it for any rejection that
          carries a retry value, and OAuth 429 responses can carry it too.
        </p>
      </Section>

      <Section title="HTTP example">
        <p>A repeated login attempt eventually returns 429:</p>
        <Code code={HTTP_REQUEST_SH} lang="sh" />
        <Code code={HTTP_429_JSON} lang="json" />
        <KeyTable
          rows={[
            ["Status", "429 Too Many Requests."],
            [
              "Retry-After",
              "Seconds to wait. The value varies with the window and lockout; it can be absent for CapacityExhausted and for StoreUnavailable.",
            ],
            [
              "code",
              "RATE_LIMIT_EXCEEDED. TOTP uses TOTP_RATE_LIMIT_EXCEEDED; OAuth uses OAUTH_RATE_LIMIT_EXCEEDED.",
            ],
          ]}
        />
        <p>
          The endpoint reference is{" "}
          <Link href="/docs/endpoints-core" className={LINK_CLASS}>
            Endpoints: Core
          </Link>
          ; the error envelope is in{" "}
          <Link href="/docs/error-handling" className={LINK_CLASS}>
            Error handling
          </Link>
          .
        </p>
      </Section>

      <Section title="Client handling (React)">
        <p>
          Handle 401 by re-authenticating, 403 by refreshing the readable{" "}
          <code>csrf_token</code> cookie and retrying once, and 429 by
          honouring <code>Retry-After</code> or a bounded jittered backoff. Do
          not auto-retry a non-idempotent login or verify POST without user
          action, and abort pending retries on unmount.
        </p>
        <Code code={CLIENT_RETRY_TSX} lang="tsx" />
        <p>
          Session and cookie details are in{" "}
          <Link href="/docs/sessions" className={LINK_CLASS}>
            Sessions
          </Link>
          ; TOTP budgets are in{" "}
          <Link href="/docs/totp-2fa" className={LINK_CLASS}>
            TOTP 2FA
          </Link>
          . See{" "}
          <Link href="/docs/security-baseline" className={LINK_CLASS}>
            Security baseline
          </Link>{" "}
          before you relax any limiter.
        </p>
      </Section>
    </div>
  );
}
