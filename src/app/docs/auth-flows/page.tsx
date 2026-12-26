import { Callout, Code, JsonDrawer, KeyTable, PageHeader, Section } from "@/components";

const SIGNUP_REQUEST = `POST /auth/signup
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "correct-horse-battery-staple"
}`;

const LOGIN_REQUEST = `POST /auth/login
Content-Type: application/json

{
  "email": "user@example.com",
  "password": "correct-horse-battery-staple"
}`;

const LOGOUT_REQUEST = `POST /auth/logout
Cookie: sid=<opaque-token>; csrf_token=<csrf-token>
X-CSRF-Token: <csrf-token>`;

const VERIFY_REQUEST = `POST /auth/verify
Content-Type: application/json

{
  "token": "<verification-token>"
}`;

const RESET_REQUEST = `POST /auth/password/reset-request
Content-Type: application/json

{
  "email": "user@example.com"
}`;

const RESET_CONFIRM = `POST /auth/password/reset
Content-Type: application/json

{
  "token": "<reset-token>",
  "new_password": "new-correct-horse-battery-staple"
}`;

const SIGNUP_CURL = `curl -sS -X POST http://localhost:3000/auth/signup \\
  -H 'Content-Type: application/json' \\
  -d '{"email":"user@example.com","password":"correct-horse-battery-staple"}'`;

const VERIFY_CURL = `curl -sS -X POST http://localhost:3000/auth/verify \\
  -H 'Content-Type: application/json' \\
  -d '{"token":"<verification-token>"}'`;

const LOGIN_CURL = `curl -sS -c cookies.txt -X POST http://localhost:3000/auth/login \\
  -H 'Content-Type: application/json' \\
  -d '{"email":"user@example.com","password":"correct-horse-battery-staple"}'`;

const LOGIN_BEARER_CURL = `curl -sS -X POST http://localhost:3000/auth/login \\
  -H 'Content-Type: application/json' \\
  -H 'X-Auth-Type: bearer' \\
  -d '{"email":"user@example.com","password":"correct-horse-battery-staple"}'`;

const TOTP_VERIFY_CURL = `curl -sS -c cookies.txt -X POST http://localhost:3000/auth/totp/verify \\
  -H 'Content-Type: application/json' \\
  -d '{"challenge_token":"<challenge-token>","code":"123456"}'`;

const OAUTH_START_CURL = `curl -sS -i -b cookies.txt -c oauth-state.txt -X POST http://localhost:3000/auth/oauth/github \\
  -H 'X-CSRF-Token: <csrf-token>'`;

const SIGNUP_RESPONSE_DATA = {
  message: "if this email is new, a verification link has been sent",
};

const VERIFY_RESPONSE_DATA = {
  message: "email verified",
};

const LOGIN_COOKIE_RESPONSE_DATA = {
  user_id: "550e8400-e29b-41d4-a716-446655440000",
};

const LOGIN_BEARER_RESPONSE_DATA = {
  user_id: "550e8400-e29b-41d4-a716-446655440000",
  token: "<opaque-session-token>",
};

const LOGIN_TOTP_CHALLENGE_DATA = {
  two_factor_required: true,
  challenge_token: "<ephemeral-challenge-token>",
};

const ERROR_RESPONSE_DATA = {
  code: "INVALID_CREDENTIALS",
  message: "Invalid email or password",
};

const LOGOUT_CURL = `curl -sS -b cookies.txt -X POST http://localhost:3000/auth/logout \\
  -H 'X-CSRF-Token: <csrf-token>'`;

const RESET_REQUEST_CURL = `curl -sS -X POST http://localhost:3000/auth/password/reset-request \\
  -H 'Content-Type: application/json' \\
  -d '{"email":"user@example.com"}'`;

const RESET_CONFIRM_CURL = `curl -sS -X POST http://localhost:3000/auth/password/reset \\
  -H 'Content-Type: application/json' \\
  -d '{"token":"<reset-token>","new_password":"new-correct-horse-battery-staple"}'`;

