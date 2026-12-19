import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const CARGO_TEST_UTILS = `[dev-dependencies]
metal-auth = { version = "0.2", features = ["test-utils"] }
tower = { version = "0.5", features = ["util"] }
wiremock = "0.6"

[profile.test.package.argon2]
opt-level = 3

[profile.test.package.blake2]
opt-level = 3`;

const CAPTURING_EMAIL_CODE = `use std::sync::Arc;
use metal_auth::email::test_utils::CapturingEmailSender;

#[tokio::test]
async fn captures_verification_token() {
    let email_sender = Arc::new(CapturingEmailSender::new());
    // Pass email_sender into Auth::with_email_sender(cfg, email_sender)

    if let Some(token) = email_sender.last_verification_token() {
        assert!(!token.is_empty());
    }
    email_sender.clear();
}`;

const ONESHOT_CODE = `use axum::body::Body;
use axum::http::{Request, StatusCode};
use tower::ServiceExt;

async fn check_totp_verify(app: axum::Router) {
    let response = app
        .oneshot(
            Request::builder()
                .uri("/auth/totp/verify")
                .method("POST")
                .body(Body::empty())
                .unwrap(),
        )
        .await
        .unwrap();

    // Empty body fails validation before any token check.
    assert_eq!(response.status(), StatusCode::BAD_REQUEST);
}`;

const TEST_APP_USAGE = `use axum::http::StatusCode;
use metal_auth::ErrorCode;

// tests/common/mod.rs: the repo's test harness, not public crate API.
#[tokio::test]
async fn login_rejects_bad_password() {
    // setup_test_app panics when DATABASE_URL is missing; it never returns None.
    let app = common::setup_test_app()
        .await
        .expect("setup_test_app returns Some or panics");

    let res = app
        .post_json(
            "/auth/login",
            serde_json::json!({ "email": "a@example.com", "password": "wrong" }),
        )
        .await;

    assert_eq!(res.status(), StatusCode::UNAUTHORIZED);
    assert_eq!(res.error_code(), Some(ErrorCode::InvalidCredentials));
}`;

const POSTGRES_BOOT = `use axum::body::Body;
use axum::http::{Request, StatusCode};
use metal_auth::{AppState, Auth};
use sqlx::PgPool;
use tower::Service;

// Postgres-only: AppState::new takes a PgPool.
#[tokio::test]
async fn boots_on_postgres() -> Result<(), Box<dyn std::error::Error>> {
    let cfg = test_config();
    let pool = PgPool::connect_lazy(&cfg.database_url)?;

    let state = AppState::new(pool, cfg)?;
    let mut auth = Auth::from_state(state)?;

    let req = Request::builder()
        .uri("/auth/totp/verify")
        .method("POST")
        .body(Body::empty())?;
    let resp = auth.router.call(req).await?;
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    Ok(())
}`;

const STORE_BOOT = `use std::sync::Arc;
use metal_auth::{
    AppState, Auth, DatabaseBackend, DatabaseStore, MySqlStore,
};

// MySQL only: MySqlStore needs the \`mysql\` feature.
#[tokio::test]
async fn boots_with_injected_store() -> Result<(), Box<dyn std::error::Error>> {
    let url = "mysql://user:pass@localhost:3306/app";
    let pool = sqlx::MySqlPool::connect_lazy(url)?;
    let store: Arc<dyn DatabaseStore> = Arc::new(MySqlStore::new(pool));

    let mut cfg = test_config();
    cfg.backend = DatabaseBackend::Mysql;
    // test_config() carries a postgres:// URL; validate() rejects the mismatch.
    cfg.database_url = url.into();

    // new_with_store rejects a store whose backend() differs from cfg.backend.
    let state = AppState::new_with_store(store, cfg)?;
    let _auth = Auth::from_state(state)?;
    Ok(())
}`;

