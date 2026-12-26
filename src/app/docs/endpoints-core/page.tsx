import {
  Callout,
  Code,
  EndpointTable,
  JsonDrawer,
  KeyTable,
  PageHeader,
  Section,
  StatusBadge,
} from "@/components";

const SIGNUP_HTTP = `POST /auth/signup
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "correct-horse-battery-staple"
}

200 OK
Content-Type: application/json

{
  "message": "if this email is new, a verification link has been sent"
}`;

const LOGIN_HTTP = `POST /auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "correct-horse-battery-staple"
}

200 OK
Set-Cookie: sid=<session-id>; HttpOnly; SameSite=Lax; Path=/; Secure
Set-Cookie: csrf_token=<csrf-token>; Path=/; SameSite=Strict; Secure
Content-Type: application/json

{
  "user_id": "550e8400-e29b-41d4-a716-446655440000"
}

# 2FA enabled: no session is written, the code is redeemed elsewhere
200 OK
Content-Type: application/json

{
  "two_factor_required": true,
  "challenge_token": "<opaque-challenge-token>"
}`;

const LOGOUT_HTTP = `POST /auth/logout
Cookie: sid=<session-id>; csrf_token=<csrf-token>
X-CSRF-Token: <csrf-token>

204 No Content
Set-Cookie: sid=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; SameSite=Lax; HttpOnly; Secure
Set-Cookie: csrf_token=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; SameSite=Strict; Secure

# No session presented: still 204, but no Set-Cookie is emitted
204 No Content`;

const VERIFY_HTTP = `POST /auth/verify
Content-Type: application/json

{
  "token": "<64-char-hex-verification-token>"
}

200 OK
Content-Type: application/json

{
  "message": "email verified"
}`;

const RESET_REQUEST_HTTP = `POST /auth/password/reset-request
Content-Type: application/json

{
  "email": "user@example.com"
}

200 OK
Content-Type: application/json

{
  "message": "if an account with that email exists, a password reset link has been sent"
}`;

const RESET_CONFIRM_HTTP = `POST /auth/password/reset
Content-Type: application/json

{
  "token": "<64-char-hex-reset-token>",
  "new_password": "correct-horse-battery-staple"
}

200 OK
Content-Type: application/json

{
  "message": "password reset successful"
}`;

const ROUTER_WIRING = `use axum::Router;
use metal_auth::{handler::create_router, AppState, Auth, Config};

async fn from_config(cfg: Config) -> Result<Router, metal_auth::AppError> {
    let auth = Auth::new(cfg).await?;
    Ok(auth.into_router())
}

fn from_state(state: AppState) -> Result<Router, metal_auth::AppError> {
    // create_router nests the auth router at /auth (OAuth is also at /api/auth).
    create_router(state)
}`;

const SIGNUP_RUST = `use metal_auth::auth::AuthServiceImpl;

async fn signup(
    service: &AuthServiceImpl,
    email: &str,
    password: &str,
) -> Result<(), metal_auth::AppError> {
    service.signup(email, password).await
}`;

const LOGIN_RUST = `use metal_auth::auth::{AuthServiceImpl, AuthenticatedLogin};

// Verifies the password and returns the user id plus a credential snapshot
// that session creation re-checks before minting a session.
async fn login(
    service: &AuthServiceImpl,
    email: &str,
    password: &str,
) -> Result<AuthenticatedLogin, metal_auth::AppError> {
    service.login_with_proof(email, password).await
}`;

const LOGOUT_RUST = `use metal_auth::auth::AuthServiceImpl;

// logout revokes via SessionService::revoke_by_hash: fenced and idempotent.
// An absent or already-revoked token returns Ok; store errors propagate.
// With no database backend feature compiled, it fails closed with AppError::Internal.
async fn logout(
    service: &AuthServiceImpl,
    raw_session_id: &str,
) -> Result<(), metal_auth::AppError> {
    service.logout(raw_session_id).await
}`;

const VERIFY_RUST = `use metal_auth::auth::AuthServiceImpl;

async fn verify_email(
    service: &AuthServiceImpl,
    token: &str,
) -> Result<(), metal_auth::AppError> {
    service.verify_email(token).await
}`;