const SIGNUP_VERIFY_LOGIN_RUST = `use metal_auth::{AppError, AppState};

async fn signup_verify_login(
    state: &AppState,
    email: &str,
    password: &str,
    verification_token: &str,
) -> Result<(), AppError> {
    // 200 {"message": ...} for new and existing emails alike (anti-enumeration).
    state.auth_service.signup(email, password).await?;
    state.auth_service.verify_email(verification_token).await?;

    // login_with_proof keeps the verified Argon2id hash, so session creation
    // can reject a password reset that committed in between.
    let proof = state.auth_service.login_with_proof(email, password).await?;
    let (session, raw_token) = state
        .session_service
        .create_session_checked(proof.user_id, &proof.credential_hash, "cookie", None, None)
        .await?;

    // session.token_hash is the stored SHA-256 digest; raw_token is the secret
    // transport token. Never persist or log the raw token.
    println!("session {}", session.token_hash);
    let _ = raw_token;
    Ok(())
}`;

const SIGNUP_VERIFY_LOGIN_REACT = `type LoginResponse =
  | { user_id: string; token?: string }
  | { two_factor_required: true; challenge_token: string };

interface SessionInfoResponse {
  session_id: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
  session_type: string;
}

async function signupVerifyLogin(
  email: string,
  password: string,
  verificationToken: string,
) {
  await fetch("/auth/signup", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  await fetch("/auth/verify", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: verificationToken }),
  });

  const res = await fetch("/auth/login", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  // A 401 is the { code, message } envelope, not a LoginResponse.
  if (!res.ok) {
    const err = (await res.json()) as { code: string; message: string };
    throw new Error(err.code + ": " + err.message);
  }

  const data = (await res.json()) as LoginResponse;

  // 2FA enabled: no session yet, hand the challenge to the TOTP form.
  if ("two_factor_required" in data) return data;

  // Cookie login already set the session; read it back.
  const me = await fetch("/auth/session/me", { credentials: "include" });
  return (await me.json()) as SessionInfoResponse;
}`;

const TOTP_CHALLENGE_RUST = `use metal_auth::{AppError, AppState};

async fn check_challenge(
    state: &AppState,
    challenge_token: &str,
    code: &str,
    client_ip: &str,
) -> Result<(), AppError> {
    // Non-destructive peek at the challenge: returns the user without consuming it.
    let user_id = state
        .totp_service
        .validate_two_factor_token(challenge_token)
        .await?;

    // Records the used code (replay guard) and checks the TOTP window.
    state.totp_service.verify_totp(user_id, code, client_ip).await?;

    // Consuming the challenge and minting the session happen together inside
    // the handler transaction; POST /auth/totp/verify is the supported entry.
    Ok(())
}`;

const TOTP_CHALLENGE_REACT = `interface LoginResponse {
  user_id: string;
  token?: string;
}

async function verifyTotp(challengeToken: string, code: string) {
  const res = await fetch("/auth/totp/verify", {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challenge_token: challengeToken, code }),
  });

  if (!res.ok) {
    const err = (await res.json()) as { code: string; message: string };
    throw new Error(err.code + ": " + err.message);
  }

  // Same body as login: user_id, plus token for bearer clients.
  const data = (await res.json()) as LoginResponse;
  const me = await fetch("/auth/session/me", { credentials: "include" });
  return { login: data, session: await me.json() };
}`;

const OAUTH_FLOW_RUST = `use metal_auth::{AppError, AppState, OAuthCallbackOutcome};

async fn oauth_start_and_callback(
    state: &AppState,
    code: &str,
    state_param: &str,
    state_cookie: Option<&str>,
) -> Result<(), AppError> {
    // Start: returns (provider authorization URL, OAuth state Set-Cookie header).
    let (authorization_url, set_state_cookie) =
        state.oauth_service.initiate_flow("github", None)?;
    println!("redirect the browser to {authorization_url}");

    // Callback: the service verifies state/PKCE and returns the full outcome.
    let outcome = state
        .oauth_service
        .handle_callback_extended(
            "github",
            code,
            state_param,
            state_cookie,
            "cookie",
            None,
            None,
        )
        .await?;

    match outcome {
        OAuthCallbackOutcome::Login(result) => {
            // result.session / result.raw_token / result.redirect_url
            println!("session {}", result.session.token_hash);
        }
        OAuthCallbackOutcome::TwoFactorRequired { redirect_url, .. } => {
            // Browser flow: the handler 302s to the sanitized destination with
            // the challenge in a short-lived HttpOnly totp_challenge cookie
            // (Path=/, Max-Age from the challenge TTL); the token never enters
            // the Location header. The service outcome still carries it
            // server-side; the handler sets the cookie.
            println!("2FA required, continue at {redirect_url}");
        }
        OAuthCallbackOutcome::Linked { redirect_url, .. } => {
            println!("account linked, back to {redirect_url}");
        }
        // The enum is #[non_exhaustive]: downstream matches need a wildcard
        // arm even when every current variant is listed.
        _ => {
            println!("unhandled OAuth outcome");
        }
    }

    let _ = set_state_cookie;
    Ok(())
}`;

