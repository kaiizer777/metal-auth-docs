import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const AUTH_SERVICE_SNIPPET = `use metal_auth::{AuthService, AuthServiceImpl};
use uuid::Uuid;

async fn login_user(
    service: &AuthServiceImpl,
    email: &str,
    password: &str,
) -> Result<Uuid, metal_auth::AppError> {
    service.login(email, password).await
}`;

const EMAIL_DISPATCH_SNIPPET = `use std::{sync::Arc, time::Duration};
use metal_auth::{
    EmailDispatcher, NoopEmailSender, OutboxWorkerConfig, SharedEmailSender,
};

fn build_noop_dispatcher() -> Arc<EmailDispatcher> {
    let sender: SharedEmailSender = Arc::new(NoopEmailSender);
    let _worker_cfg = OutboxWorkerConfig::default();
    Arc::new(EmailDispatcher::new(Some(sender), Duration::from_secs(5)))
}`;

const SESSION_HELPERS_SNIPPET = `use axum::http::HeaderMap;
use metal_auth::{
    has_bearer_token, read_bearer_token, read_session_cookie,
};

fn extract_token(headers: &HeaderMap, cookie_name: &str) -> Option<String> {
    if has_bearer_token(headers) {
        return read_bearer_token(headers);
    }
    read_session_cookie(headers, cookie_name)
}`;

const REACT_PROFILE_SNIPPET = `import { useEffect, useState } from "react";

// ErrorResponse: every non-2xx JSON body follows this envelope.
interface ApiError {
  code: string;
  message: string;
}

// Mirrors the crate's UserResponse projection.
interface UserResponse {
  id: string;
  email: string;
  email_verified: boolean;
  created_at: string;
}

// GET /auth/session/me -> SessionInfoResponse.
// expires_at is the absolute expiry; session_id is the stored token hash,
// never the raw session token, and csrf_token is omitted.
interface SessionInfoResponse {
  session_id: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
  session_type: string;
}

async function fetchSession(): Promise<SessionInfoResponse> {
  const res = await fetch("/auth/session/me", { credentials: "include" });
  if (!res.ok) {
    let error: ApiError = { code: "UNKNOWN_ERROR", message: res.statusText };
    try {
      const body = (await res.json()) as Partial<ApiError>;
      error = {
        code: typeof body.code === "string" ? body.code : error.code,
        message:
          typeof body.message === "string" ? body.message : error.message,
      };
    } catch {
      // Non-JSON error body: keep the status-derived fallback.
    }
    throw new Error(error.code + ": " + error.message);
  }
  return (await res.json()) as SessionInfoResponse;
}

export function Profile({ user }: { user: UserResponse }) {
  const [session, setSession] = useState<SessionInfoResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchSession()
      .then(setSession)
      .catch((err: unknown) =>
        setError(err instanceof Error ? err.message : "Session request failed"),
      );
  }, []);

  if (error) return <p role="alert">{error}</p>;
  if (!session) return <p>Loading session...</p>;

  return (
    <dl>
      <dt>Email</dt>
      <dd>{user.email}</dd>
      <dt>Verified</dt>
      <dd>{user.email_verified ? "yes" : "no"}</dd>
      <dt>Session</dt>
      <dd>{session.session_id.slice(0, 12)}...</dd>
      <dt>Type</dt>
      <dd>{session.session_type}</dd>
      <dt>Expires</dt>
      <dd>{session.expires_at}</dd>
    </dl>
  );
}`;

