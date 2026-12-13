import { KeyTable, PageHeader, Section } from "@/components";

export default function Changelog() {
  return (
    <div>
      <PageHeader
        kicker="Getting Started"
        title="Changelog"
        lede="Notable changes in metal-auth tracked from CHANGELOG.md."
      />
      <Section title="Unreleased — Changed">
        <KeyTable
          rows={[
            [
              "OAuth initiation returns authorize_url JSON (PR #210, 2026-12-13)",
              "POST /oauth/{provider} and POST /oauth/{provider}/link/initiate now return 200 {\"authorize_url\": ...} JSON when the request wants JSON (Accept: application/json, with multi-field Accept headers supported and checked field-by-field, or x-auth-type: bearer); the same oauth_state cookie is set, CSRF/state/session validation is unchanged, and non-JSON requests still receive the 302 redirect to the provider.",
            ],
            [
              "Breaking: OAuth 2FA challenge cookie handoff",
              "Browser OAuth logins requiring 2FA now answer 302 to the sanitized destination with the challenge in a short-lived HttpOnly totp_challenge cookie; the token never appears in Location, query, or fragment, while bearer and JSON clients keep the 200 JSON challenge body and receive no cookie.",
            ],
            [
              "Breaking: single-live TOTP challenges (PR #207)",
              "Minting a new challenge revokes the user's prior challenges in the same transaction, and the enrolment-confirmation code is burned on success so it cannot be replayed at login. StoreTx::is_transactional() is a new required method, breaking custom StoreTx implementations.",
            ],
            [
              "Breaking: fresh proof for TOTP enrolment and OAuth unlink (PR #201)",
              "POST /auth/totp/enroll now requires the account password (a totp_code sent to enrolment is a VALIDATION_ERROR before any budget is spent), and POST /auth/oauth/{provider}/unlink takes the same fresh-proof body as DELETE /auth/totp: exactly one of password or totp_code. An OAuth-only account (no usable password, no TOTP factor) can neither enrol TOTP nor unlink a provider; this is a known capability regression of the proof-only contract.",
            ],
            [
              "Breaking: OAuth initiation is POST-only (PR #198)",
              "GET /oauth/{provider} and GET /oauth/{provider}/link are removed: login initiation is POST /oauth/{provider} (public, session-bound CSRF), link initiation is POST /oauth/{provider}/link/initiate (authenticated, session-bound CSRF), and POST /oauth/{provider}/link still completes linking. On callback, a live session for a different user is rejected by the session-conflict guard and the minted session is discarded.",
            ],
            [
              "Breaking: bare auth router always rate-limits (PR #197)",
              "handler::auth::routes(service, config) now installs a rate limiter built from config.rate_limit and the service store's shared-state store, so the bare router always rate-limits. AuthServiceImpl::logout now revokes the session row via SessionService::revoke_by_hash.",
            ],
            [
              "Breaking: shared database store for rate limits and OAuth state (PR #196)",
              "Rate limits and OAuth state single-use are now backed by a shared database store (SharedStateStore) shared across replicas: the rate limiter is async, store failures surface as RateLimitRejection::StoreUnavailable (429 with no Retry-After), and the shared-state migration adds rate_limit_windows and consumed_oauth_states. The dashmap dependency is removed, and custom DatabaseStore implementations break because shared_state_store() is a new required method.",
            ],
            [
              "Breaking: services hold a DatabaseStore",
              "Services are retyped onto Arc<dyn DatabaseStore> instead of a Postgres pool. AppState.pool is removed (read AppState::store() instead), and AppState::with_configs_dispatcher_and_store now takes (config, dispatcher, store).",
            ],
            [
              "Breaking: store trait additions",
              "Guarded store methods were added: UserStore::get_password_hash_locked, SessionStore::get_session_locked, the TOTP locked/guarded methods, and StoreTx::lock_totp_user / StoreTx::now - breaking for custom stores. Mongo-only sqlx error conversions were removed.",
            ],
            [
              "No route or config change from the store retype",
              "This retype changed no route, Config field, environment variable, JSON shape, or migration.",
            ],
            [
              "Breaking: #[non_exhaustive] & 2FA surface",
              "OAuthCallbackOutcome gains TwoFactorRequired { challenge_token, clear_cookie_header }; RateLimitRejection::Exceeded carries remaining seconds Exceeded(u64); ErrorCode/AppError carry TOTP codes. ErrorCode, AppError, RateLimitRejection, and OAuthCallbackOutcome are now #[non_exhaustive] (add a wildcard arm to exhaustive matches).",
            ],
            [
              "Breaking: OAuthService constructors",
              "OAuthService::new, OAuthService::with_providers, and OAuthService::new_with_manager now require Arc<TotpService> to gate session issuance on enabled second factors.",
            ],
            [
              "Breaking: ASYNC_EMAIL_DISPATCH=false rejected",
              "Config::validate rejects ASYNC_EMAIL_DISPATCH=false at boot; email delivery is always detached. Unset ASYNC_EMAIL_DISPATCH or set it to true.",
            ],
            [
              "Breaking: EmailDispatcher::new",
              "EmailDispatcher::new no longer takes a dispatch-mode flag and always delivers on a detached task. Inline blocking dispatch moved to EmailDispatcher::new_blocking (test-utils feature only).",
            ],
            [
              "Breaking: OAuthService::link_account removed",
              "Replaced by OAuthService::link_account_identity, taking provider slug, authorization code, state, and state cookie header explicitly.",
            ],
            [
              "Breaking: create_provider re-export removed",
              "metal_auth::oauth::create_provider is removed; use metal_auth::oauth::provider::create_provider.",
            ],
            [
              "Breaking: OAuth link/unlink handlers",
              "handler::oauth::link_account and handler::oauth::unlink_account now return Response instead of Result<_, AppError> so failed calls clear the provider-scoped oauth_state cookie.",
            ],
            [
              "Breaking: Keyless TOTP router failure",
              "create_router, routes_with_app_state, routes_with_state, and totp::routes / totp_routes reject keyless configurations at startup and return Result<Router, AppError>.",
            ],
            [
              "Breaking: OAuth 2FA browser redirect",
              "OAuthCallbackOutcome::TwoFactorRequired carries the saved destination; browser OAuth logins requiring 2FA answer 302 to the sanitized destination with the challenge in a short-lived HttpOnly totp_challenge cookie (the token never appears in Location, query, or fragment), while bearer and JSON clients keep the unchanged 200 JSON challenge body.",
            ],
            [
              "Breaking: TotpService::generate_two_factor_token",
              "Takes credential_hash to bind challenges to the authorizing credential. Migration deletes in-flight challenge rows before adding credential_hash TEXT NOT NULL.",
            ],
            [
              "Breaking: Config as sole settings source",
              "Config gains auth: AppConfig and trust_proxy_hops: u8; MAX_CONNECTIONS and TRUST_PROXY_HOPS are read by Config::from_env.",
            ],
            [
              "Breaking: No .env loading",
              "Config::from_env reads process environment only; AppConfig::from_env is removed; Auth::from_env is the single env-based Auth constructor (dotenvy is dev-dependency only).",
            ],
            [
              "Breaking: Auth & AppState constructors",
              "Auth::with_optional_email_sender, Auth::with_config_and_sender, AppState::with_auth_config, AppState::with_auth_service, and AppState::with_email_dispatcher are removed; remaining constructors no longer take Arc<AppConfig>.",
            ],
            [
              "Breaking: PeerAddr & proxy trust",
              "Handlers take PeerAddr; X-Real-IP is no longer read; forwarded headers are honoured only at N = Config::trust_proxy_hops from the right.",
            ],
            [
              "Breaking: MongoStore & tx 5s budget",
              "Store ops on MongoStore and inside open transactions return within 5s with DatabaseUnavailable while the driver future completes on its own task.",
            ],
            [
              "Named weakening mode",
              "Config::auth.require_email_verification = false is documented as a named weakening mode allowing unverified accounts to log in.",
            ],
            [
              "Detached mailer delivery",
              "Signup and password-reset responses no longer wait for the mailer, and delivery survives client disconnect.",
            ],
          ]}
        />
      </Section>
      <Section title="Unreleased — Fixed">
        <KeyTable
          rows={[
            [
              "OAuth link callback",
              "A link callback whose initiating user no longer exists now returns 403 instead of 500.",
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
              "Test outbox isolation",
              "The test outbox worker no longer leaks rows into the shared test schema.",
            ],
            [
              "Log-capture tests",
              "Log-capture tests no longer depend on process-global callsite interest state.",
            ],
            [
              "Bounded failure-injection cleanup",
              "Failure-injection cleanup is bounded so a stalled connect fails instead of hanging the suite.",
            ],
            [
              "2FA concurrency tests",
              "Two-factor concurrency tests fail with a clear message instead of hanging and prove lock ordering from pg_locks.",
            ],
          ]}
        />
      </Section>
    </div>
  );
}
