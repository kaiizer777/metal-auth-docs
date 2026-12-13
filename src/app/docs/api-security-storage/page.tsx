import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const MIDDLEWARE_SNIPPET = `use axum::{Extension, Router, middleware, routing::get};
use metal_auth::{
    AppState, AuthUser, csrf_middleware, require_auth,
    security_headers_middleware,
};

async fn me(Extension(user): Extension<AuthUser>) -> String {
    format!("user_id={}", user.user_id)
}

fn protected_router(state: AppState) -> Router {
    Router::new()
        .route("/me", get(me))
        .layer(middleware::from_fn_with_state(state.clone(), csrf_middleware))
        .layer(middleware::from_fn_with_state(state, require_auth))
        .layer(middleware::from_fn(security_headers_middleware))
}`;

const TOTP_RATELIMIT_SNIPPET = `use metal_auth::{
    EnrollTotpResponse, FreshAuthProof, RateLimiter, TotpService, rate_limit_key,
};

async fn check_rate_limit(limiter: &RateLimiter, ip: &str) -> bool {
    let _key = rate_limit_key("login", ip);
    limiter.check_ip(ip).await.is_ok()
}

fn describe_totp(
    _service: &TotpService,
    enroll: EnrollTotpResponse,
    _proof: FreshAuthProof,
) -> String {
    enroll.otpauth_uri
}`;

const STORAGE_SNIPPET = `use std::sync::Arc;
use metal_auth::{DatabaseStore, PostgresStore};

fn build_store(pool: sqlx::PgPool) -> Arc<dyn DatabaseStore> {
    Arc::new(PostgresStore::new(pool))
}`;

