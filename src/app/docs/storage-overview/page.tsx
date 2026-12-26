import { Code, KeyTable, PageHeader, Section } from "@/components";

const STORE_BOOT_CODE = `use std::sync::Arc;
use metal_auth::{AppState, Config, DatabaseStore, MySqlStore};

fn boot_mysql(pool: sqlx::MySqlPool, cfg: Config) -> Result<AppState, metal_auth::AppError> {
    let store: Arc<dyn DatabaseStore> = Arc::new(MySqlStore::new(pool));
    AppState::new_with_store(store, cfg)
}`;

const STORE_TRAIT_CODE = `use metal_auth::db::store::{
    DatabaseStore, OAuthStore, OutboxStore, SessionStore, SharedStateStore, StoreTx,
    TokenStore, TotpStore, UserStore,
};

async fn inspect_store(store: &dyn DatabaseStore) -> Result<(), metal_auth::error::AppError> {
    store.ping().await?;
    let _users: &dyn UserStore = store.users();
    let _sessions: &dyn SessionStore = store.sessions();
    let _tokens: &dyn TokenStore = store.tokens();
    let _outbox: &dyn OutboxStore = store.outbox();
    let _oauth: &dyn OAuthStore = store.oauth();
    let _totp: &dyn TotpStore = store.totp();
    let _shared = store.shared_state_store();

    let mut tx: Box<dyn StoreTx> = store.begin().await?;
    let _user = tx.users().get_user_by_email("alice@example.com").await?;
    tx.commit().await?;
    Ok(())
}`;

