import Link from "next/link";
import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const LINK_CLASS =
  "text-orange-300 underline underline-offset-2 hover:text-orange-200 light:text-orange-700 light:hover:text-orange-800";

const SERVE_RUST = [
  {
    label: "AppState + create_router",
    lang: "rust",
    filename: "serve.rs",
    code: `use std::{net::SocketAddr, sync::Arc};
use metal_auth::{
    AppState, Config, DatabaseStore,
    handler::create_router,
};

async fn serve(
    store: Arc<dyn DatabaseStore>,
) -> Result<(), Box<dyn std::error::Error>> {
    let cfg = Config::from_env()?;
    cfg.validate()?;

    let state = AppState::new_with_store(store, cfg)?;
    let app = create_router(state)?;

    let listener = tokio::net::TcpListener::bind(("0.0.0.0", 3000)).await?;
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await?;
    Ok(())
}`,
  },
  {
    label: "Auth facade",
    lang: "rust",
    filename: "serve.rs",
    code: `use metal_auth::Auth;

async fn serve() -> Result<(), Box<dyn std::error::Error>> {
    let auth = Auth::from_env().await?;
    let app = auth.into_router();

    let listener = tokio::net::TcpListener::bind(("0.0.0.0", 3000)).await?;
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .await?;
    Ok(())
}`,
  },
];

const POOL_OPTIONS_CODE = `use metal_auth::db::{
    DEFAULT_ACQUIRE_TIMEOUT, DEFAULT_IDLE_TIMEOUT, DEFAULT_INITIAL_BACKOFF,
    DEFAULT_MAX_LIFETIME, DEFAULT_MAX_RETRIES, DbPoolOptions,
};

fn default_pool_options() -> DbPoolOptions {
    DbPoolOptions {
        max_connections: 25,
        min_connections: 2,
        acquire_timeout: DEFAULT_ACQUIRE_TIMEOUT,
        idle_timeout: Some(DEFAULT_IDLE_TIMEOUT),
        max_lifetime: Some(DEFAULT_MAX_LIFETIME),
        max_retries: DEFAULT_MAX_RETRIES,
        initial_backoff: DEFAULT_INITIAL_BACKOFF,
    }
}`;

const BACKEND_BUILD_SH = `# Configuration comes from the environment; no .env file is loaded.
export DATABASE_URL="postgres://postgres:postgres@localhost:5432/metal_auth"
export BASE_URL="http://127.0.0.1:3000"
export TOTP_ENCRYPTION_KEY="$(openssl rand -hex 32)"
export ALLOWED_ORIGINS="https://app.example.com"

# One backend feature per build. Postgres is the default.
cargo build --release
cargo build --release --no-default-features --features mysql
cargo build --release --no-default-features --features mongodb`;

const DOCKER_SH = `# Illustrative only: there is no official image. Replace metal-auth:local
# with the image you build from this crate.
docker run --rm -p 3000:3000 \\
  -e DATABASE_URL="postgres://postgres:postgres@db:5432/metal_auth" \\
  -e BASE_URL="https://auth.example.com" \\
  -e TOTP_ENCRYPTION_KEY \\
  -e ALLOWED_ORIGINS="https://app.example.com" \\
  metal-auth:local`;

const CLIENT_COOKIES_TSX = `const AUTH_URL = process.env.NEXT_PUBLIC_AUTH_URL ?? "http://localhost:3000";

function csrfToken(): string {
  const prefix = "csrf_token=";
  const entry = document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(prefix));
  return entry ? decodeURIComponent(entry.slice(prefix.length)) : "";
}

export async function login(email: string, password: string): Promise<Response> {
  return fetch(AUTH_URL + "/auth/login", {
    method: "POST",
    credentials: "include", // required for the session cookie
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
}

export async function refreshSession(): Promise<Response> {
  return fetch(AUTH_URL + "/auth/session/refresh", {
    method: "POST",
    credentials: "include",
    headers: { "X-CSRF-Token": csrfToken() }, // must be preflight-allowed
  });
}`;