const RESET_REQUEST_RUST = `use metal_auth::auth::AuthServiceImpl;

async fn request_password_reset(
    service: &AuthServiceImpl,
    email: &str,
) -> Result<(), metal_auth::AppError> {
    service.request_password_reset(email).await
}`;

const RESET_CONFIRM_RUST = `use metal_auth::auth::AuthServiceImpl;

async fn reset_password(
    service: &AuthServiceImpl,
    token: &str,
    new_password: &str,
) -> Result<(), metal_auth::AppError> {
    service.reset_password(token, new_password).await
}`;

const REACT_CLIENT = `export interface ApiError {
  code: string;
  message: string;
}

export function readCsrfToken(): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrf_token="));
  return match ? decodeURIComponent(match.slice("csrf_token=".length)) : null;
}

export async function postJson<T>(
  path: string,
  body?: unknown,
  withCsrf = false,
): Promise<T> {
  const headers: Record<string, string> = {};
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (withCsrf) {
    const token = readCsrfToken();
    if (token) headers["X-CSRF-Token"] = token;
  }
  const res = await fetch(path, {
    method: "POST",
    credentials: "include",
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json()) as ApiError;
    throw new Error(err.code + ": " + err.message);
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}`;

const SIGNUP_REACT = `import { useState } from "react";
import type { FormEvent } from "react";
import { postJson } from "./client";

export function SignupForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await postJson("/auth/signup", { email, password });
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <input value={email} onChange={(e) => setEmail(e.target.value)} />
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {error ? <p role="alert">{error}</p> : null}
      <button type="submit">Sign up</button>
    </form>
  );
}`;

const LOGIN_REACT = `import { useState } from "react";
import type { FormEvent } from "react";
import { postJson } from "./client";

interface LoginResponse {
  user_id?: string;
  two_factor_required?: boolean;
  challenge_token?: string;
}

export function LoginForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [needsChallenge, setNeedsChallenge] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      const data = await postJson<LoginResponse>("/auth/login", {
        email,
        password,
      });
      setNeedsChallenge(Boolean(data.two_factor_required));
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <input value={email} onChange={(e) => setEmail(e.target.value)} />
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />
      {needsChallenge ? <p>Enter your 2FA code on the next screen.</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      <button type="submit">Log in</button>
    </form>
  );
}`;

const LOGOUT_REACT = `import { useState } from "react";
import { postJson } from "./client";

export function LogoutButton() {
  const [error, setError] = useState<string | null>(null);

  async function onClick() {
    try {
      await postJson("/auth/logout", undefined, true);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div>
      <button onClick={onClick}>Log out</button>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}`;

const VERIFY_REACT = `import { useState } from "react";
import type { FormEvent } from "react";
import { postJson } from "./client";

export function VerifyEmailForm() {
  const [token, setToken] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await postJson("/auth/verify", { token });
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <input value={token} onChange={(e) => setToken(e.target.value)} />
      {error ? <p role="alert">{error}</p> : null}
      <button type="submit">Verify email</button>
    </form>
  );
}`;

const RESET_REQUEST_REACT = `import { useState } from "react";
import type { FormEvent } from "react";
import { postJson } from "./client";

export function RequestPasswordResetForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await postJson("/auth/password/reset-request", { email });
      setSent(true);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <input value={email} onChange={(e) => setEmail(e.target.value)} />
      {sent ? <p>Check your inbox for a reset link.</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      <button type="submit">Send reset link</button>
    </form>
  );
}`;

const RESET_CONFIRM_REACT = `import { useState } from "react";
import type { FormEvent } from "react";
import { postJson } from "./client";

export function ResetPasswordForm() {
  const [token, setToken] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    try {
      await postJson("/auth/password/reset", {
        token,
        new_password: newPassword,
      });
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form onSubmit={onSubmit}>
      <input value={token} onChange={(e) => setToken(e.target.value)} />
      <input
        type="password"
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
      />
      {error ? <p role="alert">{error}</p> : null}
      <button type="submit">Reset password</button>
    </form>
  );
}`;

const ERROR_ENVELOPE = `{
  "code": "INVALID_CREDENTIALS",
  "message": "Invalid email or password"
}`;

const LOGIN_RESPONSE = `{
  "user_id": "550e8400-e29b-41d4-a716-446655440000"
}`;

