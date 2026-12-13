import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const AUTH_FACADE_SNIPPET = `use metal_auth::{Auth, Config};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    // Option A: load everything from process environment
    let auth = Auth::from_env().await?;

    // Option B: pass an explicit Config without reading env
    let cfg = Config::from_env()?;
    let auth_from_cfg = Auth::new(cfg).await?;

    let _router = auth.into_router();
    let _cloned = auth_from_cfg.router();
    Ok(())
}`;

const CONFIG_SNIPPET = `use metal_auth::{Config, DatabaseBackend, redact_url};

fn inspect_config(cfg: &Config) -> Result<(), metal_auth::AppError> {
    cfg.validate()?;
    let safe_url = redact_url(&cfg.database_url);
    match cfg.backend {
        DatabaseBackend::Postgres => println!("postgres: {safe_url}"),
        DatabaseBackend::Mysql => println!("mysql: {safe_url}"),
        DatabaseBackend::Mongodb => println!("mongodb: {safe_url}"),
    }
    Ok(())
}`;

const APPSTATE_BOOT_SNIPPET = `use std::sync::Arc;
use metal_auth::{AppState, Config, DatabaseStore, EmailDispatcher, PostgresStore};

fn boot_from_pool(pool: sqlx::PgPool, cfg: Config) -> Result<AppState, metal_auth::AppError> {
    AppState::new(pool, cfg)
}

fn boot_from_store(
    store: Arc<dyn DatabaseStore>,
    cfg: Config,
) -> Result<AppState, metal_auth::AppError> {
    AppState::new_with_store(store, cfg)
}

fn boot_with_dispatcher(
    pool: sqlx::PgPool,
    cfg: Config,
    dispatcher: Option<Arc<EmailDispatcher>>,
) -> Result<AppState, metal_auth::AppError> {
    let store: Arc<dyn DatabaseStore> = Arc::new(PostgresStore::new(pool));
    AppState::with_configs_dispatcher_and_store(cfg, dispatcher, store)
}`;

const ROUTES_SNIPPET = `use std::sync::Arc;
use axum::Router;
use metal_auth::{
    AppState, auth_routes, oauth_routes, session_routes, totp_routes,
};

fn mount_routes(state: AppState) -> Result<Router, metal_auth::AppError> {
    let config = Arc::new(state.config.clone());
    Ok(Router::new()
        .nest("/auth", auth_routes(state.auth_service.clone(), config)?)
        .nest("/auth/oauth", oauth_routes(state.clone()))
        .nest("/auth/sessions", session_routes(state.clone()))
        .nest("/auth/totp", totp_routes(state)?))
}`;