export default function InfrastructurePage() {
  return (
    <div>
      <PageHeader
        kicker="Databases"
        title="Infrastructure"
        lede="Deployment topology, serving the router, connection pooling, backend feature flags, and client cookie setup."
      />

      <Section title="Deployment topology">
        <p>
          A deployment is one Axum server plus the database and the outbox
          worker. <code>create_router(state)</code> builds the HTTP router,
          nesting the auth routes at <code>/auth</code> and the OAuth routes
          again at <code>/api/auth</code>.
        </p>
        <KeyTable
          rows={[
            [
              "Axum server",
              "Serves create_router(state). Auth::from_state(state)?.into_router() is the facade equivalent.",
            ],
            [
              "Database backend",
              "Chosen by the DATABASE_URL scheme or DATABASE_BACKEND. The matching Cargo feature must be compiled in.",
            ],
            [
              "Outbox worker",
              "Runs on every backend. Without an email sender it performs maintenance only.",
            ],
            [
              "Migrations",
              "Postgres: migrations/. MySQL: migrations/mysql/. MongoDB: ensure_indexes at startup.",
            ],
          ]}
        />
        <p>
          Backend pages:{" "}
          <Link href="/docs/postgresql" className={LINK_CLASS}>
            PostgreSQL
          </Link>
          ,{" "}
          <Link href="/docs/mysql" className={LINK_CLASS}>
            MySQL
          </Link>
          ,{" "}
          <Link href="/docs/mongodb" className={LINK_CLASS}>
            MongoDB
          </Link>
          . Store traits are on{" "}
          <Link href="/docs/storage-overview" className={LINK_CLASS}>
            Storage overview
          </Link>
          .
        </p>
      </Section>

      <Section title="Serving the router">
        <p>
          Keep the listener in front of the router and pass{" "}
          <code>into_make_service_with_connect_info::&lt;SocketAddr&gt;()</code>.
          Without connect info the server cannot see the socket peer, so client
          IPs collapse to <code>127.0.0.1</code> and every caller shares one
          rate-limit and audit bucket.
        </p>
        <Code tabs={SERVE_RUST} />
        <Callout variant="note" title="Two entry points">
          <code>create_router(state)</code> is the low-level builder.{" "}
          <code>Auth::from_env().await?.into_router()</code> reads the
          environment, builds the state, and returns the same router. Both need
          at least one database feature (<code>postgres</code>,{" "}
          <code>mysql</code>, or <code>mongodb</code>). See{" "}
          <Link href="/docs/api-core-config" className={LINK_CLASS}>
            API: Core &amp; Config
          </Link>{" "}
          for <code>AppState</code> constructors.
        </Callout>
      </Section>

      <Section title="Connection pool">
        <p>
          <code>DbPoolOptions</code> configures SQL connection pooling and
          transient-failure retries in <code>metal_auth::db</code>.{" "}
          <code>DbPoolOptions::from(&amp;cfg)</code> inherits{" "}
          <code>max_connections</code> and <code>min_connections</code> from{" "}
          <code>Config</code> and uses the crate defaults for timeouts and
          retries.
        </p>
        <Callout variant="warning" title="Feature gate">
          <code>DbPoolOptions</code> and the <code>DEFAULT_*</code> pool
          constants are available only with the <code>postgres</code> or{" "}
          <code>mysql</code> Cargo feature. <code>init_pool</code> needs{" "}
          <code>postgres</code>; <code>init_mysql_pool</code> needs{" "}
          <code>mysql</code>.
        </Callout>
        <KeyTable
          rows={[
            ["max_connections", "25 (must be > 0)"],
            ["min_connections", "2"],
            ["DEFAULT_ACQUIRE_TIMEOUT", "5s"],
            ["DEFAULT_IDLE_TIMEOUT", "600s"],
            ["DEFAULT_MAX_LIFETIME", "1800s"],
            ["DEFAULT_MAX_RETRIES", "2"],
            ["DEFAULT_INITIAL_BACKOFF", "50ms"],
          ]}
        />
        <Code code={POOL_OPTIONS_CODE} lang="rust" />
      </Section>

      <Section title="Backend feature flags">
        <p>
          The crate defaults to Postgres. Enable the feature for the backend
          you deploy; <code>test-utils</code> adds test helpers and is not a
          backend.
        </p>
        <KeyTable
          rows={[
            ["default = [\"postgres\"]", "Same as building with postgres only."],
            ["postgres", "Enables sqlx/postgres and the Postgres store."],
            ["mysql", "Enables sqlx/mysql and the MySQL store."],
            ["mongodb", "Enables the MongoDB driver and the Mongo store."],
            ["test-utils", "Test helpers; never enable in production."],
          ]}
        />
        <Code code={BACKEND_BUILD_SH} lang="sh" />
        <Code code={DOCKER_SH} lang="sh" />
        <p>
          A container must expose the port set by <code>PORT</code> (3000 by
          default). See{" "}
          <Link href="/docs/quickstart" className={LINK_CLASS}>
            Quickstart
          </Link>{" "}
          for a first run.
        </p>
      </Section>

      <Section title="Client cookies and CORS">
        <p>
          Cookies are host-only by default. That works for a same-origin front
          end with the default <code>SameSite=Lax</code>. Cross-site requests
          need <code>SameSite=None</code> plus <code>Secure</code>, and the
          exact frontend origin must be listed in{" "}
          <code>ALLOWED_ORIGINS</code> with credentials enabled. An empty origin
          list denies cross-origin requests; <code>*</code> entries are
          filtered out. A subdomain split needs{" "}
          <code>SESSION_COOKIE_DOMAIN</code> (for example{" "}
          <code>.example.com</code>) so the frontend can read the non-HttpOnly{" "}
          <code>csrf_token</code> cookie, and <code>X-CSRF-Token</code> must be
          preflight-allowed in <code>ALLOWED_HEADERS</code>.
        </p>
        <Code code={CLIENT_COOKIES_TSX} lang="tsx" />
        <Callout variant="security" title="Never widen the origin list to *">
          <code>*</code> is dropped, and credentialed CORS cannot use a
          wildcard. List exact origins, and keep{" "}
          <code>SESSION_COOKIE_SECURE=true</code> outside local development.
        </Callout>
        <p>
          Request throttling is covered on{" "}
          <Link href="/docs/rate-limiting" className={LINK_CLASS}>
            Rate limiting
          </Link>
          . Cookie hardening is on{" "}
          <Link href="/docs/security-baseline" className={LINK_CLASS}>
            Security baseline
          </Link>
          .
        </p>
      </Section>
    </div>
  );
}