const CREATE_ROUTER = `use axum::body::Body;
use axum::http::{Request, StatusCode};
use metal_auth::handler::create_router;
use metal_auth::AppState;
use sqlx::PgPool;
use tower::ServiceExt;

// Postgres-only: AppState::new takes a PgPool.
#[tokio::test]
async fn routes_without_the_auth_facade() -> Result<(), Box<dyn std::error::Error>> {
    let cfg = test_config();
    let pool = PgPool::connect_lazy(&cfg.database_url)?;
    let state = AppState::new(pool, cfg)?;
    let router = create_router(state)?;

    let resp = router
        .oneshot(
            Request::builder()
                .uri("/auth/totp/verify")
                .method("POST")
                .body(Body::empty())?,
        )
        .await?;
    assert_eq!(resp.status(), StatusCode::BAD_REQUEST);
    Ok(())
}`;

const SHARED_STATE_TEST_CODE = `use std::sync::Arc;
use metal_auth::db::InMemorySharedStateStore;
use metal_auth::{RateLimitConfig, RateLimiter, SharedStateStore};

#[tokio::test]
async fn limiter_without_a_database() {
    let shared: Arc<dyn SharedStateStore> = Arc::new(InMemorySharedStateStore::new());
    let limiter = RateLimiter::with_config(RateLimitConfig::default(), shared.clone());
    assert!(limiter.allow("login:alice@example.com", 5, std::time::Duration::from_secs(60)).await);
}`;