const OAUTH_FLOW_REACT = `import { useEffect, useState } from "react";

interface SessionInfoResponse {
  session_id: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
  session_type: string;
}

// Start: a top-level form POST. A navigation request takes the
// redirect arm, answering 302 to the provider, so the browser
// itself must make the request and follow it; a fetch cannot
// navigate, and a manual-redirect response hides the Location.
// JSON clients (Accept: application/json as an exact media
// range, multi-field OK, or x-auth-type: bearer) instead get
// 200 {"authorize_url": ...} with the same state cookie, and
// navigate to it.
// Login initiation is public with no ambient cookies, which the CSRF
// middleware passes through.
export function startOAuth() {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/auth/oauth/github";
  document.body.appendChild(form);
  form.submit();
}

// Callback page only: the server has already set the session cookie (or, when
// 2FA is pending, the HttpOnly totp_challenge cookie) and redirected. No hash
// parsing, no token extraction, no client-side token storage: verification is
// a credentialed POST whose body carries only the code.
export function useOAuthCallback(code: string) {
  const [session, setSession] = useState<SessionInfoResponse | null>(null);

  useEffect(() => {
    async function finish() {
      if (code) {
        await fetch("/auth/totp/verify", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code }),
        });
      }

      const me = await fetch("/auth/session/me", { credentials: "include" });
      if (me.ok) setSession((await me.json()) as SessionInfoResponse);
    }

    void finish();
  }, [code]);

  return session;
}`;

