import { NAV_SECTIONS } from "@/nav";
import {
  prepareSearchIndex,
  slugifySectionTitle,
  type SearchLink,
} from "@/lib/docs-ui";

interface PageEnrichment {
  keywords: string[];
  sections?: { title: string; id?: string; blurb?: string; keywords?: string[] }[];
}

const PAGE_ENRICHMENTS: Record<string, PageEnrichment> = {
  "/docs/getting-started": {
    keywords: [
      "Auth::from_env",
      "into_router",
      "Config",
      "TOTP_ENCRYPTION_KEY",
      "DATABASE_URL",
      "BASE_URL",
    ],
    sections: [
      {
        title: "What metal-auth is",
        blurb:
          "Rust auth library on Axum and SQLx: Argon2id, SHA-256-hashed sessions, session-bound CSRF, in-process rate limiting, opt-in OAuth, TOTP.",
      },
      {
        title: "First integration in thirty seconds",
        blurb:
          "Set DATABASE_URL, BASE_URL, and TOTP_ENCRYPTION_KEY, then Auth::from_env(), bind a listener, and serve with connect info.",
      },
    ],
  },
  "/docs/installation": {
    keywords: ["Cargo.toml", "rust-version", "1.94", "postgres", "mysql", "mongodb", "test-utils"],
    sections: [
      {
        title: "Cargo dependency",
        blurb: "Add the metal-auth 0.3.0 crate, axum 0.8, and tokio to Cargo.toml.",
      },
      {
        title: "Feature flags",
        blurb: "Configure postgres (default), mysql, mongodb, and test-utils features.",
      },
    ],
  },
  "/docs/quickstart": {
    keywords: ["Auth::from_env", "into_router", "into_make_service_with_connect_info", "signup"],
    sections: [
      {
        title: "Minimal Axum server",
        blurb: "Boot Axum with Auth::from_env() and connect-info service.",
      },
    ],
  },
  "/docs/configuration": {
    keywords: ["Config", "AppConfig", "Config::from_env", "MAX_CONNECTIONS", "TRUST_PROXY_HOPS", "DEFAULT_PORT"],
    sections: [
      {
        title: "Config structure",
        blurb: "Config with nested AppConfig, SessionConfig, OAuthConfig, RateLimitConfig, TotpConfig, MongoConfig.",
      },
      {
        title: "Environment variables",
        blurb: "DATABASE_URL, BASE_URL, TOTP_ENCRYPTION_KEY, MAX_CONNECTIONS, and TRUST_PROXY_HOPS.",
      },
    ],
  },
  "/docs/changelog": {
    keywords: [
      "CHANGELOG",
      "v0.3.0",
      "0.3.0",
      "CookieResolution",
      "resolve_cookie",
      "read_session_cookie",
      "OAUTH_STATE_COOKIE_NAME",
      "link_account_op",
      "JsonBodyError",
      "__Host-",
      "__Secure-",
      "resend",
      "Argon2",
      "v0.2.0",
      "0.2.0",
      "v0.1.0",
      "0.1.0",
      "breaking",
      "migration",
      "upgrade",
      "jsonwebtoken",
      "aws_lc_rs",
      "tower-http",
      "MIN_CONNECTIONS",
      "RateLimiter",
      "with_config",
      "with_config_and_capacity",
      "ConfigError",
      "AppConfig::new",
      "AuthServiceImpl::new",
      "deadlock",
      "NFC",
      "Unreleased",
    ],
    sections: [
      {
        title: "v0.3.0",
        blurb: "Latest release (2026-12-26) with GitHub Release and crates.io links.",
      },
      {
        title: "v0.3.0 breaking changes",
        blurb:
          "Cookie collision and prefix checks, fail-closed CookieResolution/resolve_cookie, and link_account_op body validation.",
      },
      {
        title: "v0.3.0 added",
        blurb:
          "POST /auth/verify/resend endpoint requiring a transactional store without revealing account existence.",
      },
      {
        title: "v0.3.0 fixed",
        blurb:
          "Argon2 rehash on login, TOTP router guard, Facebook OAuth email trust, multi-session logout, NFC normalization, SQL retries, and token indexes.",
      },
      {
        title: "Upgrading from v0.2.0",
        blurb: "Step-by-step checklist for migrating from metal-auth 0.2.0 to 0.3.0.",
      },
      {
        title: "v0.2.0",
        blurb: "Release (2026-12-19) with GitHub Release and crates.io links.",
      },
      {
        title: "v0.2.0 breaking changes",
        blurb:
          "jsonwebtoken 10, tower-http 0.6, MIN_CONNECTIONS, fallible RateLimiter constructors, crate-private constructors, and MySQL deadlock retry.",
      },
      {
        title: "v0.2.0 fixed",
        blurb:
          "CSRF classification, fresh-proof hardening, outbox lease fencing, reset-token reaping, NFC email normalization, and MySQL UTC pinning.",
      },
      {
        title: "Upgrading from v0.1.0",
        blurb: "Step-by-step checklist for migrating from metal-auth 0.1.0 to 0.2.0.",
      },
      {
        title: "v0.1.0",
        blurb: "Baseline release tag reference and pre-release CHANGELOG note.",
      },
      {
        title: "Pre-release changes (Unreleased)",
        blurb: "Earlier pre-release changed and fixed entries preserved under Unreleased.",
      },
    ],
  },
  "/docs/auth-flows": {
    keywords: [
      "signup",
      "login",
      "logout",
      "verify",
      "react",
      "csrf",
      "fetch",
      "password reset",
      "csrf_middleware",
      "anti-enumeration",
    ],
    sections: [
      {
        title: "Route mounting",
        blurb: "Auth::into_router() mounts /signup, /login, /logout, /verify, and /password/reset*.",
      },
      {
        title: "Signup and verification",
        blurb: "Argon2id password hashing and single-use email verification tokens.",
      },
    ],
  },
  "/docs/core-auth": {
    keywords: [
      "Auth::new",
      "Auth::from_env",
      "Auth::with_email_sender",
      "Auth::with_dispatcher",
      "Auth::from_state",
      "AuthService",
      "AuthenticatedLogin",
      "UserResponse",
    ],
    sections: [
      {
        title: "The Auth facade",
        blurb: "Constructors for env, Config, SharedEmailSender, EmailDispatcher, and AppState.",
      },
      {
        title: "Service and model types",
        blurb: "AuthService, AuthServiceImpl, AuthenticatedLogin, and UserResponse.",
      },
      {
        title: "Password security and anti-enumeration",
        blurb: "Argon2id hashing, constant-time verify, blocklist, and dummy work on unknown email.",
      },
    ],
  },
  "/docs/sessions": {
    keywords: [
      "generate_session_id",
      "hash_session_id",
      "SessionInfoResponse",
      "require_auth",
      "csrf_middleware",
      "session/refresh",
      "session/revoke",
    ],
    sections: [
      {
        title: "Session tokens",
        blurb: "32-byte CSPRNG session IDs (64-char hex) stored as SHA-256 digests.",
      },
      {
        title: "Session timeouts",
        blurb: "Idle timeout and absolute lifetime cap for active sessions.",
      },
      {
        title: "SessionInfoResponse",
        blurb: "Exposes token_hash as session_id and omits csrf_token.",
      },
      {
        title: "Protecting a handler",
        blurb: "Guard Axum routes with require_auth, extract AuthUser or Session, and rotate_session.",
      },
    ],
  },
  "/docs/email-claims": {
    keywords: [
      "VerificationEmailPayload",
      "PasswordResetEmailPayload",
      "AuthUser",
      "SessionInfoResponse",
      "opaque session",
    ],
    sections: [
      {
        title: "Opaque sessions instead of JWT claims",
        blurb: "metal-auth uses opaque SHA-256-hashed session tokens, not JWTs.",
      },
      {
        title: "URL builders",
        blurb: "build_verification_url and build_reset_url helpers.",
      },
      {
        title: "Consuming tokens over HTTP",
        blurb: "Verify email and reset password HTTP endpoints using emailed tokens.",
      },
      {
        title: "Debug redaction",
        blurb: "VerificationEmailPayload and PasswordResetEmailPayload redact tokens in Debug.",
      },
    ],
  },
  "/docs/email-hooks": {
    keywords: [
      "EmailSender",
      "SharedEmailSender",
      "NoopEmailSender",
      "EmailDispatcher",
      "OutboxWorkerConfig",
      "sanitize_sender_error",
      "sanitize_error_str",
    ],
    sections: [
      {
        title: "The EmailSender trait",
        blurb: "Async trait for verification and password reset email delivery.",
      },
      {
        title: "Running the outbox worker",
        blurb: "run_outbox_worker, run_outbox_worker_until, and process_outbox_batch.",
      },
      {
        title: "OutboxWorkerConfig",
        blurb: "Polling, batching, retries, backoff, lease duration, and retention settings.",
      },
    ],
  },
  "/docs/oauth-overview": {
    keywords: [
      "OAuthProvider",
      "OAuthService",
      "OAuthCallbackOutcome",
      "PKCE",
      "S256",
      "OAuthStatePayload",
      "SUPPORTED_PROVIDERS",
    ],
    sections: [
      {
        title: "PKCE (S256)",
        blurb: "32-byte CSPRNG verifier with SHA-256 S256 challenge; plain method prohibited.",
      },
      {
        title: "HMAC-SHA256 state cookie",
        blurb: "Signed OAuthStatePayload cookie binding token, provider, verifier, and session_hash.",
      },
      {
        title: "OAuthConfig & ProviderConfig wiring",
        blurb: "Configure OAuthConfig and ProviderConfig to enable providers.",
      },
      {
        title: "HTTP endpoints (oauth_routes)",
        blurb: "Authorize, callback, and unlink routes exposed by oauth_routes.",
      },
    ],
  },
  "/docs/oauth-google": {
    keywords: ["GoogleProvider", "GOOGLE_CLIENT_ID", "openid", "sub"],
    sections: [
      { title: "Console setup", blurb: "Create Google OAuth client credentials and redirect URI." },
      { title: "Callback URLs & routes", blurb: "Google callback path and oauth_routes wiring." },
      { title: "Provider gotchas", blurb: "Google sub claim and unverified email handling." },
    ],
  },
  "/docs/oauth-github": {
    keywords: ["GitHubProvider", "GITHUB_CLIENT_ID", "user:email"],
    sections: [
      { title: "Console setup", blurb: "Register GitHub OAuth app and callback URL." },
      { title: "Callback URLs & routes", blurb: "GitHub callback path and oauth_routes wiring." },
      { title: "Provider gotchas", blurb: "Primary verified email lookup via user:email scope." },
    ],
  },
  "/docs/oauth-apple": {
    keywords: ["AppleProvider", "AppleCallbackForm", "form_post", "JWKS", "ES256"],
    sections: [
      { title: "Console setup", blurb: "Configure Apple Services ID, key, and Return URL." },
      { title: "Callback URLs & routes", blurb: "Apple form_post callback path and oauth_routes wiring." },
      { title: "Provider gotchas", blurb: "form_post body handling and Apple JWKS verification." },
    ],
  },
  "/docs/oauth-microsoft": {
    keywords: ["MicrosoftProvider", "Entra ID", "tenant", "CONSUMER_TENANT_GUID", "JWKS"],
    sections: [
      { title: "Console setup", blurb: "Register Entra ID app and redirect URI." },
      { title: "Callback URLs & routes", blurb: "Microsoft callback path and oauth_routes wiring." },
      { title: "Provider gotchas", blurb: "Tenant ID, consumer GUID, and JWKS validation." },
    ],
  },
  "/docs/oauth-x": {
    keywords: ["XProvider", "Twitter", "confirmed_email", "X_CLIENT_ID"],
    sections: [
      { title: "Console setup", blurb: "Configure X OAuth 2.0 client and callback URL." },
      { title: "Callback URLs & routes", blurb: "X callback path and oauth_routes wiring." },
      { title: "Provider gotchas", blurb: "confirmed_email scope and PKCE requirement." },
    ],
  },
  "/docs/oauth-facebook": {
    keywords: ["FacebookProvider", "Graph API", "debug_token", "FACEBOOK_CLIENT_ID"],
    sections: [
      { title: "Console setup", blurb: "Configure Facebook Login app and redirect URI." },
      { title: "Callback URLs & routes", blurb: "Facebook callback path and oauth_routes wiring." },
      { title: "Provider gotchas", blurb: "Graph API debug_token and email permission." },
    ],
  },
  "/docs/oauth-discord": {
    keywords: ["DiscordProvider", "DISCORD_CLIENT_ID", "identify"],
    sections: [
      { title: "Console setup", blurb: "Create Discord application and OAuth2 redirect." },
      { title: "Callback URLs & routes", blurb: "Discord callback path and oauth_routes wiring." },
      { title: "Provider gotchas", blurb: "Verified email requirement with identify scope." },
    ],
  },
  "/docs/totp-2fa": {
    keywords: [
      "TotpService",
      "enroll_totp",
      "confirm_enrollment",
      "verify_totp",
      "verify_backup_code",
      "disable_totp",
      "EnrollTotpResponse",
      "FreshAuthProof",
      "DecryptedSecret",
      "AES-256-GCM",
    ],
    sections: [
      {
        title: "HTTP routes",
        blurb: "Protected /auth/totp/enroll, confirm, DELETE /auth/totp, and public verify/backup endpoints.",
      },
      {
        title: "TotpService",
        blurb: "Enrollment, verification, two-factor challenge tokens, and backup code consumption.",
      },
      {
        title: "cURL examples",
        blurb: "Enroll, confirm, verify, and disable TOTP over HTTP.",
      },
    ],
  },
  "/docs/security-baseline": {
    keywords: [
      "Argon2id",
      "hash_password",
      "SessionCookieSource",
      "security_headers_middleware",
      "Strict-Transport-Security",
      "Content-Security-Policy",
      "X-Frame-Options",
    ],
    sections: [
      {
        title: "Password hashing (Argon2id)",
        blurb: "Version::V0x13 defaults: m=65536 KiB, t=3, p=4, 16-byte OsRng salt, 32-byte tag.",
      },
      {
        title: "Security headers",
        blurb: "HSTS, nosniff, DENY, default-src 'self', Referrer-Policy, and no-store on auth routes.",
      },
    ],
  },
  "/docs/middleware-csrf": {
    keywords: [
      "require_auth",
      "AuthUser",
      "Session",
      "csrf_middleware",
      "X-CSRF-Token",
      "csrf_token",
      "SESSION_COOKIE_DOMAIN",
    ],
    sections: [
      {
        title: "Authentication middleware & extractors",
        blurb: "require_auth middleware plus AuthUser and Session FromRequestParts extractors.",
      },
      {
        title: "Session-bound CSRF (Double Submit Cookie)",
        blurb: "csrf_token cookie + X-CSRF-Token header, bearer/safe-method/Apple form_post exemptions.",
      },
    ],
  },
  "/docs/rate-limiting": {
    keywords: [
      "DashMap",
      "DEFAULT_MAX_ENTRIES",
      "RateLimitRejection",
      "Retry-After",
      "RateLimitExceeded",
      "CapacityExhausted",
    ],
    sections: [
      {
        title: "Sliding-window limiter",
        blurb: "In-process DashMap rate limiter bounded by DEFAULT_MAX_ENTRIES = 100_000.",
      },
      {
        title: "RateLimitRejection & Retry-After",
        blurb: "Lockout, Exceeded, and CapacityExhausted variants returning HTTP 429.",
      },
    ],
  },
  "/docs/storage-overview": {
    keywords: [
      "DatabaseStore",
      "StoreTx",
      "UserStore",
      "SessionStore",
      "TokenStore",
      "OutboxStore",
      "OAuthStore",
      "TotpStore",
      "sqlx::migrate!",
    ],
  },
  "/docs/postgresql": {
    keywords: [
      "PostgresStore",
      "PgPool",
      "init_pool",
      "init_pool_with_options",
      "DbPoolOptions",
    ],
  },
  "/docs/mysql": {
    keywords: [
      "MySqlStore",
      "MySqlPool",
      "is_mysql_duplicate_key_error",
      "#119",
    ],
  },
  "/docs/mongodb": {
    keywords: [
      "MongoStore",
      "ensure_indexes",
      "DEFAULT_ACQUIRE_TIMEOUT",
      "DatabaseUnavailable",
    ],
  },
  "/docs/infrastructure": {
    keywords: [
      "DbPoolOptions",
      "DEFAULT_IDLE_TIMEOUT",
      "DEFAULT_MAX_LIFETIME",
      "DEFAULT_MAX_RETRIES",
      "DEFAULT_INITIAL_BACKOFF",
      "RateLimiter",
      "dashmap",
    ],
  },
  "/docs/endpoints-core": {
    keywords: [
      "signup",
      "login",
      "logout",
      "verify-email",
      "forgot-password",
      "reset-password",
      "sessions",
      "refresh",
    ],
    sections: [
      { title: "Core auth routes", blurb: "Signup, login, logout, email verification, and password reset HTTP endpoints." },
      { title: "Session routes", blurb: "List, refresh, and revoke active sessions." },
    ],
  },
  "/docs/endpoints-oauth-totp": {
    keywords: ["oauth", "callback", "pkce", "totp", "enroll", "verify", "backup-codes"],
    sections: [
      { title: "OAuth routes", blurb: "Provider authorization redirects and callback endpoints." },
      { title: "TOTP routes", blurb: "TOTP enrollment, verification, disablement, and backup code regeneration." },
    ],
  },
  "/docs/error-handling": {
    keywords: ["AppError", "AppResult", "ErrorCode", "ErrorResponse", "ConfigError", "DbError"],
    sections: [
      { title: "Wire format", blurb: "JSON error envelope with code and message." },
      { title: "Error types", blurb: "AppError, AppResult, ConfigError, DbError, ErrorCode, ErrorResponse." },
      { title: "HTTP status mappings", blurb: "Mapping from ErrorCode variants to HTTP status codes." },
    ],
  },
  "/docs/api-core-config": {
    keywords: [
      "Auth",
      "Config",
      "AppConfig",
      "DatabaseBackend",
      "AppState",
      "redact_url",
      "auth_routes",
      "oauth_routes",
      "session_routes",
      "totp_routes",
    ],
    sections: [
      { title: "Auth facade", blurb: "Auth::from_env, Auth::new, Auth::from_state, and router accessors." },
      { title: "AppState & route builders", blurb: "AppState constructors and Axum route group builders." },
    ],
  },
  "/docs/api-identity-auth": {
    keywords: [
      "AuthService",
      "AuthServiceImpl",
      "AuthenticatedLogin",
      "UserResponse",
      "User",
      "Session",
      "EmailDispatcher",
      "EmailSender",
      "SessionService",
    ],
    sections: [
      { title: "AuthService & login types", blurb: "AuthService trait, AuthServiceImpl, AuthenticatedLogin, and UserResponse." },
      { title: "SessionService & transport helpers", blurb: "SessionService and cookie/bearer header helpers." },
    ],
  },
  "/docs/api-security-storage": {
    keywords: [
      "TotpService",
      "RateLimiter",
      "AuthUser",
      "require_auth",
      "csrf_middleware",
      "security_headers_middleware",
      "OAuthService",
      "DatabaseStore",
      "PostgresStore",
    ],
    sections: [
      { title: "Middleware & AuthUser", blurb: "require_auth, csrf_middleware, security_headers_middleware, and AuthUser." },
      { title: "Storage traits & backends", blurb: "DatabaseStore, sub-traits, StoreTx, and Postgres/MySQL/Mongo stores." },
    ],
  },
  "/docs/faq": {
    keywords: [
      "ConnectInfo",
      "trust_proxy_hops",
      "ErrorCode",
      "UnsupportedDatabaseBackend",
      "EmailSender",
      "DynError",
      "production checklist",
    ],
    sections: [
      {
        title: "Common integration questions",
        blurb:
          "Required env vars, PostgreSQL default backend, and #[non_exhaustive] ErrorCode matching.",
      },
      {
        title: "Troubleshooting",
        blurb:
          "Fixing 127.0.0.1 rate-limit bucketing with ConnectInfo and redacting EmailSender errors.",
      },
    ],
  },
  "/docs/testing": {
    keywords: [
      "test-utils",
      "CapturingEmailSender",
      "ServiceExt",
      "oneshot",
      "wiremock",
      "binary_database_name",
      "DB_LOCK",
      "argon2",
      "blake2",
    ],
    sections: [
      {
        title: "Test utilities and Cargo setup",
        blurb:
          "Enable test-utils feature and argon2/blake2 opt-level = 3 test profile.",
      },
      {
        title: "Capturing emails in tests",
        blurb:
          "Inspect verification and reset tokens in memory with CapturingEmailSender.",
      },
      {
        title: "Database isolation and HTTP mocking",
        blurb:
          "PostgreSQL per-binary isolation, wiremock for OAuth, and tower::ServiceExt::oneshot.",
      },
    ],
  },
};

