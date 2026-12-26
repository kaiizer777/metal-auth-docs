import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const AUTH_USER_EXTRACTOR = `use axum::Json;
use metal_auth::AuthUser;

async fn whoami(user: AuthUser) -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "user_id": user.user_id,
        "session_type": user.session_type,
    }))
}`;

const URL_BUILDERS = `use metal_auth::email::{build_reset_url, build_verification_url};

let verify_url = build_verification_url("https://app.example.com", "<verification-token>");
let reset_url = build_reset_url("https://app.example.com", "<reset-token>");`;

const PAYLOAD_INSPECT = `use metal_auth::email::{PasswordResetEmailPayload, VerificationEmailPayload};

fn log_payloads(
    verify: &VerificationEmailPayload,
    reset: &PasswordResetEmailPayload,
) {
    // Debug output redacts \`token\` and token query/fragment params in \`url\`
    println!("verify={verify:?} reset={reset:?}");
}`;

const CLAIM_FLOW_REACT = `type ErrorEnvelope = { code: string; message: string };

async function postJson(
  path: string,
  body: unknown,
): Promise<ErrorEnvelope | null> {
  const res = await fetch(path, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (res.ok) return null;
  return (await res.json()) as ErrorEnvelope;
}

export function verifyEmail(token: string): Promise<ErrorEnvelope | null> {
  return postJson("/auth/verify", { token });
}

export function requestPasswordReset(
  email: string,
): Promise<ErrorEnvelope | null> {
  // Always answers with a generic success body (anti-enumeration).
  return postJson("/auth/password/reset-request", { email });
}

export function confirmPasswordReset(
  token: string,
  newPassword: string,
): Promise<ErrorEnvelope | null> {
  return postJson("/auth/password/reset", {
    token,
    new_password: newPassword,
  });
}`;

const VERIFY_RESET_CURL = `# Verify email using token from VerificationEmailPayload
curl -sS -X POST http://localhost:3000/auth/verify \\
  -H 'Content-Type: application/json' \\
  -d '{"token":"<verification-token>"}'

# Request password reset (triggers PasswordResetEmailPayload)
curl -sS -X POST http://localhost:3000/auth/password/reset-request \\
  -H 'Content-Type: application/json' \\
  -d '{"email":"user@example.com"}'

# Confirm password reset using token from PasswordResetEmailPayload
curl -sS -X POST http://localhost:3000/auth/password/reset \\
  -H 'Content-Type: application/json' \\
  -d '{"token":"<reset-token>","new_password":"new-correct-horse-battery-staple"}'`;

export default function EmailClaimsPage() {
  return (
    <div>
      <PageHeader
        kicker="Authentication"
        title="Email & claims"
        lede="Token payloads for email verification and password reset, plus how authenticated identity is represented."
      />
      <Section title="Opaque sessions instead of JWT claims">
        <Callout title="No JWTs">
          <p>
            <code>metal-auth</code> does not issue JWTs or custom JWT claims.
            Authenticated identity is resolved from opaque 32-byte CSPRNG
            session tokens (hashed with SHA-256) via the <code>AuthUser</code>{" "}
            extractor and <code>SessionInfoResponse</code>.
          </p>
        </Callout>
        <Code code={AUTH_USER_EXTRACTOR} lang="rust" />
      </Section>
      <Section title="VerificationEmailPayload">
        <p>
          Passed to <code>EmailSender::send_verification_email</code> when a
          user signs up:
        </p>
        <KeyTable
          rows={[
            ["user_id", "Uuid of the user account."],
            ["to", "Recipient email address (String)."],
            ["token", "Single-use verification token (redacted in Debug output)."],
            ["url", "Verification link built from BASE_URL (token params redacted in Debug output)."],
            ["expires_at", "DateTime<Utc> expiration timestamp for the token."],
          ]}
        />
      </Section>
      <Section title="PasswordResetEmailPayload">
        <p>
          Passed to <code>EmailSender::send_password_reset_email</code> when a
          password reset is requested:
        </p>
        <KeyTable
          rows={[
            ["user_id", "Uuid of the user account."],
            ["to", "Recipient email address (String)."],
            ["token", "Single-use password reset token (redacted in Debug output)."],
            ["url", "Password reset link built from BASE_URL (token params redacted in Debug output)."],
            ["expires_at", "DateTime<Utc> expiration timestamp for the token."],
          ]}
        />
      </Section>
      <Section title="URL builders">
        <p>
          <code>build_verification_url</code> and <code>build_reset_url</code>{" "}
          construct the tokenized links included in{" "}
          <code>VerificationEmailPayload</code> and{" "}
          <code>PasswordResetEmailPayload</code> from <code>BASE_URL</code>.
          The configured base URL is propagated to injected email dispatchers so
          verification and password reset links stay absolute.
        </p>
        <Code code={URL_BUILDERS} lang="rust" />
        <Callout variant="info" title="Links, not API routes">
          <p>
            These builders emit frontend-style link URLs:{" "}
            <code>/auth/verify/email?token=...</code> and{" "}
            <code>/auth/password/reset?token=...</code>. They are not the API
            endpoints. The API routes are <code>POST /auth/verify</code> and{" "}
            <code>POST /auth/password/reset</code>, which take the token in the
            JSON body.
          </p>
        </Callout>
      </Section>
      <Section title="Payload to sender mapping">
        <p>
          <code>EmailDispatcher</code> builds both payloads and hands each to the
          matching <code>EmailSender</code> method:
        </p>
        <KeyTable
          rows={[
            [
              "VerificationEmailPayload",
              "EmailDispatcher::dispatch_verification -> EmailSender::send_verification_email.",
            ],
            [
              "PasswordResetEmailPayload",
              "EmailDispatcher::dispatch_password_reset -> EmailSender::send_password_reset_email.",
            ],
          ]}
        />
      </Section>
      <Section title="Debug redaction">
        <p>
          Both payload structs implement a custom <code>std::fmt::Debug</code>{" "}
          that replaces <code>token</code> with <code>[REDACTED]</code> and
          strips <code>token=</code> / <code>*_token=</code> query or fragment
          parameters from <code>url</code>.
        </p>
        <Code code={PAYLOAD_INSPECT} lang="rust" />
      </Section>
      <Section title="Consuming tokens over HTTP">
        <Code code={VERIFY_RESET_CURL} lang="bash" />
        <Callout variant="warning" title="Email sender requirement">
          <p>
            Construction rejects configurations that require email verification
            without an email sender. Without a sender, the outbox worker logs
            once at startup that it is maintenance-only.
          </p>
        </Callout>
        <Callout title="Anti-enumeration">
          <p>
            <code>POST /auth/password/reset-request</code> always returns a
            generic success response regardless of whether the email exists.{" "}
            <code>POST /auth/verify</code> is not uniform: an unknown or already
            used token returns <code>INVALID_TOKEN</code>, while an expired one
            returns <code>TOKEN_EXPIRED</code>. Redeeming a password reset link
            also marks the account&apos;s email verified.
          </p>
        </Callout>
      </Section>
      <Section title="React claim flow">
        <p>
          The token comes from the email link. Use the real routes:{" "}
          <code>POST /auth/verify</code>, <code>POST /auth/verify/resend</code>,{" "}
          <code>POST /auth/password/reset-request</code>, and{" "}
          <code>POST /auth/password/reset</code>.
        </p>
        <Code code={CLAIM_FLOW_REACT} lang="tsx" />
      </Section>
    </div>
  );
}
