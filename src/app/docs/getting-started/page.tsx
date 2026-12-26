import { Code, KeyTable, PageHeader, Section } from "@/components";

const ENV_CODE = `DATABASE_URL=postgres://<user>:<password>@localhost:5432/<database>
BASE_URL=https://<your-app-host>
TOTP_ENCRYPTION_KEY=<64 hex chars>

# Backend selector: postgres (default), mysql, or mongodb
DATABASE_BACKEND=postgres
# MongoDB only
MONGO_DATABASE_NAME=<database>`;

const POSTGRES_RS = `use metal_auth::{AppState, Auth, Config, db};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let cfg = Config::from_env()?;
    cfg.validate()?;

    // Runs migrations/ from the crate root.
    let pool = db::init_pool(&cfg).await?;
    let state = AppState::new(pool, cfg)?; // Postgres-only constructor
    let auth = Auth::from_state(state)?;

    // Mount and serve with connect-info so rate limiting sees the client IP.
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3000").await?;
    axum::serve(
        listener,
        auth.into_router()
            .into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .await?;

    Ok(())
}`;

const MYSQL_RS = `use std::sync::Arc;
use metal_auth::{AppState, Auth, Config, DatabaseStore, MySqlStore, db};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let cfg = Config::from_env()?;
    cfg.validate()?;

    // Runs migrations/mysql/ from the crate root.
    let pool = db::init_mysql_pool(&cfg).await?;
    let store: Arc<dyn DatabaseStore> = Arc::new(MySqlStore::new(pool));
    let state = AppState::new_with_store(store, cfg)?;
    let auth = Auth::from_state(state)?;

    // Mount and serve with connect-info so rate limiting sees the client IP.
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3000").await?;
    axum::serve(
        listener,
        auth.into_router()
            .into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .await?;

    Ok(())
}`;

const MONGO_RS = `use std::sync::Arc;
use metal_auth::{AppState, Auth, Config, DatabaseStore};

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let cfg = Config::from_env()?;
    cfg.validate()?;

    // Pings the deployment and ensures the required indexes.
    let store: Arc<dyn DatabaseStore> =
        Arc::new(metal_auth::db::mongo::init_mongo_store(&cfg).await?);
    let state = AppState::new_with_store(store, cfg)?;
    let auth = Auth::from_state(state)?;

    // Mount and serve with connect-info so rate limiting sees the client IP.
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3000").await?;
    axum::serve(
        listener,
        auth.into_router()
            .into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .await?;

    Ok(())
}`;

const PROJECT_SETUP = `npx create-next-app@latest my-app --typescript

# .env.local
NEXT_PUBLIC_AUTH_URL=http://127.0.0.1:3000`;

const AUTH_PROVIDER_TSX = `import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type { ReactNode } from "react";

const AUTH_URL =
  process.env.NEXT_PUBLIC_AUTH_URL || "http://127.0.0.1:3000";

// Wire shape of GET /auth/session/me
export interface SessionInfo {
  session_id: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
  session_type: string;
}

interface AuthContextValue {
  session: SessionInfo | null;
  loading: boolean;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(\`\${AUTH_URL}/auth/session/me\`, {
        credentials: "include",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          code: string;
          message: string;
        } | null;
        throw new Error(
          body
            ? \`\${body.code}: \${body.message}\`
            : \`HTTP \${res.status}\`,
        );
      }
      setSession((await res.json()) as SessionInfo);
    } catch (error) {
      console.error("session refresh failed", error);
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <AuthContext.Provider value={{ session, loading, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}`;

const READING_ORDER = [
  "installation",
  "getting-started",
  "quickstart",
  "configuration",
  "core-auth",
  "sessions",
  "security",
  "middleware",
  "auth-flows",
];