export default function StorageOverviewPage() {
  return (
    <div>
      <PageHeader
        kicker="Databases"
        title="Storage overview"
        lede="Repository traits, persistence models, and the forward-only migration lifecycle."
      />
      <Section title="Repository traits">
        <p>
          All database access in <code>metal-auth</code> goes through{" "}
          <code>DatabaseStore</code>, which exposes six domain sub-stores from{" "}
          <code>db::store</code> (<code>UserStore</code>,{" "}
          <code>SessionStore</code>, <code>TokenStore</code>,{" "}
          <code>OutboxStore</code>, <code>OAuthStore</code>,{" "}
          <code>TotpStore</code>) plus <code>backend()</code>,{" "}
          <code>ping()</code>, <code>begin()</code>, and{" "}
          <code>shared_state_store()</code>. It requires{" "}
          <code>Send + Sync + Debug</code>. <code>begin()</code> returns a boxed{" "}
          <code>StoreTx</code> with the same sub-stores and explicit{" "}
          <code>commit()</code> and <code>rollback()</code>.
        </p>
        <KeyTable
          rows={[
            [
              "DatabaseStore",
              "Root handle exposing backend(), ping(), begin(), shared_state_store(), and accessors for all six sub-stores.",
            ],
            [
              "StoreTx",
              "Atomic transaction boundary with users(), sessions(), tokens(), outbox(), oauth(), totp(), is_transactional(), commit(), and rollback(). is_transactional() is required (no default): SQL backends return true; Mongo reports whether the transaction is session-aware.",
            ],
            [
              "UserStore",
              "User creation, lookup by id or email, email verification state, password hash updates, and deletion.",
            ],
            [
              "SessionStore",
              "Session creation, token-hash lookup, touch/rotation, and single-session or user-wide revocation.",
            ],
            [
              "TokenStore",
              "Single-use email verification and password reset tokens, plus expired-token cleanup.",
            ],
            [
              "OutboxStore",
              "Transactional email outbox insertion, batch claiming, retry scheduling, and stale-lock recovery.",
            ],
            [
              "OAuthStore",
              "Federated OAuth account lookup, listing, linking, and unlinking per user.",
            ],
            [
              "TotpStore",
              "TOTP secrets, backup codes, used-code replay tracking, and two-factor challenge tokens.",
            ],
          ]}
        />
        <Code code={STORE_TRAIT_CODE} lang="rust" />
        <h3 className="text-[16px] font-semibold text-zinc-100 light:text-zinc-900">
          Custom store checklist (#195)
        </h3>
        <p>
          A custom <code>DatabaseStore</code> implementation must also
          implement the guarded methods added in PR #195. Missing any of them
          fails to compile. Two further required methods have no default and
          break custom implementations at compile time:{" "}
          <code>DatabaseStore::shared_state_store()</code> (PR #196) and{" "}
          <code>StoreTx::is_transactional()</code> (PR #207).
        </p>
        <KeyTable
          rows={[
            [
              "UserStore::get_password_hash_locked",
              "Reads the password hash while holding the user row lock until the transaction ends (Postgres FOR NO KEY UPDATE, MySQL FOR UPDATE, Mongo version fence).",
            ],
            [
              "SessionStore::get_session_locked",
              "Reads one session by token hash and user id under a row lock (Postgres/MySQL FOR UPDATE) or a Mongo version fence.",
            ],
            [
              "TotpStore::is_totp_enabled_locked",
              "Reads the enabled flag under a share lock (FOR SHARE) or Mongo version fence; an absent row reads false.",
            ],
            [
              "TotpStore::activate_pending_secret",
              "Enables exactly the pending secret fenced on user, encrypted secret, and enabled = false.",
            ],
            [
              "TotpStore::consume_backup_code",
              "Atomically removes one matched backup-code hash; false means it was already spent.",
            ],
            [
              "TotpStore::delete_secret_and_used_codes",
              "Deletes the secret row and wipes the user's used-code log.",
            ],
            [
              "TotpStore::record_used_code_guarded",
              "Prunes old used codes and inserts the replay tombstone only while the database clock is before window_end.",
            ],
            [
              "TotpStore::peek_two_factor_token",
              "Resolves a challenge token by hash without consuming it.",
            ],
            [
              "StoreTx::lock_totp_user",
              "Serializes TOTP code consumption for one user until the transaction ends (Postgres advisory lock, MySQL GET_LOCK, Mongo no-op).",
            ],
            [
              "StoreTx::now",
              "Reads the transaction clock once (Postgres clock_timestamp(), MySQL UTC_TIMESTAMP(6), Mongo server localTime).",
            ],
            [
              "DatabaseStore::shared_state_store",
              "Returns the backend's shared-state store (Arc<dyn SharedStateStore>); required with no default (PR #196).",
            ],
            [
              "StoreTx::is_transactional",
              "Reports whether rollback restores writes in this transaction; true on Postgres/MySQL, session-aware on Mongo (PR #207).",
            ],
          ]}
        />
        <p>
          Guarded mutations run inside transactions. Postgres and MySQL take
          row or advisory locks and retry transient deadlocks and serialization
          failures by structured database error code; Mongo uses{" "}
          <code>$inc</code> version fences with bounded write-conflict retries
          (three attempts total: one try plus two retries, 50 ms then 100 ms
          backoff).
        </p>
        <p>
          <code>POST /auth/verify/resend</code> and password reset token
          rotation require a transactional store. On non-transactional stores,
          resend returns success without issuing a verification link, and
          password reset requests skip dummy reset outbox writes and return
          success without issuing a token or sending email.
        </p>
        <p>
          <code>OAuthStateManager::new(cfg, cookie_secure, store)</code> takes
          the shared-state store as its third argument.{" "}
          <code>validate(...)</code> is async and claims the SHA-256 state
          digest in that store, so a state validates exactly once; a store
          error and a replay both surface as <code>OAuthStateInvalid</code>.
        </p>
        <p>
          This boot snippet needs the <code>mysql</code> feature.
        </p>
        <Code code={STORE_BOOT_CODE} lang="rust" />
      </Section>
      <Section title="Persistence models">
        <p>
          The crate re-exports the core persistence structs from{" "}
          <code>db::models</code> at the crate root: <code>User</code>,{" "}
          <code>Session</code>, <code>VerificationToken</code>,{" "}
          <code>PasswordResetToken</code>, <code>EmailOutbox</code>, and{" "}
          <code>OAuthAccount</code> (alongside <code>TotpSecret</code> and{" "}
          <code>TwoFactorToken</code> in <code>db::models</code>).
        </p>
      </Section>
      <Section title="Migrations">
        <p>
          Migrations are embedded at compile time with{" "}
          <code>sqlx::migrate!</code> and applied automatically by{" "}
          <code>init_pool</code> and <code>init_pool_with_options</code>. The
          migration tree is forward-only—there are no down migrations or
          rollback tooling. Concurrent instances serialize through PostgreSQL
          advisory locks or MySQL <code>GET_LOCK</code>.
        </p>
        <p>
          Both SQL backends index <code>verification_tokens.expires_at</code>{" "}
          and <code>password_reset_tokens.expires_at</code> so periodic token
          reapers seek instead of scanning the tables.
        </p>
        <p>
          If you construct <code>PostgresStore::new(pool)</code> or{" "}
          <code>MySqlStore::new(pool)</code> directly with an existing pool, no
          migrations run automatically and your application owns schema
          creation.
        </p>
      </Section>
    </div>
  );
}