const LOGIN_2FA_RESPONSE = `{
  "two_factor_required": true,
  "challenge_token": "<opaque-challenge-token>"
}`;

const MESSAGE_RESPONSE = `{
  "message": "email verified"
}`;

const CORE_CURL_EXAMPLES = `# Sign up
curl -sS -X POST http://localhost:3000/auth/signup \\
  -H 'Content-Type: application/json' \\
  -d '{"email":"user@example.com","password":"correct-horse-battery-staple"}'

# Login (persists sid + csrf_token cookies)
curl -sS -c cookies.txt -X POST http://localhost:3000/auth/login \\
  -H 'Content-Type: application/json' \\
  -d '{"email":"user@example.com","password":"correct-horse-battery-staple"}'

# Logout (requires the CSRF header for cookie auth)
curl -sS -b cookies.txt -X POST http://localhost:3000/auth/logout \\
  -H "X-CSRF-Token: $(grep csrf_token cookies.txt | awk '{print $7}')"

# Verify email
curl -sS -X POST http://localhost:3000/auth/verify \\
  -H 'Content-Type: application/json' \\
  -d '{"token":"<64-char-hex-verification-token>"}'

# Request a password reset
curl -sS -X POST http://localhost:3000/auth/password/reset-request \\
  -H 'Content-Type: application/json' \\
  -d '{"email":"user@example.com"}'

# Confirm a password reset
curl -sS -X POST http://localhost:3000/auth/password/reset \\
  -H 'Content-Type: application/json' \\
  -d '{"token":"<64-char-hex-reset-token>","new_password":"correct-horse-battery-staple"}'`;

