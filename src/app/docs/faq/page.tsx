import Link from "next/link";

import { Code, KeyTable, PageHeader, Section } from "@/components";

const CONNECT_INFO_CODE = `use std::net::SocketAddr;

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let auth = metal_auth::Auth::from_env().await?;
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3000").await?;

    axum::serve(
        listener,
        auth.into_router()
            .into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await?;

    Ok(())
}`;

const ERROR_MATCH_CODE = `use metal_auth::error::ErrorCode;

fn describe_code(code: ErrorCode) -> &'static str {
    match code {
        ErrorCode::InvalidCredentials => "invalid credentials",
        ErrorCode::TotpCodeInvalid => "invalid TOTP code",
        _ => "other auth error",
    }
}`;

export default function FaqPage() {
  return (
    <div>
      <PageHeader
        kicker="Guides & Testing"
        title="FAQ"
        lede="Common integration questions, troubleshooting, and a production readiness checklist."
      />

      <Section title="Common integration questions">
        <p>
          <strong>What environment variables are required?</strong>{" "}
          <code>Auth::from_env()</code> requires <code>DATABASE_URL</code>,{" "}
          <code>BASE_URL</code>, and <code>TOTP_ENCRYPTION_KEY</code> (64 hex
          characters, representing 32 bytes).
        </p>
        <p>
          <strong>Which database backends are supported?</strong> PostgreSQL is
          the default backend. MySQL and MongoDB are behind non-default Cargo
          features and run on their own <code>DatabaseStore</code>{" "}
          implementations. See{" "}
          <Link href="/docs/storage-overview">storage overview</Link> for the
          differences between them.
        </p>
        <p>
          <strong>Why is AppState.pool gone?</strong> Services now hold{" "}
          <code>Arc&lt;dyn DatabaseStore&gt;</code> instead of a Postgres pool,
          so a MySQL or MongoDB deployment no longer gets an inert placeholder
          pool. Read the store through <code>AppState::store()</code>; backend
          stores such as <code>PostgresStore</code> and{" "}
          <code>MySqlStore</code> still expose <code>pool()</code> when you
          really need the raw pool.
        </p>
        <p>
          <strong>What must a custom store implement?</strong> All of{" "}
          <code>DatabaseStore</code> and its sub-traits. The guarded methods are
          newer than the original trait:{" "}
          <code>UserStore::get_password_hash_locked</code>,{" "}
          <code>SessionStore::get_session_locked</code>, the{" "}
          <code>TotpStore</code> methods{" "}
          <code>is_totp_enabled_locked</code>,{" "}
          <code>activate_pending_secret</code>,{" "}
          <code>consume_backup_code</code>,{" "}
          <code>delete_secret_and_used_codes</code>,{" "}
          <code>record_used_code_guarded</code>, and{" "}
          <code>peek_two_factor_token</code>, plus{" "}
          <code>StoreTx::lock_totp_user</code> and <code>StoreTx::now</code>.
        </p>
        <p>
          <strong>Why does OAuthService::new take a store?</strong> OAuth
          login and account linking write users, OAuth accounts, and sessions
          through the same <code>DatabaseStore</code> as the rest of the
          services, so there is no separate pool to keep in sync.
        </p>
        <p>
          <strong>Did routes or environment variables change?</strong> For
          recent breaking changes and upgrade steps (including{" "}
          <code>v0.2.0</code>&apos;s <code>MIN_CONNECTIONS</code>, fallible{" "}
          <code>RateLimiter</code> constructors, and crate-private helpers), see
          the{" "}
          <Link
            href="/docs/changelog"
            className="text-[var(--text-primary)] underline decoration-[var(--accent-line)] underline-offset-4 transition-colors hover:text-[var(--accent)] hover:decoration-[var(--accent)]"
          >
            changelog
          </Link>
          .
        </p>
        <p>
          <strong>Why do mutating requests require a CSRF cookie?</strong>{" "}
          Cookie-authenticated state-changing endpoints validate the double-submit
          CSRF token (<code>csrf_token</code> cookie paired with the{" "}
          <code>X-CSRF-Token</code> header). Ensure your frontend forwards
          credentials and echoes the cookie value in the header.
        </p>
        <p>
          <strong>Why does startup fail on TOTP_ENCRYPTION_KEY?</strong>{" "}
          <code>TOTP_ENCRYPTION_KEY</code> is a mandatory startup gate: it must
          be a 64-character hex string (32 random bytes) used to encrypt TOTP
          secrets at rest, even if no users have enrolled in 2FA yet.
        </p>
        <p>
          <strong>Why does matching ErrorCode require a wildcard arm?</strong>{" "}
          <code>ErrorCode</code> is marked <code>#[non_exhaustive]</code>, so
          exhaustive <code>match</code> expressions must include a{" "}
          <code>_ =&gt; ...</code> fallback arm.
        </p>
        <Code lang="rust" code={ERROR_MATCH_CODE} />
      </Section>

      <Section title="Troubleshooting">
        <p>
          <strong>
            All requests share one 127.0.0.1 rate-limit bucket:
          </strong>{" "}
          When <code>trust_proxy_hops</code> is <code>0</code>,{" "}
          <code>metal-auth</code> reads the peer IP from Axum&apos;s{" "}
          <code>ConnectInfo&lt;SocketAddr&gt;</code>. Serve the router with{" "}
          <code>into_make_service_with_connect_info::&lt;SocketAddr&gt;()</code>{" "}
          so each client receives its own bucket.
        </p>
        <Code lang="rust" code={CONNECT_INFO_CODE} />
        <p>
          <strong>EmailSender errors and sensitive data:</strong> Custom{" "}
          <code>EmailSender</code> implementations must never embed
          verification tokens, reset URLs, or recipient addresses in returned{" "}
          <code>DynError</code> values, because those errors may be logged.
        </p>
      </Section>

      <Section title="Production checklist">
        <KeyTable
          rows={[
            [
              "DATABASE_URL",
              "Point to your production database (PostgreSQL by default) with TLS enabled.",
            ],
            [
              "BASE_URL",
              "Set to the public HTTPS origin used in verification and reset links.",
            ],
            [
              "TOTP_ENCRYPTION_KEY",
              "Provide a 64-character hex string (32 random bytes) from a secret manager.",
            ],
            [
              "Client IP extraction",
              "Use into_make_service_with_connect_info::<SocketAddr>() or configure trust_proxy_hops > 0 behind a trusted proxy.",
            ],
            [
              "ErrorCode matching",
              "Include a wildcard (_) arm when matching ErrorCode.",
            ],
            [
              "EmailSender errors",
              "Redact tokens, URLs, and recipient addresses from DynError messages.",
            ],
          ]}
        />
      </Section>
    </div>
  );
}
