import Link from "next/link";
import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const LINK_CLASS =
  "text-[var(--text-primary)] underline decoration-[var(--accent-line)] underline-offset-4 transition-colors hover:text-[var(--accent)] hover:decoration-[var(--accent)]";

const SUBHEADING_CLASS =
  "pt-2 text-sm font-semibold text-[var(--text-primary)]";

const META_BADGE_CLASS =
  "inline-flex items-center rounded-md border border-[var(--border-top)] bg-[var(--bg-t1)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-secondary)]";

const META_LINK_CLASS =
  "inline-flex items-center rounded-md border border-[var(--border-top)] bg-[var(--bg-t1)] px-2.5 py-1 font-mono text-[11px] text-[var(--text-primary)] transition-colors hover:border-[var(--accent-line)] hover:text-[var(--accent)]";

export default function Changelog() {
  return (
    <div>
      <PageHeader
        kicker="Get Started"
        title="Changelog"
        lede="Release notes and upgrade guidance for metal-auth. The latest release is v0.3.0 (2026-12-26), which tightens cookie collision and prefix validation, fails closed on conflicting session cookies, validates OAuth account-link bodies, adds POST /auth/verify/resend, and ships 14 auth, storage, and token fixes."
      />

      <Section title="v0.3.0">
        <div className="flex flex-wrap items-center gap-2">
          <span className={META_BADGE_CLASS}>2026-12-26</span>
          <a
            href="https://github.com/kaiizer777/metal-auth/releases/tag/v0.3.0"
            target="_blank"
            rel="noopener noreferrer"
            className={META_LINK_CLASS}
          >
            GitHub Release v0.3.0
          </a>
          <a
            href="https://crates.io/crates/metal-auth/0.3.0"
            target="_blank"
            rel="noopener noreferrer"
            className={META_LINK_CLASS}
          >
            crates.io 0.3.0
          </a>
        </div>
        <p>
          <code>v0.3.0</code> tightens cookie collision and RFC 6265bis prefix
          validation at startup, fails closed on conflicting session cookies
          with the new public <code>CookieResolution</code> and{" "}
          <code>resolve_cookie</code> helpers, rejects malformed or oversized
          OAuth account-link bodies, adds <code>POST /auth/verify/resend</code>,
          and includes 14 fixes across password rehashing, TOTP routing,
          Facebook OAuth, logout revocation, NFC normalization, and SQL token
          indexing and retries.
        </p>
        <Callout variant="warning" title="Read the breaking changes first">
          <p>
            Before bumping your pin to <code>metal-auth = &quot;0.3.0&quot;</code>
            , review the{" "}
            <a href="#v0-3-0-breaking-changes" className={LINK_CLASS}>
              breaking changes
            </a>{" "}
            and the{" "}
            <a href="#upgrading-from-v0-2-0" className={LINK_CLASS}>
              upgrade checklist
            </a>{" "}
            below. Cookie configuration validation,{" "}
            <code>link_account_op</code> signatures, and conflicting session
            cookie handling changed in <code>v0.3.0</code>.
          </p>
        </Callout>
      </Section>

      <Section title="v0.3.0 breaking changes">
        <p>
          Each item below names the changed surface, why it changed, and the
          replacement to adopt when upgrading from <code>0.2.0</code>.
        </p>

        <h3 className={SUBHEADING_CLASS}>
          1. Cookie collision startup rejection and fail-closed session cookie resolution
        </h3>
        <p>
          Startup now rejects an <code>OAUTH_STATE_COOKIE_NAME</code> that
          collides with the session, CSRF, or TOTP challenge cookie name, so a
          configuration that previously booted with a colliding name fails to
          start.
        </p>
        <p>
          Session cookies are now resolved across all <code>Cookie</code> header
          fields and fail closed when values conflict: resolution stops at the
          second distinct value, cookie-session OAuth callbacks report a session
          error and keep the OAuth state cookie for a retry (bearer-session
          callbacks do not resolve session cookies), and the public session
          cookie reader no longer returns a value for conflicting duplicates. On
          a CSRF-protected route, logout returns <code>403</code> unless the
          request already carries an authenticated session and its matching CSRF
          pair; when it does, logout returns <code>401</code> without a bearer
          token, or <code>204</code> and clears the cookies. On a route without
          CSRF protection, logout returns <code>401</code> without a bearer token,
          or <code>204</code> and clears the cookies. A conflicting cookie is
          never treated as a successful logout by itself.
        </p>
        <p>
          <code>CookieResolution</code> and <code>resolve_cookie</code> are now
          public, so embedders can tell an absent session cookie apart from
          conflicting duplicates. <code>read_session_cookie</code> remains as a
          lossy wrapper that returns <code>None</code> for both and must not be
          used where a conflict has to fail closed.
        </p>

        <h3 className={SUBHEADING_CLASS}>
          2. OAuth account-link body validation and link_account_op signature
        </h3>
        <p>
          The OAuth account-link endpoint now rejects malformed, non-JSON, or
          oversized request bodies with the standard JSON error response (
          <code>VALIDATION_ERROR</code>, with status <code>413</code> and{" "}
          <code>&quot;Request body too large&quot;</code> for oversized bodies),
          and reports an unsupported provider as <code>404</code> even when the
          body is also invalid. <code>link_account_op</code> now accepts{" "}
          <code>Result&lt;LinkRequest, JsonBodyError&gt;</code> for the request
          body.
        </p>

        <h3 className={SUBHEADING_CLASS}>
          3. Case-insensitive __Host- and __Secure- cookie prefix validation
        </h3>
        <p>
          Startup now rejects <code>__Host-</code> session cookie names unless{" "}
          <code>cookie_secure</code> is true, <code>cookie_path</code> is{" "}
          <code>/</code>, and no <code>cookie_domain</code> is set, and rejects{" "}
          <code>__Secure-</code> names unless <code>cookie_secure</code> is
          true, instead of emitting cookies that browsers silently drop. Session
          cookie prefix recognition is case-insensitive per RFC 6265bis, so
          names matching <code>__Host-</code> or <code>__Secure-</code> in
          non-canonical casing are rejected at startup rather than behaving
          differently across browsers.
        </p>
      </Section>

      <Section title="v0.3.0 added">
        <p>
          Added a verification email resend endpoint (
          <code>POST /auth/verify/resend</code>) that reissues a single live
          verification link without revealing whether the address is registered.
          Resend requires a transactional store; on a non-transactional store it
          returns success without issuing a verification link (the service
          rejects the non-transactional operation and suppresses that error).
        </p>
      </Section>

      <Section title="v0.3.0 fixed">
        <KeyTable
          rows={[
            [
              "Argon2 password rehashing",
              "Rehashes stored password hashes on successful login when created with older Argon2 parameters so verification cost converges. A concurrent password change wins over the rehash and the login fails instead of issuing a session for a superseded password.",
            ],
            [
              "TOTP router guard",
              "Auth routers that do not mount the TOTP verification routes now refuse a TOTP-enabled password login with a server error instead of minting a challenge token that router cannot redeem. create_router continues to issue and redeem challenges.",
            ],
            [
              "Facebook OAuth email trust",
              "Facebook logins trust the Facebook identity but never its email: first login creates an unverified local account, email collisions never auto-link, and concurrent first logins converge on one linked account. Proving the mailbox through email verification or password reset on a previously unverified account unlinks Facebook identities linked while unverified and revokes sessions, while Facebook linked after verification is kept.",
            ],
            [
              "Email dispatcher base URL",
              "Propagates the configured base URL to injected email dispatchers so verification and password reset links stay absolute when a caller supplies its own dispatcher.",
            ],
            [
              "Login credential guarantee",
              "Login never returns success without a credential: the bare auth router now carries a session service so password logins complete, and a login that cannot deliver a cookie, bearer token, or 2FA challenge fails instead of answering 200.",
            ],
            [
              "Multi-session logout revocation",
              "Logout now revokes every distinct session presented in the request, whether as session cookie values or a bearer token, up to eight distinct values. Requests presenting more than eight distinct session values, or two distinct session cookie values without a bearer token, are rejected with SessionInvalid before any revocation.",
            ],
            [
              "NFC email normalization (MySQL, Mongo, Microsoft)",
              "Applies NFC email normalization in MySQL, Mongo, and Microsoft OAuth flows.",
            ],
            [
              "Password reset verifies email",
              "Redeeming a password reset link now marks the account's email verified since the link was delivered to the mailbox, unblocking accounts whose verification link was lost or expired.",
            ],
            [
              "Password reset failure neutralization",
              "Neutralizes transaction storage failures during password reset requests so responses do not leak account existence or internal errors; initial account lookup failures still propagate.",
            ],
            [
              "Postgres OAuth link_account NFC",
              "Applies NFC email normalization in Postgres OAuth link_account.",
            ],
            [
              "Password reset transaction requirement",
              "Requires transaction support before rotating password reset tokens and skips dummy reset outbox writes on non-transactional stores, so reset requests on non-transactional stores return success without issuing a token or sending an email.",
            ],
            [
              "Structured SQL deadlock/serialization retries",
              "Transactions now retry transient PostgreSQL and MySQL deadlocks and serialization failures by structured database error code, so a racing verification resend and token redemption no longer surfaces a database error.",
            ],
            [
              "Token expires_at indexes",
              "Indexes verification_tokens.expires_at and password_reset_tokens.expires_at so periodic token reapers seek instead of scanning tables on both SQL backends.",
            ],
            [
              "Email sender startup check",
              "Rejects construction when email verification is required but no email sender is configured, instead of silently stranding verification and reset mail. The outbox worker also states once at startup that it is maintenance-only without a sender.",
            ],
          ]}
        />
      </Section>

      <Section title="Upgrading from v0.2.0">
        <KeyTable
          rows={[
            [
              "1. Bump Cargo.toml",
              "Set metal-auth = \"0.3.0\" (see Installation).",
            ],
            [
              "2. Check cookie config",
              "Ensure OAUTH_STATE_COOKIE_NAME does not collide with session, CSRF, or TOTP challenge cookie names. Verify __Host- (secure, path /, no domain) and __Secure- (secure) constraints, including non-canonical casing.",
            ],
            [
              "3. Audit session cookie readers",
              "Replace read_session_cookie with resolve_cookie and handle CookieResolution wherever conflicting duplicate cookies must fail closed.",
            ],
            [
              "4. Update link_account_op callers",
              "Pass Result<LinkRequest, JsonBodyError> for the request body and handle VALIDATION_ERROR / 413 for malformed or oversized bodies and 404 for unsupported providers.",
            ],
            [
              "5. Configure email sender when required",
              "If email verification is required, supply an email sender at startup or construction will be rejected.",
            ],
          ]}
        />
      </Section>

      <Section title="v0.2.0">
        <div className="flex flex-wrap items-center gap-2">
          <span className={META_BADGE_CLASS}>2026-12-19</span>
          <a
            href="https://github.com/kaiizer777/metal-auth/releases/tag/v0.2.0"
            target="_blank"
            rel="noopener noreferrer"
            className={META_LINK_CLASS}
          >
            GitHub Release v0.2.0
          </a>
          <a
            href="https://crates.io/crates/metal-auth/0.2.0"
            target="_blank"
            rel="noopener noreferrer"
            className={META_LINK_CLASS}
          >
            crates.io 0.2.0
          </a>
        </div>
        <p>
          <code>v0.2.0</code> updates two major middleware/crypto dependencies,
          adds <code>MIN_CONNECTIONS</code> configuration, makes rate-limiter
          constructors validate configuration up front, moves two low-level
          constructors to <code>pub(crate)</code>, and hardens CSRF, TOTP/OAuth
          proof handling, outbox settlement, and email normalization.
        </p>
        <Callout variant="warning" title="Read the breaking changes first">
          <p>
            Before bumping your pin to <code>metal-auth = &quot;0.2.0&quot;</code>
            , review the{" "}
            <a href="#v0-2-0-breaking-changes" className={LINK_CLASS}>
              breaking changes
            </a>{" "}
            and the{" "}
            <a href="#upgrading-from-v0-1-0" className={LINK_CLASS}>
              upgrade checklist
            </a>{" "}
            below. Fallible rate-limiter constructors and crate-private{" "}
            <code>AppConfig::new</code> / <code>AuthServiceImpl::new</code> are
            compile-time breaks.
          </p>
        </Callout>
      </Section>

      <Section title="v0.2.0 breaking changes">
        <p>
          Each item below names the changed surface, why it changed, and the
          replacement to adopt when upgrading from <code>0.1.0</code>.
        </p>

        <h3 className={SUBHEADING_CLASS}>
          1. Upgraded jsonwebtoken to 10 (aws_lc_rs)
        </h3>
        <p>
          <code>jsonwebtoken</code> moved from major <code>9</code> to{" "}
          <code>10.3</code> with the <code>aws_lc_rs</code> crypto provider. If
          your workspace pins or re-exports <code>jsonwebtoken</code>, align on
          version 10 so both crates share one copy.
        </p>
        <Code
          lang="toml"
          code={`# before
jsonwebtoken = "9"

# after
jsonwebtoken = { version = "10.3", features = ["aws_lc_rs"] }`}
        />

        <h3 className={SUBHEADING_CLASS}>
          2. Unified tower-http on 0.6
        </h3>
        <p>
          <code>tower-http</code> is unified on a single <code>0.6</code>{" "}
          version (down from <code>0.7</code>), removing split middleware
          versions in downstream Axum builds.
        </p>
        <Code
          lang="toml"
          code={`# before
tower-http = { version = "0.7", features = ["cors", "trace"] }

# after
tower-http = { version = "0.6", features = ["cors", "trace"] }`}
        />

        <h3 className={SUBHEADING_CLASS}>
          3. MIN_CONNECTIONS exposed for pool floor
        </h3>
        <p>
          <code>Config::from_env()</code> now reads <code>MIN_CONNECTIONS</code>{" "}
          (default <code>2</code>) instead of hardcoding the pool minimum.
          Setting <code>MIN_CONNECTIONS</code> above{" "}
          <code>MAX_CONNECTIONS</code> fails validation with{" "}
          <code>ConfigError::InvalidValue</code> for{" "}
          <code>min_connections</code>. See{" "}
          <Link href="/docs/configuration" className={LINK_CLASS}>
            configuration
          </Link>
          .
        </p>
        <Code
          lang="bash"
          code={`# optional — defaults to 2
MIN_CONNECTIONS=2
MAX_CONNECTIONS=25`}
        />

        <h3 className={SUBHEADING_CLASS}>
          4. RateLimiter constructors are now fallible
        </h3>
        <p>
          <code>RateLimiter::with_config</code> and{" "}
          <code>RateLimiter::with_config_and_capacity</code> now return{" "}
          <code>Result&lt;Self, ConfigError&gt;</code> and validate enabled
          configs (rejecting zero <code>window_secs</code> or zero{" "}
          <code>max_attempts</code>). Disabled zeroed configs and{" "}
          <code>RateLimitConfig::default()</code> continue to succeed. See{" "}
          <Link href="/docs/rate-limiting" className={LINK_CLASS}>
            rate limiting
          </Link>
          .
        </p>
        <Code
          lang="rust"
          code={`// before
let limiter = RateLimiter::with_config(cfg, store);
let bounded = RateLimiter::with_config_and_capacity(cfg, cap, store);

// after
let limiter = RateLimiter::with_config(cfg, store)?;
let bounded = RateLimiter::with_config_and_capacity(cfg, cap, store)?;`}
        />

        <h3 className={SUBHEADING_CLASS}>
          5. AppConfig::new and AuthServiceImpl::new are crate-private
        </h3>
        <p>
          <code>AppConfig::new</code> and <code>AuthServiceImpl::new</code> are
          now <code>pub(crate)</code>. External callers should construct auth
          state through <code>Config</code> and <code>AppState</code> (or{" "}
          <code>Auth::from_env()</code> / <code>Auth::new()</code>). See{" "}
          <Link href="/docs/core-auth" className={LINK_CLASS}>
            core auth
          </Link>
          .
        </p>
        <Code
          lang="rust"
          code={`// before (no longer compiles outside metal-auth)
let app_cfg = AppConfig::new(/* ... */)?;
let svc = AuthServiceImpl::new(store, app_cfg, dispatcher)?;

// after
let auth = metal_auth::Auth::from_env().await?;
// or build from Config + AppState`}
        />

        <h3 className={SUBHEADING_CLASS}>
          6. MySQL deadlock retry on concurrent TOTP enrollment
        </h3>
        <p>
          On MySQL, concurrent TOTP enrollment now retries the entire
          enrollment transaction when InnoDB raises a deadlock instead of
          propagating the transient failure. See{" "}
          <Link href="/docs/mysql" className={LINK_CLASS}>
            MySQL storage
          </Link>
          .
        </p>
      </Section>

      <Section title="v0.2.0 fixed">
        <KeyTable
          rows={[
            [
              "CSRF session classification",
              "Requests with an expired or missing session pass CSRF checks as anonymous, while live-session requests still require the matching token pair.",
            ],
            [
              "TOTP & OAuth proof hardening",
              "TOTP enrollment, disable, and OAuth unlink take exactly one fresh proof rechecked against the live credential. Unusable password hashes fail as invalid credentials, malformed bodies are rejected without logging submitted values, and oversized unlink bodies return too-large only for supported providers.",
            ],
            [
              "Outbox lease fencing & failure age",
              "Outbox rows record when delivery failed, are purged by failure age, and fence settlement to the claimed lease deadline with the failure timestamp stamped at settlement time.",
            ],
            [
              "Password-reset token reaping",
              "Expired password-reset tokens are reaped during maintenance.",
            ],
            [
              "Canonical NFC email normalization",
              "Emails created or looked up through password accounts, MongoDB, and OAuth sign-in are normalized to the same canonical NFC form so equivalent spellings resolve to one identity.",
            ],
            [
              "MySQL UTC & migration parity",
              "MySQL sessions are pinned to UTC, primary keys added by ALTER are honored, migration discovery and ALTER parsing are checked in parity tests, and MySQL test URL precedence/pools resolve correctly and run migrations.",
            ],
            [
              "Manifest & test helpers",
              "Cargo.toml no longer repeats its repository URL as homepage. MySQL and MongoDB test helpers fail loudly instead of reporting a skip that could never happen.",
            ],
          ]}
        />
      </Section>

      <Section title="Upgrading from v0.1.0">
        <KeyTable
          rows={[
            [
              "1. Bump Cargo.toml",
              "Set metal-auth = \"0.2.0\" (see Installation). Align workspace jsonwebtoken to 10.3 (aws_lc_rs) and tower-http to 0.6.",
            ],
            [
              "2. Handle fallible limiters",
              "Propagate or match Result<RateLimiter, ConfigError> at every RateLimiter::with_config and with_config_and_capacity call site.",
            ],
            [
              "3. Replace private constructors",
              "Replace any direct AppConfig::new or AuthServiceImpl::new calls with Config and AppState (or Auth::from_env / Auth::new).",
            ],
            [
              "4. Review pool env vars",
              "Optionally set MIN_CONNECTIONS (default 2) and ensure MIN_CONNECTIONS <= MAX_CONNECTIONS.",
            ],
            [
              "5. Re-run auth tests",
              "Verify CSRF anonymous vs live-session flows, fresh-proof TOTP/OAuth unlink bodies, and NFC email lookups against your database backend.",
            ],
          ]}
        />
      </Section>

      <Section title="v0.1.0">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://github.com/kaiizer777/metal-auth/releases/tag/v0.1.0"
            target="_blank"
            rel="noopener noreferrer"
            className={META_LINK_CLASS}
          >
            GitHub Release v0.1.0
          </a>
        </div>
        <p>
          <code>metal-auth/CHANGELOG.md</code> does not include a dedicated{" "}
          <code>[v0.1.0]</code> heading; earlier pre-release changes are
          preserved verbatim under <code>## [Unreleased]</code> and summarized
          below without reassigning them to a different version.
        </p>
      </Section>

      <Section title="Pre-release changes (Unreleased)">
        <h3 className={SUBHEADING_CLASS}>Changed</h3>
        <KeyTable
          rows={[
            [
              "OAuth initiation returns authorize_url JSON",
              "POST /oauth/{provider} and POST /oauth/{provider}/link/initiate return 200 {\"authorize_url\": ...} when the request accepts JSON (Accept: application/json or x-auth-type: bearer). The same oauth_state cookie is set, CSRF/state/session validation is unchanged, and non-JSON requests still receive the 302 redirect.",
            ],
            [
              "#[non_exhaustive] & 2FA surface",
              "OAuthCallbackOutcome gains TwoFactorRequired { challenge_token, clear_cookie_header }; RateLimitRejection::Exceeded carries remaining seconds Exceeded(u64); ErrorCode/AppError carry TOTP codes. ErrorCode, AppError, RateLimitRejection, and OAuthCallbackOutcome are #[non_exhaustive].",
            ],
            [
              "OAuthService constructors",
              "OAuthService::new, OAuthService::with_providers, and OAuthService::new_with_manager require Arc<TotpService> to gate session issuance on enabled second factors.",
            ],
            [
              "ASYNC_EMAIL_DISPATCH=false rejected",
              "Config::validate rejects ASYNC_EMAIL_DISPATCH=false at boot; email delivery is always detached. Unset ASYNC_EMAIL_DISPATCH or set it to true.",
            ],
            [
              "EmailDispatcher::new",
              "No longer takes a dispatch-mode flag; always delivers on a detached task. Inline blocking dispatch moved to EmailDispatcher::new_blocking (test-utils feature only).",
            ],
            [
              "OAuthService::link_account removed",
              "Replaced by OAuthService::link_account_identity, taking provider slug, authorization code, state, and state cookie header explicitly.",
            ],
            [
              "create_provider re-export removed",
              "metal_auth::oauth::create_provider is removed; use metal_auth::oauth::provider::create_provider.",
            ],
            [
              "OAuth link/unlink handlers",
              "handler::oauth::link_account and handler::oauth::unlink_account return Response instead of Result<_, AppError> so failed calls clear the provider-scoped oauth_state cookie.",
            ],
            [
              "Fresh proof for TOTP enroll & OAuth unlink",
              "POST /auth/totp/enroll requires the account password (totp_code returns VALIDATION_ERROR before spending budget), and POST /auth/oauth/{provider}/unlink requires exactly one of password or totp_code. OAuth-only accounts without a password or TOTP factor cannot satisfy this proof.",
            ],
            [
              "Keyless TOTP router failure",
              "create_router, routes_with_app_state, routes_with_state, and totp::routes / totp_routes reject keyless configurations at startup and return Result<Router, AppError>.",
            ],
            [
              "OAuth 2FA browser challenge cookie",
              "OAuthCallbackOutcome::TwoFactorRequired carries the saved destination. Browser OAuth logins requiring 2FA return 302 with a short-lived HttpOnly totp_challenge cookie (never in Location, query, or fragment); bearer and JSON clients receive the 200 JSON challenge body with no cookie.",
            ],
            [
              "Single-live TOTP challenges",
              "Minting a new challenge revokes the user's prior challenges in the same transaction; enrolment-confirmation codes are burned on success. Standalone (non-replica-set) MongoDB fails closed with TransactionNotSupported.",
            ],
            [
              "TotpService::generate_two_factor_token",
              "Takes the authorizing credential so challenges are bound to a snapshot of it. The migration deletes in-flight challenge rows before adding credential_hash TEXT NOT NULL.",
            ],
            [
              "Config as sole settings source",
              "Config gains auth: AppConfig and trust_proxy_hops: u8; MAX_CONNECTIONS and TRUST_PROXY_HOPS are read by Config::from_env.",
            ],
            [
              "No .env loading",
              "Config::from_env reads process environment only; AppConfig::from_env is removed; Auth::from_env is the single env-based Auth constructor (dotenvy is dev-dependency only).",
            ],
            [
              "Auth & AppState constructors",
              "Auth::with_optional_email_sender, Auth::with_config_and_sender, AppState::with_auth_config, AppState::with_auth_service, and AppState::with_email_dispatcher are removed; remaining constructors no longer take Arc<AppConfig>.",
            ],
            [
              "PeerAddr & proxy trust",
              "Handlers take PeerAddr; X-Real-IP is no longer read; forwarded headers are honoured only at N = Config::trust_proxy_hops from the right.",
            ],
            [
              "MongoStore & tx 5s budget",
              "Store ops on MongoStore and inside open transactions return within 5s with DatabaseUnavailable while the driver future completes on its own task.",
            ],
            [
              "OAuth initiation is POST-only",
              "GET /oauth/{provider} and GET /oauth/{provider}/link are removed; login initiation is POST /oauth/{provider}, link initiation is POST /oauth/{provider}/link/initiate, and POST /oauth/{provider}/link completes linking. Callback refuses to replace a different user's live session (403).",
            ],
            [
              "Named weakening mode",
              "Config::auth.require_email_verification = false is documented as a named weakening mode allowing unverified accounts to log in.",
            ],
            [
              "Detached mailer delivery",
              "Signup and password-reset responses no longer wait for the mailer, and delivery survives client disconnect.",
            ],
            [
              "Services hold DatabaseStore",
              "AppState.pool, pool(), and db() are removed, and with_configs_dispatcher_and_store no longer takes a pool. Services use Arc<dyn DatabaseStore> across PostgreSQL, MySQL, and MongoDB.",
            ],
            [
              "Shared database state store",
              "RateLimiter::with_config/with_config_and_capacity, OAuthStateManager::new, and OAuthService::new/with_providers require Arc<dyn SharedStateStore> with async Result operations. Run shared-state migrations (20240101000009_create_shared_state.sql on Postgres, migrations/mysql/20240101000006_create_shared_state.sql on MySQL).",
            ],
          ]}
        />

        <h3 className={SUBHEADING_CLASS}>Fixed</h3>
        <KeyTable
          rows={[
            [
              "Bare router rate limiting & logout",
              "Bare routes() and hand-built state enforce RateLimitConfig over the shared store and reject zero-window configs at build. Logout revokes the server-side session on every mount.",
            ],
            [
              "OAuth link callback",
              "A link callback whose initiating user no longer exists returns 403 instead of 500.",
            ],
            [
              "OAuth state cookie budget",
              "OAuth state exceeding the browser cookie size budget is rejected with 400 instead of emitting an over-limit Set-Cookie.",
            ],
            [
              "Password reset 2FA purge",
              "Password reset purges outstanding two-factor challenge tokens for that user.",
            ],
            [
              "Expired 2FA token pruning",
              "Expired two-factor challenge tokens are pruned by the background worker at startup and on each tick.",
            ],
            [
              "405 Allow header",
              "405 Method Not Allowed responses advertise the route's actual method set in Allow instead of hardcoded POST.",
            ],
            [
              "OAuth challenge logging",
              "Failure while minting an OAuth challenge logs the underlying database error instead of only \"database error\".",
            ],
            [
              "TOTP prune rustdoc",
              "The TOTP used-code prune age rustdoc documents the correct SQL bind position.",
            ],
            [
              "User-row lock narrowing",
              "User-row locks are narrowed so unrelated child-row inserts no longer block.",
            ],
            [
              "Test suite isolation",
              "Test outbox worker no longer leaks rows into the shared schema, log-capture tests avoid global callsite interest state, failure-injection cleanup is bounded, and 2FA concurrency tests prove lock ordering from pg_locks.",
            ],
          ]}
        />
      </Section>
    </div>
  );
}