export default function ApiCoreConfigPage() {
  return (
    <div>
      <PageHeader
        kicker="Reference"
        title="API: Core & Config"
        lede="Crate-root entrypoints for bootstrapping Auth, validating Config and sub-configs, managing AppState, and mounting route groups."
      />

      <Section title="Auth facade">
        <p>
          <code>Auth</code> is the top-level entry point that owns the built
          Axum <code>Router</code>. Use <code>Auth::from_env()</code> to load
          configuration from the environment or <code>Auth::new(cfg)</code> when
          supplying a validated <code>Config</code> directly.
        </p>
        <Code code={AUTH_FACADE_SNIPPET} lang="rust" />
        <KeyTable
          rows={[
            [
              "Auth::from_env()",
              "Async constructor that reads Config::from_env() and builds AppState and the router.",
            ],
            [
              "Auth::new(cfg)",
              "Async constructor taking an explicit Config and a default EmailDispatcher.",
            ],
            [
              "Auth::with_email_sender(cfg, sender)",
              "Async constructor wiring a custom SharedEmailSender into the EmailDispatcher.",
            ],
            [
              "Auth::with_dispatcher(cfg, dispatcher)",
              "Async constructor accepting an explicit Arc<EmailDispatcher>.",
            ],
            [
              "Auth::from_state(state)",
              "Synchronous constructor validating state.config and building the router from an existing AppState.",
            ],
            [
              "into_router(self) / router(&self)",
              "Consumes Auth to return the Router, or clones the inner Router.",
            ],
          ]}
        />
      </Section>

      <Section title="Config &amp; DatabaseBackend">
        <p>
          <code>Config</code> aggregates database, server, session, rate-limit,
          OAuth, and TOTP settings. Call <code>cfg.validate()</code> before
          booting custom state. Use <code>redact_url</code> before logging
          connection strings so credentials are stripped.
        </p>
        <Code code={CONFIG_SNIPPET} lang="rust" />
        <KeyTable
          rows={[
            [
              "Config",
              "Root configuration struct with database_url, backend, base_url, and nested sub-configs.",
            ],
            [
              "Config::from_env()",
              "Reads runtime configuration from process environment variables (the only function that reads env).",
            ],
            [
              "Config::validate(&self)",
              "Validates database, session, rate-limit, OAuth, and TOTP invariants; returns Result<(), ConfigError>.",
            ],
            [
              "DatabaseBackend",
              "Enum selecting Postgres, Mysql, or Mongodb (gated by crate features).",
            ],
            [
              "MongoConfig",
              "MongoDB-specific database name and connection options.",
            ],
            [
              "redact_url(url: &str)",
              "Returns a URL string with embedded userinfo/password credentials redacted.",
            ],
          ]}
        />
      </Section>

      <Section title="Sub-configs">
        <p>
          Each subsystem reads its own slice of <code>Config</code>. All
          sub-configs are public at the crate root so you can construct or
          override them in code.
        </p>
        <KeyTable
          rows={[
            [
              "AppConfig",
              "Core application settings including base URL, environment mode, and security defaults.",
            ],
            [
              "SessionConfig",
              "Session TTL, cookie name/domain/SameSite/Secure flags, and idle timeout.",
            ],
            [
              "RateLimitConfig",
              "Sliding-window limits, burst sizes, and trusted proxy hop configuration.",
            ],
            [
              "OAuthConfig",
              "Global OAuth callback base, state TTL, and per-provider enablement.",
            ],
            [
              "ProviderConfig",
              "Per-provider client_id, client_secret, redirect_uri, and scopes.",
            ],
            [
              "TotpConfig",
              "TOTP issuer name, encryption key, skew window, and backup-code count.",
            ],
          ]}
        />
      </Section>

      <Section title="AppState &amp; route builders">
        <p>
          <code>AppState</code> holds the shared <code>store</code> (
          <code>Arc&lt;dyn DatabaseStore&gt;</code>), the validated{" "}
          <code>Config</code>, the private <code>auth_config</code> (read it
          with <code>auth_config()</code>), and every service instance (
          <code>auth_service</code>, <code>session_service</code>,{" "}
          <code>rate_limiter</code>, <code>oauth_service</code>,{" "}
          <code>totp_service</code>, and the optional{" "}
          <code>email_dispatcher</code>). The pre-#195 <code>pool</code> field
          is gone; call <code>store()</code> to reach the store.{" "}
          <code>AppState</code> extracts{" "}
          <code>store.shared_state_store()</code> once and passes it to both{" "}
          <code>OAuthService::new</code> and{" "}
          <code>RateLimiter::with_config</code>. Its cleanup task always
          starts when a runtime exists; the interval is floored at 60
          seconds. With no runtime it is skipped with a warning.
        </p>
        <Code code={APPSTATE_BOOT_SNIPPET} lang="rust" />
        <Code code={ROUTES_SNIPPET} lang="rust" />
        <KeyTable
          rows={[
            [
              "AppState::new(pool, config)",
              "Postgres-only constructor: wraps the PgPool in a PostgresStore and builds every service.",
            ],
            [
              "AppState::new_with_store(store, config)",
              "Backend-agnostic constructor taking an Arc<dyn DatabaseStore>; rejects a store whose backend() does not match config.backend.",
            ],
            [
              "AppState::with_dispatcher(pool, config, dispatcher)",
              "Postgres-only constructor taking a PgPool and an Arc<EmailDispatcher>.",
            ],
            [
              "AppState::with_configs_and_dispatcher(pool, config, dispatcher)",
              "Postgres-only constructor taking a PgPool and an Option<Arc<EmailDispatcher>>.",
            ],
            [
              "AppState::with_configs_dispatcher_and_store(config, dispatcher, store)",
              "Backend-agnostic three-argument constructor: Option<Arc<EmailDispatcher>> then Arc<dyn DatabaseStore>.",
            ],
            [
              "AppState::with_oauth_service(service)",
              "Replaces the built OAuthService and returns the state.",
            ],
            [
              "AppState::auth_config()",
              "Returns the private Arc<AppConfig> derived from config.auth.",
            ],
            [
              "AppState::store()",
              "Returns the shared Arc<dyn DatabaseStore>.",
            ],
            [
              "auth_routes(auth_service, config)",
              "Returns Result<Router, AppError> for signup, login, logout, email verification, and password reset. The bare router always installs a limiter built from config.rate_limit plus the service store's shared-state store, and starts its cleanup task (interval floored at 60s).",
            ],
            [
              "routes_with_state(state) / hand-built AuthHandlerState",
              "Builds a limiter when rate_limiter is absent; a hand-built state with rate_limiter: None gets one lazily in limiter(), bound to the same shared store. Every handler enforces a limiter; there is no limiter-skipped path by mount shape. General checks still no-op when rate limiting is disabled in config.",
            ],
            [
              "Invalid enabled rate-limit config",
              "Rejected at startup: an enabled window_secs below 60 (for example window_secs=0 while enabled) fails as ConfigError::InvalidValue { field: \"window_secs\" }, surfaced as AppError::Config from the router builders and lazy limiter(). Bounds apply only while enabled, so a disabled config may carry degenerate zeros and pass validation.",
            ],
            [
              "oauth_routes(state)",
              "Router for OAuth authorization redirects and callbacks.",
            ],
            [
              "session_routes(state)",
              "Router for listing, refreshing, and revoking active sessions.",
            ],
            [
              "totp_routes(state)",
              "Router for TOTP enrollment, verification, disablement, and backup codes.",
            ],
          ]}
        />
        <Callout variant="note" title="Custom routing">
          When mounting individual route groups manually, remember to apply{" "}
          <code>security_headers_middleware</code> and your CORS layer at the
          outer router level—<code>Auth::into_router()</code> does this
          automatically.
        </Callout>
      </Section>
    </div>
  );
}
