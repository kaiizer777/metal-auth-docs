import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const MONGO_INDEX_CODE = `use metal_auth::db::MongoStore;
use metal_auth::db::mongo::ensure_indexes;
use mongodb::Client;

async fn setup_mongo_store(uri: &str, db_name: &str) -> Result<MongoStore, Box<dyn std::error::Error>> {
    let client = Client::with_uri_str(uri).await?;
    let db = client.database(db_name);
    ensure_indexes(&db).await?;
    Ok(MongoStore::new(client, db_name, true, true))
}`;

export default function MongodbPage() {
  return (
    <div>
      <PageHeader
        kicker="Databases"
        title="MongoDB"
        lede="Native MongoDB 6.0+ adapter behind the mongodb feature, index setup, and operation budgets."
      />
      <Section title="Feature flag">
        <p>
          Enable the <code>mongodb</code> feature in <code>Cargo.toml</code> to
          compile <code>MongoStore</code> and <code>ensure_indexes</code>. The
          feature enables <code>mongodb</code> and <code>bson</code> only; it
          does not pull in <code>sqlx/postgres</code>. Services are
          store-backed.
        </p>
        <Callout variant="note" title="Error conversions">
          In a mongodb-only build, <code>From&lt;sqlx::Error&gt;</code> for{" "}
          <code>AppError</code>/<code>DbError</code> and{" "}
          <code>From&lt;sqlx::migrate::MigrateError&gt;</code> for{" "}
          <code>AppError</code> are not compiled: they are gated on the{" "}
          <code>postgres</code> or <code>mysql</code> feature. Code that relies
          on <code>?</code> to convert sqlx errors must build with one of those
          features.
        </Callout>
      </Section>
      <Section title="MongoStore and indexes">
        <p>
          <code>MongoStore</code> implements <code>DatabaseStore</code> and all
          six domain sub-stores against MongoDB 6.0+. Call{" "}
          <code>ensure_indexes(&amp;db)</code> during startup to create the
          required collection indexes.
        </p>
        <Code code={MONGO_INDEX_CODE} lang="rust" />
        <p>
          Shared state adds three collections: <code>rate_limit_windows</code>{" "}
          (one document per key: <code>_id</code> is the key,{" "}
          <code>attempts</code>, <code>locked_until</code>,{" "}
          <code>expires_at</code>, <code>version</code>),{" "}
          <code>rate_limit_capacity</code> (a single capacity-counter document
          that also acts as the admission lease mutex), and{" "}
          <code>consumed_oauth_states</code> (claimed OAuth state digests).
          Deliberately, <code>rate_limit_windows</code> has <strong>
            no TTL index
          </strong>{" "}
          — only a plain <code>expires_at</code> index (
          <code>idx_rate_limit_windows_expires_at</code>). Expired windows are
          deleted by code, which also decrements the capacity counter, so the
          count stays exact. <code>consumed_oauth_states</code> carries a
          unique <code>token_hash</code> index{" "}
          (<code>idx_consumed_oauth_states_token_hash_unique</code>) and a TTL
          index on <code>expires_at</code>{" "}
          (<code>idx_consumed_oauth_states_ttl</code>).
        </p>
        <p>
          Mongo flows apply NFC email normalization.{" "}
          <code>POST /auth/verify/resend</code> and password reset token
          rotation require a transactional store: on non-transactional MongoDB
          deployments (such as standalone instances without replica-set
          transactions), resend returns success without issuing a verification
          link, and password reset requests skip dummy reset outbox writes and
          return success without issuing a token or sending email.
        </p>
      </Section>
      <Section title="Operation budget">
        <p>
          Because the MongoDB driver does not expose a checkout timeout (
          <code>waitQueueTimeoutMS</code> is unsupported), every{" "}
          <code>MongoStore</code> operation and transaction step is wrapped in a
          wall-clock budget equal to <code>DEFAULT_ACQUIRE_TIMEOUT</code> (5
          seconds).
        </p>
        <p>
          To avoid dropping driver futures mid-flight, the operation runs to
          completion on its own spawned task while the caller awaits the{" "}
          <code>JoinHandle</code> with a timeout. If the budget elapses, the
          caller receives <code>AppError::DatabaseUnavailable</code> even if the
          server-side write still completes.
        </p>
        <KeyTable
          rows={[
            ["MongoStore", "Native MongoDB 6.0+ implementation of DatabaseStore."],
            ["ensure_indexes(&db)", "Creates required MongoDB collection indexes."],
            ["DEFAULT_ACQUIRE_TIMEOUT", "5s wall-clock operation budget for MongoStore calls."],
          ]}
        />
      </Section>
    </div>
  );
}