export default function TestingPage() {
  return (
    <div>
      <PageHeader
        kicker="Guides & Testing"
        title="Testing & verification"
        lede="Test utilities, email capture, PostgreSQL test isolation, and Axum router testing."
      />

      <Section title="Test utilities and Cargo setup">
        <p>
          Enable the <code>test-utils</code> feature on <code>metal-auth</code>{" "}
          in <code>[dev-dependencies]</code> to access{" "}
          <code>CapturingEmailSender</code>. Adding{" "}
          <code>opt-level = 3</code> for <code>argon2</code> and{" "}
          <code>blake2</code> under <code>[profile.test.package.*]</code> keeps
          password-hashing tests fast.
        </p>
        <Code lang="bash" code={CARGO_TEST_UTILS} />
      </Section>

      <Section title="Capturing emails in tests">
        <p>
          <code>metal_auth::email::test_utils::CapturingEmailSender</code>{" "}
          implements <code>EmailSender</code> in memory so tests can inspect
          verification and password-reset tokens without an SMTP server.
        </p>
        <Code lang="rust" code={CAPTURING_EMAIL_CODE} />
        <KeyTable
          rows={[
            ["new()", "Create an empty CapturingEmailSender."],
            ["verification_calls()", "List all captured verification emails."],
            ["reset_calls()", "List all captured password-reset emails."],
            [
              "last_verification_token()",
              "Return the most recent verification token, if any.",
            ],
            [
              "verification_token_for(recipient)",
              "Return the latest verification token for a specific recipient.",
            ],
            [
              "last_reset_token()",
              "Return the most recent password-reset token, if any.",
            ],
            [
              "reset_token_for(recipient)",
              "Return the latest reset token for a specific recipient.",
            ],
            ["clear()", "Reset all captured calls."],
          ]}
        />
      </Section>

      <Section title="TestApp and TestResponse">
        <p>
          <code>TestApp</code> and <code>TestResponse</code> live in{" "}
          <code>tests/common/mod.rs</code>. They are the source repo&apos;s test
          harness, not public crate API. <code>TestResponse</code> exposes{" "}
          <code>status</code>, <code>headers</code>, <code>json</code> and{" "}
          <code>body_str</code>, plus <code>status()</code>, <code>json()</code>,{" "}
          <code>header(name)</code> and <code>error_code()</code>.
        </p>
        <Code lang="rust" code={TEST_APP_USAGE} />
      </Section>

      <Section title="Booting the app in tests">
        <p>
          The Postgres path takes a pool; the store-injected path is
          backend-agnostic. Both end at <code>Auth::from_state</code>.
        </p>
        <Code
          tabs={[
            { label: "Postgres", lang: "rust", code: POSTGRES_BOOT },
            { label: "Store", lang: "rust", code: STORE_BOOT },
          ]}
        />
        <Callout variant="info" title="Store and backend must match">
          <p>
            <code>AppState::new_with_store</code> rejects a store whose{" "}
            <code>backend()</code> differs from <code>cfg.backend</code> with{" "}
            <code>ConfigError::InvalidValue</code> on the <code>backend</code>{" "}
            field.
          </p>
        </Callout>
      </Section>

      <Section title="Router-level tests">
        <p>
          When a test only needs the Axum router, build it with{" "}
          <code>create_router(state)</code> instead of going through{" "}
          <code>Auth</code>.
        </p>
        <Code lang="rust" code={CREATE_ROUTER} />
      </Section>

      <Section title="Database isolation and HTTP mocking">
        <p>
          <code>metal-auth</code> defines store traits (<code>UserStore</code>,{" "}
          <code>SessionStore</code>, <code>TokenStore</code>,{" "}
          <code>TotpStore</code>, <code>OAuthStore</code>,{" "}
          <code>OutboxStore</code>, and <code>SharedStateStore</code>) in{" "}
          <code>src/db/store.rs</code>, but it
          does <strong>not</strong> ship a built-in in-memory{" "}
          <code>DatabaseStore</code> implementation.
        </p>
        <p>
          The PostgreSQL harness isolates each test binary with its own database
          (<code>binary_database_name</code>) and serializes in-process database
          access with a shared mutex (<code>DB_LOCK</code>). MySQL and MongoDB
          harnesses also exist in <code>tests/common/mod.rs</code>. Use{" "}
          <code>wiremock</code> to mock OAuth provider HTTP endpoints, and{" "}
          <code>tower::ServiceExt::oneshot</code> to test the Axum router
          directly.
        </p>
        <p>
          Building a limiter or an <code>OAuthStateManager</code> in a test
          needs a <code>SharedStateStore</code>.{" "}
          <code>InMemorySharedStateStore</code> (available under the{" "}
          <code>test</code> cfg or the <code>test-utils</code> feature, at{" "}
          <code>metal_auth::db::InMemorySharedStateStore</code>) is the
          in-memory fake: construct it once, wrap it in <code>Arc</code>, and
          pass it to <code>RateLimiter::with_config(config, store)</code> or{" "}
          <code>OAuthStateManager::new(cfg, cookie_secure, store)</code>.
          Limiter checks (<code>allow</code>, <code>check_ip</code>, …) are
          async — <code>.await</code> them. The fake proves limiter logic
          only, never database atomicity.
        </p>
        <Code lang="rust" code={SHARED_STATE_TEST_CODE} />
        <Code lang="rust" code={ONESHOT_CODE} />
        <Callout variant="info" title="Custom stores must implement the guarded methods">
          <p>
            A custom <code>DatabaseStore</code> used in tests must implement the
            guarded store methods added with the store-locking change:{" "}
            <code>UserStore::get_password_hash_locked</code>
            ; <code>SessionStore::get_session_locked</code>;{" "}
            <code>TotpStore::is_totp_enabled_locked</code>,{" "}
            <code>activate_pending_secret</code>, <code>consume_backup_code</code>
            , <code>delete_secret_and_used_codes</code>,{" "}
            <code>record_used_code_guarded</code>,{" "}
            <code>peek_two_factor_token</code>; and{" "}
            <code>StoreTx::lock_totp_user</code>, <code>StoreTx::now</code>;
            and for custom <code>StoreTx</code> implementations,{" "}
            <code>StoreTx::is_transactional()</code> — true for SQL backends,
            session-aware on Mongo — plus{" "}
            <code>DatabaseStore::shared_state_store()</code> on the store
            itself. A custom fake <code>StoreTx</code> in tests must return a
            deliberate value from <code>is_transactional()</code>. See the{" "}
            <a href="/docs/storage-overview">store reference</a>.
          </p>
        </Callout>
      </Section>
    </div>
  );
}