export default function AuthFlowsPage() {
  return (
    <div>
      <PageHeader
        kicker="Authentication"
        title="Auth flows"
        lede="Built-in HTTP endpoints for signup, login, logout, email verification, and password reset, with Rust and React clients for each flow."
      />
      <Section title="Route mounting">
        <p>
          <code>Auth::into_router()</code> nests the full auth, session, TOTP,
          and OAuth router at <code>/auth</code>. The OAuth router is nested a
          second time at <code>/api/auth</code>, so OAuth endpoints resolve
          under both prefixes; every other auth endpoint resolves only under{" "}
          <code>/auth</code>. Endpoints reject unsupported HTTP methods with{" "}
          <code>405 Method Not Allowed</code> via a method fallback.
        </p>
        <KeyTable
          rows={[
            ["POST /auth/signup", "Create an account, hash the password with Argon2id, and dispatch a verification email."],
            ["POST /auth/login", "Verify credentials, create a session (or return a TOTP challenge if 2FA is enabled), and set session/CSRF cookies."],
            ["POST /auth/logout", "Revoke the active session and clear cookies. Protected by csrf_middleware."],
            ["POST /auth/verify", "Consume an email verification token and mark the user as verified."],
            ["POST /auth/password/reset-request", "Issue a password reset token and dispatch a reset email with anti-enumeration timing."],
            ["POST /auth/password/reset", "Consume a password reset token, update the Argon2id hash, and revoke existing sessions."],
          ]}
        />
      </Section>
      <Section title="Signup and verification">
        <p>
          <code>POST /auth/signup</code> validates the email and password, hashes
          the password with Argon2id, and creates the user record. When an email
          sender or outbox dispatcher is configured, it enqueues a verification
          email containing a single-use token. The response is always{" "}
          <code>200</code> with a message, whether or not the address is new.
        </p>
        <Code
          tabs={[
            { label: "HTTP", lang: "http", code: SIGNUP_REQUEST },
            { label: "cURL", lang: "bash", code: SIGNUP_CURL },
          ]}
        />
        <JsonDrawer title="Signup response" status={200} data={SIGNUP_RESPONSE_DATA} />
        <p>
          To complete verification, the client submits the token to{" "}
          <code>POST /auth/verify</code>.
        </p>
        <Code
          tabs={[
            { label: "HTTP", lang: "http", code: VERIFY_REQUEST },
            { label: "cURL", lang: "bash", code: VERIFY_CURL },
          ]}
        />
        <JsonDrawer title="Verify response" status={200} data={VERIFY_RESPONSE_DATA} />
        <Callout title="Anti-enumeration">
          <p>
            Signup, login, and password reset request handlers normalize error
            responses and timing so callers cannot probe whether an email
            address is already registered.
          </p>
        </Callout>
      </Section>
      <Section title="Login and logout">
        <p>
          <code>POST /auth/login</code> verifies the password against the stored
          Argon2id hash. On success without 2FA it creates a session and returns{" "}
          <code>{"{ user_id }"}</code>, with <code>{"{ user_id, token }"}</code>{" "}
          for bearer clients, and sets the session and CSRF cookies for cookie
          clients. If the user has TOTP enabled, login returns{" "}
          <code>{"{ two_factor_required: true, challenge_token }"}</code>{" "}
          instead of a session.
        </p>
        <Code
          tabs={[
            { label: "HTTP", lang: "http", code: LOGIN_REQUEST },
            { label: "cURL (cookie)", lang: "bash", code: LOGIN_CURL },
            { label: "cURL (bearer)", lang: "bash", code: LOGIN_BEARER_CURL },
          ]}
        />
        <JsonDrawer title="Login response (cookie)" status={200} data={LOGIN_COOKIE_RESPONSE_DATA} />
        <JsonDrawer title="Login response (bearer)" status={200} data={LOGIN_BEARER_RESPONSE_DATA} />
        <JsonDrawer title="Login TOTP challenge" status={200} data={LOGIN_TOTP_CHALLENGE_DATA} />
        <JsonDrawer title="ErrorResponse envelope" status={401} data={ERROR_RESPONSE_DATA} />
        <p>
          When <code>two_factor_required</code> is <code>true</code>, redeem the{" "}
          <code>challenge_token</code> at <code>POST /auth/totp/verify</code>{" "}
          (or <code>POST /auth/totp/backup</code>) to complete login and mint
          the session.
        </p>
        <Code
          tabs={[
            { label: "cURL (TOTP verify)", lang: "bash", code: TOTP_VERIFY_CURL },
          ]}
        />
        <p>
          <code>POST /auth/logout</code> returns <code>204 No Content</code>.
          With a valid session it revokes it and clears the cookies; without
          one it still returns <code>204</code> but sets no cookies. Cookie
          callers pass through <code>csrf_middleware</code>, so they must
          include the matching <code>X-CSRF-Token</code> header.
        </p>
        <Code
          tabs={[
            { label: "HTTP", lang: "http", code: LOGOUT_REQUEST },
            { label: "cURL", lang: "bash", code: LOGOUT_CURL },
          ]}
        />
        <Callout variant="note" title="Session cookie name">
          <p>
            The examples use <code>sid</code>, the default session cookie name.
            Set <code>SESSION_COOKIE_NAME</code> to change it; the CSRF cookie is
            always <code>csrf_token</code>.
          </p>
        </Callout>
      </Section>
      <Section title="Password reset">
        <p>
          Password reset is a two-step flow. First,{" "}
          <code>POST /auth/password/reset-request</code> accepts an email address
          and always returns a generic success response even if no matching
          account exists.
        </p>
        <Code
          tabs={[
            { label: "HTTP", lang: "http", code: RESET_REQUEST },
            { label: "cURL", lang: "bash", code: RESET_REQUEST_CURL },
          ]}
        />
        <p>
          Next, <code>POST /auth/password/reset</code> consumes the token, updates
          the password hash, and invalidates active sessions for that user.
        </p>
        <Code
          tabs={[
            { label: "HTTP", lang: "http", code: RESET_CONFIRM },
            { label: "cURL", lang: "bash", code: RESET_CONFIRM_CURL },
          ]}
        />
      </Section>
      <Section title="End-to-end flows: Rust and React">
        <p>
          Each flow pairs a Rust server-side snippet with a React client that
          speaks the same HTTP API. All three pairs share one <code>syncKey</code>{" "}
          with the labels <code>Rust</code> and <code>React</code>, so the
          language you pick follows you from flow to flow.
        </p>
        <p>
          <strong>Signup, verify, login, session.</strong> The Rust side calls
          the services directly; the React side drives the HTTP endpoints and
          reads the session back from <code>GET /auth/session/me</code>.
        </p>
        <Code
          syncKey="auth-flows-language"
          tabs={[
            { label: "Rust", lang: "rust", code: SIGNUP_VERIFY_LOGIN_RUST },
            { label: "React", lang: "tsx", code: SIGNUP_VERIFY_LOGIN_REACT },
          ]}
        />
        <p>
          <strong>Login with TOTP challenge.</strong> Login hands back a
          challenge instead of a session. Redeem it at{" "}
          <code>POST /auth/totp/verify</code>; the handler consumes the challenge
          and mints the session in one transaction.
        </p>
        <Code
          syncKey="auth-flows-language"
          tabs={[
            { label: "Rust", lang: "rust", code: TOTP_CHALLENGE_RUST },
            { label: "React", lang: "tsx", code: TOTP_CHALLENGE_REACT },
          ]}
        />
        <p>
          <strong>OAuth start, callback, session.</strong> The browser starts at{" "}
          <code>POST /auth/oauth/&#123;provider&#125;</code>; the provider returns
          to <code>GET /auth/oauth/&#123;provider&#125;/callback</code>. If the
          callback requires 2FA, the browser is redirected to the sanitized
          destination with the challenge in a short-lived HttpOnly{" "}
          <code>totp_challenge</code> cookie; the token never appears in the
          redirect URL. The public service surface exposes the flow, while
          cookie wiring stays in the handler.
        </p>
        <Code
          tabs={[
            { label: "HTTP", lang: "http", code: OAUTH_START_CURL },
          ]}
        />
        <Code
          syncKey="auth-flows-language"
          tabs={[
            { label: "Rust", lang: "rust", code: OAUTH_FLOW_RUST },
            { label: "React", lang: "tsx", code: OAUTH_FLOW_REACT },
          ]}
        />
      </Section>
      <Section title="React full-stack integration">
        <p>
          Cookie-mode React client wiring with{" "}
          <code className="font-mono text-[13px] text-zinc-200 light:text-zinc-800">
            credentials: &quot;include&quot;
          </code>
          ,{" "}
          <code className="font-mono text-[13px] text-zinc-200 light:text-zinc-800">
            X-CSRF-Token
          </code>{" "}
          read from the{" "}
          <code className="font-mono text-[13px] text-zinc-200 light:text-zinc-800">
            csrf_token
          </code>{" "}
          cookie on state-changing requests, typed{" "}
          <code className="font-mono text-[13px] text-zinc-200 light:text-zinc-800">
            {"{ code, message }"}
          </code>{" "}
          error parsing, and TOTP challenge handoff.
        </p>
        <Code
          syncKey="auth-flows-react"
          tabs={[
            {
              label: "AuthProvider",
              lang: "tsx",
              filename: "AuthProvider.tsx",
              code: `import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ReactNode } from "react";

export interface ApiErrorPayload {
  code: string;
  message: string;
}

export interface SessionInfo {
  session_id: string;
  created_at: string;
  last_active_at: string;
  expires_at: string;
  session_type: string;
}

interface AuthContextValue {
  session: SessionInfo | null;
  loading: boolean;
  refreshSession: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function readCsrfCookie(): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrf_token="));
  return match ? decodeURIComponent(match.slice("csrf_token=".length)) : null;
}

export async function parseApiError(res: Response): Promise<ApiErrorPayload> {
  try {
    const body = (await res.json()) as Partial<ApiErrorPayload>;
    return {
      code: typeof body.code === "string" ? body.code : "UNKNOWN_ERROR",
      message: typeof body.message === "string" ? body.message : res.statusText,
    };
  } catch {
    return { code: "UNKNOWN_ERROR", message: res.statusText };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    const res = await fetch("/auth/session", { credentials: "include" });
    if (!res.ok) {
      setSession(null);
      setLoading(false);
      return;
    }
    const data = (await res.json()) as SessionInfo;
    setSession(data);
    setLoading(false);
  }, []);

  const logout = useCallback(async () => {
    const headers: Record<string, string> = {};
    const csrfToken = readCsrfCookie();
    if (csrfToken) headers["X-CSRF-Token"] = csrfToken;

    const res = await fetch("/auth/logout", {
      method: "POST",
      credentials: "include",
      headers,
    });
    if (!res.ok) {
      const err = await parseApiError(res);
      throw new Error(\`\${err.code}: \${err.message}\`);
    }
    setSession(null);
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  return (
    <AuthContext.Provider value={{ session, loading, refreshSession, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}`,
            },
            {
              label: "LoginForm",
              lang: "tsx",
              filename: "LoginForm.tsx",
              code: `import { useState } from "react";
import { parseApiError, useAuth } from "./AuthProvider";

type LoginSuccessResponse =
  | { user_id: string; token?: string }
  | { two_factor_required: true; challenge_token: string };

export function LoginForm({
  onChallenge,
}: {
  onChallenge: (challengeToken: string) => void;
}) {
  const { refreshSession } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/auth/login", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const err = await parseApiError(res);
        setError(\`\${err.code}: \${err.message}\`);
        return;
      }

      const data = (await res.json()) as LoginSuccessResponse;
      if ("two_factor_required" in data) {
        onChallenge(data.challenge_token);
        return;
      }

      await refreshSession();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        required
      />
      {error && <p role="alert">{error}</p>}
      <button type="submit" disabled={submitting}>
        {submitting ? "Signing in..." : "Sign in"}
      </button>
    </form>
  );
}`,
            },
            {
              label: "SignupForm",
              lang: "tsx",
              filename: "SignupForm.tsx",
              code: `import { useState } from "react";
import { parseApiError } from "./AuthProvider";

interface SignupResponse {
  message: string;
}

export function SignupForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);

    try {
      const res = await fetch("/auth/signup", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const err = await parseApiError(res);
        setError(\`\${err.code}: \${err.message}\`);
        return;
      }
      const data = (await res.json()) as SignupResponse;
      setNotice(data.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit}>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      <input
        type="password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        minLength={8}
        required
      />
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <button type="submit" disabled={submitting}>
        {submitting ? "Creating account..." : "Create account"}
      </button>
    </form>
  );
}`,
            },
            {
              label: "LogoutButton",
              lang: "tsx",
              filename: "LogoutButton.tsx",
              code: `import { useState } from "react";
import { useAuth } from "./AuthProvider";

export function LogoutButton({ onLoggedOut }: { onLoggedOut?: () => void }) {
  const { logout } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleClick() {
    setError(null);
    setPending(true);
    try {
      await logout();
      onLoggedOut?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Logout failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <div>
      <button type="button" onClick={handleClick} disabled={pending}>
        {pending ? "Signing out..." : "Sign out"}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}`,
            },
            {
              label: "PasswordReset",
              lang: "tsx",
              filename: "PasswordResetForms.tsx",
              code: `import { useState } from "react";
import { parseApiError } from "./AuthProvider";

export function PasswordResetRequestForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleRequest(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/auth/password/reset-request", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    if (!res.ok) {
      const err = await parseApiError(res);
      setError(\`\${err.code}: \${err.message}\`);
      return;
    }
    // Anti-enumeration: 200 is returned whether or not the account exists.
    const data = (await res.json()) as { message: string };
    setStatus(data.message);
  }

  return (
    <form onSubmit={handleRequest}>
      <input
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        required
      />
      {error && <p role="alert">{error}</p>}
      {status && <p role="status">{status}</p>}
      <button type="submit">Send reset link</button>
    </form>
  );
}

export function PasswordResetConfirmForm({
  token,
  onReset,
}: {
  token: string;
  onReset: () => void;
}) {
  const [newPassword, setNewPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function handleConfirm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const res = await fetch("/auth/password/reset", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, new_password: newPassword }),
    });
    if (!res.ok) {
      const err = await parseApiError(res);
      setError(\`\${err.code}: \${err.message}\`);
      return;
    }
    onReset();
  }

  return (
    <form onSubmit={handleConfirm}>
      <input
        type="password"
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        minLength={8}
        required
      />
      {error && <p role="alert">{error}</p>}
      <button type="submit">Update password</button>
    </form>
  );
}`,
            },
          ]}
        />
      </Section>
    </div>
  );
}
