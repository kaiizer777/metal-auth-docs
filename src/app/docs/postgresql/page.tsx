import { Code, KeyTable, PageHeader, Section } from "@/components";

const POOL_INIT_CODE = `use std::time::Duration;
use metal_auth::config::Config;
use metal_auth::db::{DbPoolOptions, PostgresStore, init_pool, init_pool_with_options};

async fn connect_from_config(cfg: &Config) -> Result<PostgresStore, metal_auth::error::AppError> {
    let pool = init_pool(cfg).await?;
    Ok(PostgresStore::new(pool))
}

async fn connect_postgres(database_url: &str) -> Result<PostgresStore, metal_auth::error::AppError> {
    let options = DbPoolOptions {
        max_connections: 25,
        min_connections: 2,
        acquire_timeout: Duration::from_secs(5),
        ..Default::default()
    };
    let pool = init_pool_with_options(database_url, options).await?;
    Ok(PostgresStore::new(pool))
}`;

export default function PostgresqlPage() {
  return (
    <div>
      <PageHeader
        kicker="Databases"
        title="PostgreSQL"
        lede="Default storage backend using sqlx::PgPool, PostgresStore, and embedded migrations."
      />
      <Section title="Feature flag">
        <p>
          PostgreSQL is enabled by default via the <code>postgres</code>{" "}
          feature in <code>Cargo.toml</code>. No extra feature flags are
          required when adding <code>metal-auth</code> to your project.
        </p>
      </Section>
      <Section title="Pool initialization">
        <p>
          Use <code>init_pool(&amp;cfg)</code> to build a{" "}
          <code>sqlx::PgPool</code> from <code>Config</code>, or{" "}
          <code>init_pool_with_options(database_url, options)</code> for
          explicit <code>DbPoolOptions</code>. Both functions validate that{" "}
          <code>max_connections &gt; 0</code>, retry transient connection
          failures with exponential backoff, and run embedded{" "}
          <code>sqlx::migrate!</code> migrations before returning.
        </p>
        <Code code={POOL_INIT_CODE} lang="rust" />
      </Section>
      <Section title="PostgresStore">
        <p>
          <code>PostgresStore</code> wraps a <code>PgPool</code> and implements{" "}
          <code>DatabaseStore</code> along with all six domain sub-stores.
          Calling <code>PostgresStore::new(pool)</code> wraps an existing pool
          without running migrations; use <code>store.pool()</code> to access
          the underlying <code>&amp;PgPool</code>.
        </p>
        <KeyTable
          rows={[
            ["PostgresStore::new(pool)", "Wraps an existing PgPool without running migrations."],
            ["PostgresStore::pool(&self)", "Returns a reference to the underlying &PgPool."],
            ["init_pool(&cfg)", "Initializes PgPool from Config and runs embedded migrations."],
            ["init_pool_with_options(url, opts)", "Initializes PgPool with custom DbPoolOptions and retry/backoff."],
          ]}
        />
      </Section>
      <Section title="Migrations">
        <p>
          The shared-state migration{" "}
          <code>20240101000009_create_shared_state.sql</code> creates{" "}
          <code>rate_limit_windows</code> (<code>key</code> VARCHAR(512)
          primary key, <code>attempts</code> JSONB NOT NULL DEFAULT{" "}
          <code>&apos;[]&apos;</code>, <code>locked_until</code> TIMESTAMPTZ,{" "}
          <code>expires_at</code> TIMESTAMPTZ NOT NULL, index{" "}
          <code>idx_rate_limit_windows_expires_at</code>) and{" "}
          <code>consumed_oauth_states</code> (<code>token_hash</code> BYTEA
          primary key with a 32-byte CHECK, <code>expires_at</code> TIMESTAMPTZ
          NOT NULL, index <code>idx_consumed_oauth_states_expires_at</code>).
        </p>
        <p>
          PostgreSQL also indexes <code>verification_tokens.expires_at</code>{" "}
          and <code>password_reset_tokens.expires_at</code> so periodic token
          reapers seek instead of scanning the tables. Transactions retry
          transient deadlocks and serialization failures by structured database
          error code, and OAuth <code>link_account</code> applies NFC email
          normalization.
        </p>
      </Section>
    </div>
  );
}
