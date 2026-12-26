import { Code, KeyTable, PageHeader, Section } from "@/components";

const MYSQL_STORE_CODE = `use std::time::Duration;
use metal_auth::db::{DbPoolOptions, MySqlStore, init_mysql_pool_with_options};

async fn connect_mysql(database_url: &str) -> Result<MySqlStore, metal_auth::error::AppError> {
    let options = DbPoolOptions {
        max_connections: 25,
        min_connections: 2,
        acquire_timeout: Duration::from_secs(5),
        ..Default::default()
    };
    let pool = init_mysql_pool_with_options(database_url, options).await?;
    Ok(MySqlStore::new(pool))
}`;

export default function MysqlPage() {
  return (
    <div>
      <PageHeader
        kicker="Databases"
        title="MySQL"
        lede="MySqlStore adapter behind the non-default mysql feature."
      />
      <Section title="Feature flag">
        <p>
          Enable the <code>mysql</code> feature in <code>Cargo.toml</code> to
          compile <code>MySqlStore</code>, <code>init_mysql_pool</code>, and{" "}
          <code>init_mysql_pool_with_options</code>. The feature enables{" "}
          <code>sqlx/mysql</code> only; it does not pull in{" "}
          <code>sqlx/postgres</code>. Services are store-backed, so no route
          expects a <code>PgPool</code>.
        </p>
      </Section>
      <Section title="MySqlStore">
        <p>
          <code>MySqlStore</code> wraps a <code>sqlx::MySqlPool</code> and
          implements <code>DatabaseStore</code> and all six domain sub-stores.
          Calling <code>MySqlStore::new(pool)</code> wraps an existing pool
          without running migrations; use <code>store.pool()</code> to access
          the underlying <code>&amp;MySqlPool</code>.
        </p>
        <Code code={MYSQL_STORE_CODE} lang="rust" />
      </Section>
      <Section title="Duplicate key detection">
        <p>
          <code>metal_auth::db::mysql::is_mysql_duplicate_key_error(&amp;err)</code>{" "}
          inspects a <code>sqlx::Error</code> for MySQL duplicate entry
          failures by checking error number <code>1062</code>, SQLSTATE{" "}
          <code>23000</code>, or a <code>&quot;Duplicate entry&quot;</code>{" "}
          message.
        </p>
        <KeyTable
          rows={[
            ["MySqlStore::new(pool)", "Wraps an existing MySqlPool without running migrations."],
            ["MySqlStore::pool(&self)", "Returns a reference to the underlying &MySqlPool."],
            ["is_mysql_duplicate_key_error(&err)", "Detects MySQL error 1062 / SQLSTATE 23000 duplicate entries."],
          ]}
        />
      </Section>
      <Section title="Migrations">
        <p>
          The shared-state migration{" "}
          <code>20240101000006_create_shared_state.sql</code> creates{" "}
          <code>rate_limit_windows</code> (<code>key</code> VARCHAR(512)
          primary key, <code>attempts</code> JSON NOT NULL DEFAULT
          (JSON_ARRAY()), <code>locked_until</code> DATETIME(6),{" "}
          <code>expires_at</code> DATETIME(6) NOT NULL, index{" "}
          <code>idx_rate_limit_windows_expires_at</code>) and{" "}
          <code>consumed_oauth_states</code> (<code>token_hash</code>{" "}
          VARBINARY(32) primary key with a 32-byte CHECK,{" "}
          <code>expires_at</code> DATETIME(6) NOT NULL, index{" "}
          <code>idx_consumed_oauth_states_expires_at</code>).
        </p>
        <p>
          MySQL also indexes <code>verification_tokens.expires_at</code> and{" "}
          <code>password_reset_tokens.expires_at</code> so periodic token
          reapers seek instead of scanning the tables. Transactions retry
          transient deadlocks and serialization failures by structured database
          error code, and MySQL flows apply NFC email normalization.
        </p>
      </Section>
    </div>
  );
}