export default function EndpointsCorePage() {
  return (
    <div>
      <PageHeader
        kicker="Reference"
        title="Core auth endpoints"
        lede="HTTP, Rust, and React contracts for signup, login, logout, email verification, and password reset under /auth."
      />

      <Section title="Route overview">
        <p>
          Defined in <code>src/handler/auth.rs</code>. Every route attaches{" "}
          <code>method_not_allowed</code> as its fallback, returning{" "}
          <StatusBadge status={405} label="Method Not Allowed" /> with an{" "}
          <code>Allow</code> header for unsupported HTTP methods.
        </p>
        <EndpointTable
          rows={[
            [
              "POST",
              "/auth/signup",
              "Public, no CSRF. Registers an account; anti-enumeration 200 OK.",
            ],
            [
              "POST",
              "/auth/login",
              "Public, no CSRF. Sets sid + csrf_token cookies, or returns a 2FA challenge.",
            ],
            [
              "POST",
              "/auth/logout",
              "Optional session, CSRF required. Revokes the session and clears cookies.",
            ],
            [
              "POST",
              "/auth/verify",
              "Public, no CSRF. Consumes a 64-char hex email verification token.",
            ],
            [
              "POST",
              "/auth/verify/resend",
              "Public, no CSRF. Reissues a single live verification link without revealing whether the address is registered (requires a transactional store).",
            ],
            [
              "POST",
              "/auth/password/reset-request",
              "Public, no CSRF. Anti-enumeration 200 OK.",
            ],
            [
              "POST",
              "/auth/password/reset",
              "Public, no CSRF. Consumes a reset token and sets a new password.",
            ],
          ]}
        />
        <Callout variant="info" title="CSRF applies to logout only">
          <p>
            Of these six routes, only <code>/auth/logout</code> sits behind{" "}
            <code>csrf_middleware</code>. The other five are public and
            unauthenticated, so they carry no session-bound CSRF token.
          </p>
        </Callout>
      </Section>

      <Section title="Router wiring">
        <p>
          <code>Auth</code> builds the router from a <code>Config</code> or an
          existing <code>AppState</code>. Both paths end in the same auth router,
          nested at <code>/auth</code>.
        </p>
        <Code code={ROUTER_WIRING} lang="rust" />
      </Section>

      <Section title="React client">
        <p>
          All calls use <code>credentials: &quot;include&quot;</code> so the browser sends
          the session cookie. Only logout attaches <code>X-CSRF-Token</code>, read from the
          non-HttpOnly <code>csrf_token</code> cookie.
        </p>
        <Code code={REACT_CLIENT} lang="tsx" />
      </Section>

      <Section title="Error envelope">
        <p>
          Every failure uses the same JSON shape: an <code>ErrorCode</code> serialized
          as <code>SCREAMING_SNAKE_CASE</code> plus a human message.
        </p>
        <Code code={ERROR_ENVELOPE} lang="json" />
        <KeyTable
          rows={[
            ["INVALID_CREDENTIALS", "401 Unauthorized. Wrong password or unknown email, with an identical response for both."],
            ["EMAIL_NOT_VERIFIED", "403 Forbidden. Login refused while require_email_verification is on."],
            ["INVALID_EMAIL", "400 Bad Request. Malformed email on signup or reset-request."],
            ["PASSWORD_TOO_SHORT / _LONG / _COMMON", "400 Bad Request. Password fails validation against the configured policy."],
            ["INVALID_TOKEN / TOKEN_EXPIRED", "400 Bad Request. Verification or reset token is malformed, unknown, or expired."],
            ["CSRF_TOKEN_MISSING / CSRF_TOKEN_INVALID", "403 Forbidden. Logout without matching cookie and header tokens."],
            ["RATE_LIMIT_EXCEEDED", "429 Too Many Requests. Retry-After is set on a lockout."],
            ["TWO_FACTOR_UNAVAILABLE", "503 Service Unavailable. The deployment cannot verify a second factor right now: the challenge could not be minted or the TOTP key is unavailable."],
          ]}
        />
      </Section>

      <Section title="POST /auth/signup">
        <p>
          Public, no CSRF. Validates the email and password, then creates the account.
          The response is always <StatusBadge status={200} label="OK" /> so a caller
          cannot tell whether the email already existed.
        </p>
        <Code
          syncKey="endpoints-core-language"
          tabs={[
            { label: "HTTP", lang: "http", code: SIGNUP_HTTP },
            { label: "Rust", lang: "rust", code: SIGNUP_RUST },
            { label: "React", lang: "tsx", code: SIGNUP_REACT },
          ]}
        />
      </Section>

      <Section title="POST /auth/login">
        <p>
          Public, no CSRF. On success it sets the <code>sid</code> session cookie
          (HttpOnly) and the <code>csrf_token</code> cookie (readable by JavaScript
          for double-submit CSRF). When 2FA is enabled it returns a{" "}
          <code>challenge_token</code> instead of a session. Login never returns{" "}
          <StatusBadge status={200} label="OK" /> without a credential (cookie,
          bearer token, or 2FA challenge), and the bare auth router carries a
          session service so password logins complete.
        </p>
        <Code
          syncKey="endpoints-core-language"
          tabs={[
            { label: "HTTP", lang: "http", code: LOGIN_HTTP },
            { label: "Rust", lang: "rust", code: LOGIN_RUST },
            { label: "React", lang: "tsx", code: LOGIN_REACT },
          ]}
        />
      </Section>

      <Section title="POST /auth/logout">
        <p>
          Optional session, CSRF required. The CSRF layer compares the{" "}
          <code>csrf_token</code> cookie and the <code>X-CSRF-Token</code> header
          against the session&apos;s stored token. A valid logout revokes the session
          and clears both cookies; an unauthenticated logout returns{" "}
          <StatusBadge status={204} label="No Content" /> without touching cookies.
          At service level, <code>AuthServiceImpl::logout</code> revokes the session
          row via <code>SessionService::revoke_by_hash</code> — fenced and idempotent,
          an absent token returns <code>Ok</code>, store errors propagate, and with no
          database backend feature compiled the call fails closed with{" "}
          <code>AppError::Internal</code>. The handler calls only this service
          method. Logout revokes every distinct session presented (cookie values
          or bearer token, up to 8 distinct values); presenting more than 8
          distinct values, or 2 distinct session cookie values without a bearer
          token, is rejected with <code>SessionInvalid</code> before any
          revocation.
        </p>
        <Code
          syncKey="endpoints-core-language"
          tabs={[
            { label: "HTTP", lang: "http", code: LOGOUT_HTTP },
            { label: "Rust", lang: "rust", code: LOGOUT_RUST },
            { label: "React", lang: "tsx", code: LOGOUT_REACT },
          ]}
        />
      </Section>

      <Section title="POST /auth/verify">
        <p>
          Public, no CSRF. Consumes a 64-character hex verification token and marks
          the email verified.
        </p>
        <Code
          syncKey="endpoints-core-language"
          tabs={[
            { label: "HTTP", lang: "http", code: VERIFY_HTTP },
            { label: "Rust", lang: "rust", code: VERIFY_RUST },
            { label: "React", lang: "tsx", code: VERIFY_REACT },
          ]}
        />
      </Section>

      <Section title="POST /auth/verify/resend">
        <p>
          Public, no CSRF. Reissues a single live verification link without
          revealing whether the address is registered. Resend requires a
          transactional store; on a non-transactional store it returns success
          without issuing a verification link.
        </p>
      </Section>

      <Section title="POST /auth/password/reset-request">
        <p>
          Public, no CSRF. Always returns <StatusBadge status={200} label="OK" />,
          whether or not the account exists, to avoid enumeration. Transaction
          storage failures are neutralized so responses do not leak account
          existence or internal errors; initial account lookup failures still
          propagate.
        </p>
        <Code
          syncKey="endpoints-core-language"
          tabs={[
            { label: "HTTP", lang: "http", code: RESET_REQUEST_HTTP },
            { label: "Rust", lang: "rust", code: RESET_REQUEST_RUST },
            { label: "React", lang: "tsx", code: RESET_REQUEST_REACT },
          ]}
        />
      </Section>

      <Section title="POST /auth/password/reset">
        <p>
          Public, no CSRF. Validates the reset token and the new password, then
          updates the credential and marks the account&apos;s email verified.
        </p>
        <Code
          syncKey="endpoints-core-language"
          tabs={[
            { label: "HTTP", lang: "http", code: RESET_CONFIRM_HTTP },
            { label: "Rust", lang: "rust", code: RESET_CONFIRM_RUST },
            { label: "React", lang: "tsx", code: RESET_CONFIRM_REACT },
          ]}
        />
      </Section>

      <Section title="Request & response schemas">
        <KeyTable
          rows={[
            ["SignupRequest", "email, password."],
            ["LoginRequest", "email, password."],
            ["VerifyEmailRequest", "token (64-char hex)."],
            ["PasswordResetRequest", "email."],
            ["PasswordResetConfirmRequest", "token (64-char hex), new_password."],
            ["LoginResponse", "Untagged enum: { user_id, token? } or { two_factor_required, challenge_token }."],
            ["MessageResponse", "Generic { message: string } payload used by signup, verify, password reset-request, and password reset; logout returns 204 with no body."],
          ]}
        />
        <JsonDrawer
          title="LoginResponse (Session)"
          status={200}
          statusLabel="OK"
          data={LOGIN_RESPONSE}
        />
        <JsonDrawer
          title="LoginResponse (TwoFactorRequired)"
          status={200}
          statusLabel="OK"
          data={LOGIN_2FA_RESPONSE}
        />
        <JsonDrawer
          title="MessageResponse"
          status={200}
          statusLabel="OK"
          data={MESSAGE_RESPONSE}
        />
      </Section>

      <Section title="Session routes">
        <p>
          Session lifecycle lives in <code>src/handler/session.rs</code> and is
          documented in depth on the Sessions page. All of these routes require
          authentication. CSRF middleware is mounted on all of them, but it is
          enforced only on mutating methods: GET, HEAD, OPTIONS, and TRACE bypass
          verification.
        </p>
        <EndpointTable
          rows={[
            ["GET, DELETE", "/auth/session", "Read or revoke the current session."],
            ["GET", "/auth/session/me", "Alias for GET /auth/session."],
            ["POST", "/auth/session/refresh", "Rotate the session and issue fresh cookies."],
            ["POST", "/auth/session/revoke", "Alias for DELETE /auth/session."],
            ["GET, DELETE", "/auth/sessions", "List or revoke all sessions for the user."],
            ["POST", "/auth/session/revoke-all", "Alias for DELETE /auth/sessions."],
          ]}
        />
      </Section>

      <Section title="cURL examples">
        <Code code={CORE_CURL_EXAMPLES} lang="bash" />
      </Section>
    </div>
  );
}