export default function ApiIdentityAuthPage() {
  return (
    <div>
      <PageHeader
        kicker="Reference"
        title="API: Identity & Auth"
        lede="AuthService trait and implementation, domain models, email outbox and dispatcher types, and SessionService with cookie/bearer helpers."
      />

      <Section title="AuthService &amp; login types">
        <p>
          <code>AuthService</code> defines the core identity operations
          (signup, login, email verification, and password reset), implemented
          by <code>AuthServiceImpl</code>. <code>login</code> returns the user
          id; <code>login_with_proof</code> returns{" "}
          <code>AuthenticatedLogin</code> so a caller can mint a session only
          while the verified credential is still fresh. Public user fields are
          projected through <code>UserResponse</code>.
        </p>
        <Code code={AUTH_SERVICE_SNIPPET} lang="rust" />
        <KeyTable
          rows={[
            [
              "AuthService",
              "Async trait for signup, login, verification, and password reset flows.",
            ],
            [
              "AuthServiceImpl",
              "Default implementation backed by DatabaseStore, Argon2id, and EmailDispatcher.",
            ],
            [
              "AuthenticatedLogin",
              "Credential proof from login_with_proof: user_id plus the verified Argon2id hash (redacted in Debug).",
            ],
            [
              "UserResponse",
              "Serializable public user projection omitting password hashes and internal secrets.",
            ],
          ]}
        />
      </Section>

      <Section title="Domain models">
        <p>
          Database-backed identity records and token models are re-exported at
          the crate root for custom stores, handlers, and tests.
        </p>
        <KeyTable
          rows={[
            [
              "User",
              "Core account record with id, email, password_hash, email_verified, and timestamps.",
            ],
            [
              "Session",
              "Active session record storing the SHA-256 token_hash, user_id, and expiry.",
            ],
            [
              "OAuthAccount",
              "Federated identity linked to a user: provider_id, provider_user_id, email, and timestamps.",
            ],
            [
              "VerificationToken",
              "Single-use hashed token issued for email address verification.",
            ],
            [
              "PasswordResetToken",
              "Single-use hashed token issued for password reset flows.",
            ],
            [
              "EmailOutbox",
              "Persistent outbox row queued for reliable asynchronous email delivery.",
            ],
          ]}
        />
      </Section>

      <Section title="Email &amp; outbox">
        <p>
          Implement <code>EmailSender</code> (wrapped as{" "}
          <code>SharedEmailSender</code>) to plug in your SMTP or API provider.
          For local development or tests, use <code>NoopEmailSender</code>.
        </p>
        <Code code={EMAIL_DISPATCH_SNIPPET} lang="rust" />
        <KeyTable
          rows={[
            [
              "EmailSender / SharedEmailSender",
              "Async trait and Arc<dyn EmailSender> alias for sending verification and reset emails.",
            ],
            [
              "EmailDispatcher::new(sender, timeout)",
              "Constructs a dispatcher from Option<SharedEmailSender> and Duration (no dispatch-mode flag).",
            ],
            [
              "NoopEmailSender",
              "Built-in no-op EmailSender for development and test environments.",
            ],
            [
              "OutboxWorkerConfig",
              "Polling interval, batch size, and retry settings for the outbox worker.",
            ],
            [
              "VerificationEmailPayload",
              "Recipient address, token, and verification link payload.",
            ],
            [
              "PasswordResetEmailPayload",
              "Recipient address, token, and password reset link payload.",
            ],
          ]}
        />
      </Section>

      <Section title="SessionService &amp; transport helpers">
        <p>
          <code>SessionService</code> creates, validates, rotates, and revokes
          sessions. Transport helpers inspect incoming{" "}
          <code>HeaderMap</code> values and write <code>Set-Cookie</code>{" "}
          headers.
        </p>
        <Code code={SESSION_HELPERS_SNIPPET} lang="rust" />
        <KeyTable
          rows={[
            [
              "SessionService",
              "Manages session lifecycle, SHA-256 token hashing, and revocation.",
            ],
            [
              "SessionCookieSource",
              "Indicates whether a session token was extracted from a cookie or bearer header.",
            ],
            [
              "read_session_cookie / set_session_cookie / clear_session_cookie",
              "Cookie helpers for reading, issuing, and clearing the session cookie.",
            ],
            [
              "has_bearer_token / read_bearer_token",
              "Inspects Authorization: Bearer headers for token-based clients.",
            ],
            [
              "set_csrf_cookie",
              "Writes the session-bound CSRF cookie alongside session issuance.",
            ],
          ]}
        />
        <Callout variant="tip" title="Transport precedence">
          When both a session cookie and an <code>Authorization: Bearer</code>{" "}
          header are present, check bearer first if your API clients use
          explicit tokens, or rely on <code>require_auth</code> middleware to
          apply the crate&apos;s standard extraction order.
        </Callout>
      </Section>

      <Section title="React client types">
        <p>
          Typed interfaces mirroring the HTTP responses, a shared error
          envelope, and a profile component that calls{" "}
          <code>GET /auth/session/me</code> with{" "}
          <code>credentials: &quot;include&quot;</code>. The component renders
          loading, error, and success states; a 401 or expired session surfaces
          as <code>{"{ code, message }"}</code>.
        </p>
        <Code code={REACT_PROFILE_SNIPPET} lang="tsx" filename="Profile.tsx" />
      </Section>
    </div>
  );
}