export default function GettingStarted() {
  return (
    <div>
      <PageHeader
        kicker="Getting Started"
        title="Getting started"
        lede="What metal-auth is, how this reference is organized, and where to go first."
      />
      <Section title="What metal-auth is">
        <p>
          metal-auth is a Rust authentication library built on Axum and SQLx.
          It covers email and password auth with Argon2id hashing and
          anti-enumeration safeguards, sessions with 32-byte CSPRNG ids hashed
          with SHA-256 over cookie and bearer transports, and typed errors
          through <code>ErrorCode</code> and <code>ErrorResponse</code>.
        </p>
        <p>
          The security baseline is session-bound CSRF, security headers, and
          sliding-window rate limiting backed by a shared database store,
          shared across replicas. For sign-in options it
          supports seven OAuth providers — Google, GitHub, Apple, Microsoft,
          Discord, Facebook, and X — each enabled by configuration and using
          PKCE, plus TOTP two-factor with enroll, verify, and backup codes.
        </p>
      </Section>
      <Section title="Map">
        <KeyTable
          rows={[
            [
              "Core auth",
              "Signup, login, email verification, and password reset, with Argon2id password hashing and anti-enumeration safeguards.",
            ],
            [
              "Sessions",
              "Cookie and bearer transports; SHA-256-hashed session ids, with rotation and revocation.",
            ],
            [
              "Security baseline",
              "Session-bound CSRF, sliding-window rate limiting backed by a shared database store, shared across replicas, and security headers.",
            ],
            [
              "OAuth / TOTP",
              "Google, GitHub, Apple, Microsoft, Discord, Facebook, and X — seven providers, each opt-in by configuration, with PKCE; TOTP enroll, verify, and backup codes.",
            ],
            [
              "Database",
              "PostgreSQL is the default feature. MySQL and MongoDB are fully store-backed adapters behind non-default features: construct them with AppState::new_with_store and their own store.",
            ],
            [
              "Errors / Testing",
              "Typed ErrorCode and ErrorResponse values; integration suites under tests/.",
            ],
          ]}
        />
      </Section>
      <Section title="Environment">
        <p>
          Every setting is read from the process environment by{" "}
          <code>Config::from_env()</code>.{" "}
          <code>DATABASE_URL</code>, <code>BASE_URL</code>, and a 64-hex{" "}
          <code>TOTP_ENCRYPTION_KEY</code> are required to boot;{" "}
          <code>DATABASE_BACKEND</code> selects the store and defaults to
          Postgres.
        </p>
        <Code code={ENV_CODE} lang="sh" />
      </Section>
      <Section title="Choose a backend">
        <p>
          Validate the config first, then build the store, the{" "}
          <code>AppState</code>, and the router. Postgres uses{" "}
          <code>AppState::new(pool, cfg)</code>; MySQL and Mongo use{" "}
          <code>AppState::new_with_store(store, cfg)</code>. Either way,{" "}
          <code>Auth::from_state(state)</code> mounts the router and{" "}
          <code>axum::serve</code> starts it. <code>create_router(state)</code>{" "}
          is the same mount if you are building the router yourself.
        </p>
        <Code
          syncKey="getting-started-backend"
          tabs={[
            {
              label: "Postgres",
              lang: "rust",
              filename: "main.rs",
              code: POSTGRES_RS,
            },
            {
              label: "MySQL",
              lang: "rust",
              filename: "main.rs",
              code: MYSQL_RS,
            },
            {
              label: "MongoDB",
              lang: "rust",
              filename: "main.rs",
              code: MONGO_RS,
            },
          ]}
        />
      </Section>
      <Section title="React client">
        <p>
          There is no React package to install. Create a Next.js app, point it
          at the API with <code>NEXT_PUBLIC_AUTH_URL</code>, and wrap the tree in
          a provider that tracks the current session.
        </p>
        <Code code={PROJECT_SETUP} lang="sh" />
        <p>
          The provider calls <code>GET /auth/session/me</code> with cookies
          included and stores the typed response. An unauthenticated request
          returns <code>401</code> with the usual envelope, so{" "}
          <code>session</code> stays <code>null</code> until the user logs in.
        </p>
        <Code code={AUTH_PROVIDER_TSX} lang="tsx" />
      </Section>
      <Section title="Reading order">
        <div className="overflow-hidden rounded-lg border border-zinc-800 border-t-white/10 bg-gradient-to-b from-zinc-900/90 to-zinc-950/90 px-3.5 py-3 shadow-[0_2px_8px_rgba(0,0,0,0.35)] light:border-[#d8d2c7] light:from-[#ece8e0] light:to-[#e7e2d9] light:shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
          <p className="mb-2 font-mono text-[11px] leading-[1.5] text-zinc-500 light:text-zinc-600">
            # Suggested path through these docs
          </p>
          <div className="flex flex-nowrap items-center justify-between gap-1 overflow-x-auto whitespace-nowrap font-mono text-[11px] leading-[1.5] text-zinc-200 light:text-zinc-800">
            {READING_ORDER.map((item, index) => (
              <span key={item} className="inline-flex shrink-0 items-center gap-1">
                {index > 0 && (
                  <span aria-hidden="true" className="text-zinc-500 light:text-zinc-400">
                    →
                  </span>
                )}
                <span className="rounded border border-white/[0.08] bg-white/[0.04] px-1.5 py-0.5 text-zinc-200 light:border-[#d1cabd] light:bg-[#f6f4ef] light:text-zinc-800 light:shadow-[0_1px_1px_rgba(28,25,23,0.04)]">
                  {item}
                </span>
              </span>
            ))}
          </div>
        </div>
      </Section>
      <Section title="Where detail lives">
        <p>
          Quickstart runs the first integration end to end; configuration
          covers every <code>Config</code> knob and environment variable;
          core-auth, sessions, security, and middleware own the flows and
          guards; database coverage compares the store backends and their
          limits. This page orients only and duplicates none of them.
        </p>
      </Section>
    </div>
  );
}