export default function ApiSecurityStoragePage() {
  return (
    <div>
      <PageHeader
        kicker="Reference"
        title="API: Security & Storage"
        lede="TOTP two-factor, sliding-window rate limiting, Axum auth/CSRF/security-header middleware, OAuth types, and storage traits and backends."
      />

      <Section title="Middleware &amp; AuthUser">
        <p>
          Protect custom Axum routes with <code>require_auth</code>,{" "}
          <code>csrf_middleware</code>, and{" "}
          <code>security_headers_middleware</code>. Authenticated handlers
          extract <code>AuthUser</code> from request extensions.
        </p>
        <Code code={MIDDLEWARE_SNIPPET} lang="rust" />
        <KeyTable
          rows={[
            [
              "AuthUser",
              "Request extension populated by require_auth containing user_id, session_id, and auth source.",
            ],
            [
              "require_auth",
              "Axum middleware validating session cookies or bearer tokens and injecting AuthUser.",
            ],
            [
              "csrf_middleware",
              "Session-bound CSRF middleware verifying X-CSRF-Token on state-changing cookie requests.",
            ],
            [
              "security_headers_middleware",
              "Adds baseline security headers (CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy).",
            ],
          ]}
        />
      </Section>

      <Section title="TOTP &amp; rate limiting">
        <p>
          <code>TotpService</code> handles TOTP secret encryption, QR/otpauth
          enrollment, code verification, and backup codes.{" "}
          <code>RateLimiter</code> provides sliding-window rate limiting
          backed by a shared database store, shared across replicas, keyed
          with <code>rate_limit_key</code>. Its checks are async.
        </p>
        <Code code={TOTP_RATELIMIT_SNIPPET} lang="rust" />
        <KeyTable
          rows={[
            [
              "TotpService",
              "Encrypts TOTP secrets, verifies 6-digit codes, and validates backup codes.",
            ],
            [
              "TotpService::generate_two_factor_token(user_id, credential_hash)",
              "Async method minting a single-use challenge token bound to user_id and credential_hash.",
            ],
            [
              "EnrollTotpResponse",
              "Returned on enrollment with secret, otpauth_uri, and recovery backup codes.",
            ],
            [
              "FreshAuthProof",
              "Proof of recent password or TOTP verification required for sensitive operations.",
            ],
            [
              "RateLimiter",
              "Sliding-window rate limiter backed by a shared database store, shared across replicas, keyed by endpoint and client identifier. Constructed with a shared-state store; checks are async.",
            ],
            [
              "RateLimitRejection",
              "#[non_exhaustive] enum (Lockout(u64), Exceeded(u64), CapacityExhausted, StoreUnavailable); StoreUnavailable is HTTP 429 with no Retry-After. Match with a wildcard.",
            ],
            [
              "rate_limit_key(scope, id)",
              "Builds a normalized rate-limit bucket key from a scope and client identifier.",
            ],
          ]}
        />
      </Section>

      <Section title="OAuth">
        <p>
          OAuth 2.0 with PKCE is coordinated by <code>OAuthService</code> and{" "}
          <code>OAuthStateManager</code> across the seven built-in{" "}
          <code>OAuthProvider</code> variants.
        </p>
        <KeyTable
          rows={[
            [
              "OAuthProvider",
              "Trait implemented by Google, GitHub, Apple, Microsoft, Discord, Facebook, and X providers.",
            ],
            [
              "OAuthService::new(store, config, session_service, totp_service, shared_state_store)",
              "First argument is Arc<dyn DatabaseStore>; the 4th is Arc<TotpService>; the 5th is Arc<dyn SharedStateStore>. Coordinates auth URLs, PKCE, and callback token exchange.",
            ],
            [
              "OAuthService::with_providers(store, config, session_service, totp_service, providers, shared_state_store)",
              "Same first four arguments as new, then custom providers, then the trailing Arc<dyn SharedStateStore>. For testing with custom providers.",
            ],
            [
              "OAuthCallbackOutcome",
              "#[non_exhaustive] enum (Login, TwoFactorRequired, Linked); match with a wildcard.",
            ],
            [
              "OAuthStateManager",
              "Signs and validates short-lived OAuth state cookies and PKCE verifiers.",
            ],
          ]}
        />
      </Section>

      <Section title="Service wiring">
        <p>
          PR #195 retyped every service onto{" "}
          <code>Arc&lt;dyn DatabaseStore&gt;</code>. No constructor takes a{" "}
          <code>PgPool</code> anymore.
        </p>
        <KeyTable
          rows={[
            [
              "AuthServiceImpl::new(store, config, dispatcher)",
              "Takes Arc<dyn DatabaseStore>, Arc<AppConfig>, and Arc<EmailDispatcher>; returns Result<Self, AppError>.",
            ],
            [
              "SessionService::new(store, config)",
              "Takes Arc<dyn DatabaseStore> and Arc<Config>.",
            ],
            [
              "TotpService::new(store, config, auth_config)",
              "Takes Arc<dyn DatabaseStore>, Arc<Config>, and Arc<AppConfig>.",
            ],
            [
              "OAuthService::new(store, config, session_service, totp_service, shared_state_store)",
              "Takes Arc<dyn DatabaseStore>, Arc<Config>, Arc<SessionService>, Arc<TotpService>, and Arc<dyn SharedStateStore>; returns Result<Self, AppError>.",
            ],
            [
              "AuthServiceImpl::store()",
              "pub(crate) accessor. AuthServiceImpl::pool() was removed in #195.",
            ],
          ]}
        />
      </Section>

      <Section title="Storage traits &amp; backends">
        <p>
          <code>DatabaseStore</code> is the composite persistence trait composed
          of domain-specific sub-traits. <code>PostgresStore</code> is enabled by
          default; <code>MySqlStore</code> and <code>MongoStore</code> live
          behind non-default crate features.
        </p>
        <Code code={STORAGE_SNIPPET} lang="rust" />
        <KeyTable
          rows={[
            [
              "DatabaseStore",
              "Trait exposing accessors for UserStore, SessionStore, TokenStore, TotpStore, OAuthStore, and OutboxStore, plus shared_state_store(), backend(), begin(), and ping(). shared_state_store() is a required method with no default implementation.",
            ],
            [
              "UserStore / SessionStore / TokenStore",
              "Sub-traits for user records, hashed sessions, and verification/reset tokens.",
            ],
            [
              "TotpStore / OAuthStore / OutboxStore",
              "Sub-traits for encrypted TOTP secrets, linked OAuth accounts, and email outbox rows.",
            ],
            [
              "StoreTx",
              "Transaction handle passed across multi-step store operations.",
            ],
            [
              "PostgresStore / MySqlStore / MongoStore",
              "Backend implementations gated by postgres (default), mysql, and mongodb features.",
            ],
          ]}
        />
        <Callout variant="warning" title="Non-default backends">
          <code>MySqlStore</code> and <code>MongoStore</code> are gated behind
          non-default features. All three backends implement{" "}
          <code>DatabaseStore</code>; the pre-#195 placeholder pool for
          non-Postgres services is gone.
        </Callout>
      </Section>
    </div>
  );
}