// Redirect aliases omitted from sidebar NAV_SECTIONS, indexed for search only.
const SUPPLEMENTAL_PAGES: SearchLink[] = [];

function buildSearchIndex(): SearchLink[] {
  const entries: SearchLink[] = [];

  for (const group of NAV_SECTIONS) {
    for (const link of group.links) {
      const extra = PAGE_ENRICHMENTS[link.href];
      entries.push({
        href: link.href,
        label: link.label,
        section: group.title,
        blurb: link.blurb,
        keywords: extra?.keywords,
      });

      if (extra?.sections) {
        for (const sub of extra.sections) {
          entries.push({
            href: `${link.href}#${sub.id ?? slugifySectionTitle(sub.title)}`,
            label: sub.title,
            section: group.title,
            parentLabel: link.label,
            blurb: sub.blurb,
            keywords: sub.keywords ?? extra.keywords,
          });
        }
      }
    }
  }

  for (const page of SUPPLEMENTAL_PAGES) {
    entries.push(page);
  }

  return entries;
}

export const SEARCH_INDEX: SearchLink[] = buildSearchIndex();
export const PREPARED_SEARCH_INDEX = prepareSearchIndex(SEARCH_INDEX);

const QUICK_HREFS = ["/docs/getting-started"];

export const QUICK_SUGGESTIONS: SearchLink[] = QUICK_HREFS.map((href) =>
  SEARCH_INDEX.find((entry) => entry.href === href),
).filter((entry): entry is SearchLink => entry !== undefined);
