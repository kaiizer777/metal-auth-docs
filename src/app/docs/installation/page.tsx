import Link from "next/link";
import { Code, KeyTable, PageHeader, Section } from "@/components";

const CARGO_TOML_DEFAULT = `[package]
name = "my-app"
version = "0.1.0"
edition = "2024"
rust-version = "1.94"

[dependencies]
metal-auth = "0.3.0"
axum = "0.8"
tokio = { version = "1", features = ["macros", "rt-multi-thread"] }`;

const CARGO_TOML_FEATURES = `# MySQL backend (drops the default postgres feature)
metal-auth = { version = "0.3.0", default-features = false, features = ["mysql"] }

# MongoDB backend
metal-auth = { version = "0.3.0", default-features = false, features = ["mongodb"] }

# Local checkout + test helpers
metal-auth = { path = "../metal-auth", features = ["test-utils"] }`;

const CONFIG_CHECK_RS = `use metal_auth::Config;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let cfg = Config::from_env()?;
    cfg.validate()?;

    println!("config ok");
    Ok(())
}`;

const AUTH_FETCH_TSX = `const AUTH_URL =
  process.env.NEXT_PUBLIC_AUTH_URL || "http://127.0.0.1:3000";

export interface AuthError {
  code: string;
  message: string;
}

export async function authFetch<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const res = await fetch(\`\${AUTH_URL}\${path}\`, {
    ...init,
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init.headers },
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as AuthError | null;
    throw body ?? { code: \`HTTP_\${res.status}\`, message: res.statusText };
  }

  return res.json() as Promise<T>;
}`;

export default function Installation() {
  return (
    <div>
      <PageHeader
        kicker="Getting Started"
        title="Installation"
        lede="Add metal-auth to your Rust crate, pick a database feature flag, and verify your toolchain."
      />
      <Section title="Toolchain requirements">
        <p>
          <code>metal-auth</code> targets Rust edition <code>2024</code> and
          requires <code>rust-version = &quot;1.94&quot;</code> or newer.
          Check your installed compiler with <code>rustc --version</code>{" "}
          before adding the dependency.
        </p>
      </Section>
      <Section title="Cargo dependency">
        <p>
          <code>metal-auth</code> is published on crates.io as{" "}
          <code>0.3.0</code>, so add it from the registry in{" "}
          <code>Cargo.toml</code>. Pair it with{" "}
          <code>axum = &quot;0.8&quot;</code> and <code>tokio</code> with{" "}
          <code>macros</code> and <code>rt-multi-thread</code> enabled.
          Upgrading from <code>0.2.0</code>? See the{" "}
          <Link
            href="/docs/changelog#upgrading-from-v0-2-0"
            className="text-[var(--text-primary)] underline decoration-[var(--accent-line)] underline-offset-4 transition-colors hover:text-[var(--accent)] hover:decoration-[var(--accent)]"
          >
            v0.3.0 upgrade checklist
          </Link>
          .
        </p>
        <Code code={CARGO_TOML_DEFAULT} lang="toml" />
      </Section>
      <Section title="Feature flags">
        <p>
          PostgreSQL is enabled by default via{" "}
          <code>default = [&quot;postgres&quot;]</code>. To use another backend
          or enable test helpers, configure feature flags explicitly and turn
          the default feature off.
        </p>
        <KeyTable
          rows={[
            [
              "postgres",
              "Default feature. Enables PostgreSQL support via sqlx/postgres.",
            ],
            ["mysql", "Enables the MySQL adapter via sqlx/mysql."],
            ["mongodb", "Enables the MongoDB adapter via the mongodb and bson drivers."],
            [
              "test-utils",
              "Exposes test helpers for integration suites.",
            ],
          ]}
        />
        <Code code={CARGO_TOML_FEATURES} lang="toml" />
      </Section>
      <Section title="Database migrations">
        <p>
          Each SQL backend ships its own migrations. Connecting through the
          matching pool initializer runs them for you:
        </p>
        <ul className="list-disc space-y-2 pl-5">
          <li>
            <strong>Postgres</strong> uses <code>migrations/</code>, applied by{" "}
            <code>db::init_pool</code>. The shared-state migration{" "}
            <code>20240101000009_create_shared_state.sql</code> creates{" "}
            <code>rate_limit_windows</code> (<code>attempts</code> JSONB) and{" "}
            <code>consumed_oauth_states</code> (<code>token_hash</code> BYTEA
            primary key, 32-byte check).
          </li>
          <li>
            <strong>MySQL</strong> uses <code>migrations/mysql/</code>, applied
            by <code>db::init_mysql_pool</code>. The shared-state migration{" "}
            <code>migrations/mysql/20240101000006_create_shared_state.sql</code>{" "}
            creates the same two tables with JSON <code>attempts</code> and{" "}
            <code>token_hash</code> VARBINARY(32).
          </li>
          <li>
            <strong>MongoDB</strong> has no SQL migrations.{" "}
            <code>db::mongo::init_mongo_store</code> pings the deployment and
            ensures the required indexes at connect time. Shared state adds
            the <code>rate_limit_windows</code>,{" "}
            <code>rate_limit_capacity</code>, and{" "}
            <code>consumed_oauth_states</code> collections.
          </li>
        </ul>
      </Section>
      <Section title="Verify the config loads">
        <p>
          Once the dependency is in place, confirm the environment parses and
          validates before wiring your server:
        </p>
        <Code code={CONFIG_CHECK_RS} lang="rust" />
      </Section>
      <Section title="Connect a React client">
        <p>
          There is no React package to install. The client talks to the HTTP
          API directly, so point it at your server with{" "}
          <code>NEXT_PUBLIC_AUTH_URL</code> and call it with a credentialed
          fetch helper.
        </p>
        <Code code={AUTH_FETCH_TSX} lang="tsx" />
        <p>
          State-changing requests also need an <code>X-CSRF-Token</code>{" "}
          header copied from the <code>csrf_token</code> cookie; the Quickstart
          client shows that wiring.
        </p>
        <p>
          Browser calls are cross-origin, so add the frontend origin to{" "}
          <code>ALLOWED_ORIGINS</code> on the server. If the frontend and API
          live on different sites, cookies only flow with{" "}
          <code>SESSION_COOKIE_SAME_SITE=None</code>, which in turn requires{" "}
          <code>SESSION_COOKIE_SECURE=true</code> (the default) over HTTPS.
        </p>
      </Section>
    </div>
  );
}
