import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const AUTH_CONSTRUCTORS = `use std::sync::Arc;
use metal_auth::{Auth, Config, NoopEmailSender};

async fn build_auth(cfg: Config) -> Result<Auth, metal_auth::AppError> {
    // Reads DATABASE_URL, BASE_URL, TOTP_ENCRYPTION_KEY, ... from the environment.
    let _from_env = Auth::from_env().await?;

    // Explicit Config with the default EmailDispatcher.
    let _from_cfg = Auth::new(cfg.clone()).await?;

    // Custom SharedEmailSender for the default dispatcher.
    let sender = Arc::new(NoopEmailSender);
    let _with_sender = Auth::with_email_sender(cfg, sender).await?;

    Ok(_from_cfg)
}`;

const AUTH_ROUTER_USAGE = `use metal_auth::Auth;

async fn serve(auth: Auth) -> Result<(), Box<dyn std::error::Error>> {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3000").await?;
    axum::serve(
        listener,
        auth.into_router()
            .into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .await?;
    Ok(())
}`;

const LOGIN_COOKIE_FLOW = `use axum::{
    http::{header, StatusCode},
    response::{IntoResponse, Response},
    Json,
};
use metal_auth::{
    auth::{
        models::{LoginRequest, LoginResponse},
        AuthServiceImpl,
    },
    session::cookie::{set_csrf_cookie, set_session_cookie},
    AppState,
};

// The cookie branch of POST /auth/login: verify, mint a session after re-checking
// the credential snapshot, set both cookies.
async fn login_and_set_cookies(
    auth: &AuthServiceImpl,
    state: &AppState,
    req: LoginRequest,
) -> Result<Response, metal_auth::AppError> {
    let proof = auth.login_with_proof(&req.email, &req.password).await?;
    let (session, raw_id) = state
        .session_service
        .create_session_checked(proof.user_id, &proof.credential_hash, "cookie", None, None)
        .await?;

    let mut response =
        (StatusCode::OK, Json(LoginResponse::new(proof.user_id))).into_response();
    response
        .headers_mut()
        .append(header::SET_COOKIE, set_session_cookie(&state.config, raw_id.as_str())?);
    if let Some(csrf) = session.csrf_token.as_deref() {
        response
            .headers_mut()
            .append(header::SET_COOKIE, set_csrf_cookie(&state.config, csrf)?);
    }
    Ok(response)
}`;

const LOGOUT_CSRF_FLOW = `use axum::{
    http::{header, HeaderMap, StatusCode},
    response::{IntoResponse, Response},
};
use metal_auth::{
    session::cookie::{clear_csrf_cookie, clear_session_cookie, read_session_cookie},
    AppState,
};

// csrf_middleware has already compared the csrf_token cookie and the
// X-CSRF-Token header against the session's stored token before this runs.
async fn logout_and_clear_cookies(
    state: &AppState,
    headers: &HeaderMap,
) -> Result<Response, metal_auth::AppError> {
    let Some(raw_id) = read_session_cookie(headers, &state.config.session.cookie_name) else {
        // Unauthenticated logout: 204, and no cookies are cleared.
        return Ok(StatusCode::NO_CONTENT.into_response());
    };

    // Single revocation path: AuthServiceImpl::logout -> SessionService::revoke_by_hash,
    // fenced and idempotent; absent token Ok, store errors propagate, and with no
    // database backend feature compiled it fails closed with AppError::Internal.
    state.auth_service.logout(&raw_id).await?;

    let mut response = StatusCode::NO_CONTENT.into_response();
    response
        .headers_mut()
        .append(header::SET_COOKIE, clear_session_cookie(&state.config)?);
    response
        .headers_mut()
        .append(header::SET_COOKIE, clear_csrf_cookie(&state.config)?);
    Ok(response)
}`;

const USE_AUTH = `import { useCallback, useState } from "react";

export interface ApiError {
  code: string;
  message: string;
}

function readCsrfToken(): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrf_token="));
  return match ? decodeURIComponent(match.slice("csrf_token=".length)) : null;
}

async function post<T>(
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
}

export function useAuth() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(
    async <T,>(task: () => Promise<T>): Promise<T | undefined> => {
      setLoading(true);
      setError(null);
      try {
        return await task();
      } catch (err) {
        setError((err as Error).message);
        return undefined;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  const signup = useCallback(
    (email: string, password: string) =>
      run(() => post("/auth/signup", { email, password })),
    [run],
  );

  const login = useCallback(
    (email: string, password: string) =>
      run(() => post("/auth/login", { email, password })),
    [run],
  );

  // Logout is the only call here that needs the CSRF header.
  const logout = useCallback(
    () => run(() => post("/auth/logout", undefined, true)),
    [run],
  );

  const verifyEmail = useCallback(
    (token: string) => run(() => post("/auth/verify", { token })),
    [run],
  );

  const requestPasswordReset = useCallback(
    (email: string) =>
      run(() => post("/auth/password/reset-request", { email })),
    [run],
  );

  const resetPassword = useCallback(
    (token: string, newPassword: string) =>
      run(() =>
        post("/auth/password/reset", { token, new_password: newPassword }),
      ),
    [run],
  );

  return {
    loading,
    error,
    signup,
    login,
    logout,
    verifyEmail,
    requestPasswordReset,
    resetPassword,
  };
}`;

const AUTH_SERVICE_USAGE = `use metal_auth::{AuthService, AuthServiceImpl};

async fn register_and_login(
    service: &AuthServiceImpl,
    email: &str,
    password: &str,
) -> Result<(), metal_auth::AppError> {
    let _user = service.signup(email, password).await?;
    let _login = service.login(email, password).await?;
    Ok(())
}`;

export default function CoreAuthPage() {
  return (
    <div>
      <PageHeader
        kicker="Authentication"
        title="Core auth"
        lede="The Auth facade, the cookie-issuing login and CSRF-guarded logout flows, and the underlying service types."
      />

      <Section title="The Auth facade">
        <p>
          <code>Auth</code> is the main entry point in{" "}
          <code>metal_auth::auth</code>. It owns the configured Axum{" "}
          <code>Router</code> and exposes constructors for environment-based,
          programmatic, and custom-state setups.
        </p>
        <KeyTable
          rows={[
            ["Auth::from_env()", "Reads Config::from_env(), validates it, connects the configured backend, and builds the router."],
            ["Auth::new(cfg)", "Builds Auth from an explicit Config using the default EmailDispatcher."],
            ["Auth::with_email_sender(cfg, sender)", "Builds Auth with a custom SharedEmailSender wired into the EmailDispatcher."],
            ["Auth::with_dispatcher(cfg, dispatcher)", "Builds Auth with an explicit Arc<EmailDispatcher>."],
            ["Auth::from_state(state)", "Validates state.config and builds the router from an existing AppState."],
            ["auth.into_router() / auth.router()", "Consumes Auth to return the inner Router, or clones it."],
          ]}
        />
        <Code code={AUTH_CONSTRUCTORS} lang="rust" />
      </Section>

      <Section title="Serving the router">
        <p>
          Use <code>into_router()</code> when handing the router to{" "}
          <code>axum::serve</code>. Pair it with{" "}
          <code>into_make_service_with_connect_info::&lt;std::net::SocketAddr&gt;()</code>{" "}
          so per-IP rate limiting sees the peer address.
        </p>
        <Code code={AUTH_ROUTER_USAGE} lang="rust" />
      </Section>

      <Section title="Login and session cookies">
        <p>
          Login verifies the password with <code>login_with_proof</code>, then mints a
          session. The response carries two cookies: an HttpOnly <code>sid</code> session
          cookie and a JavaScript-readable <code>csrf_token</code> cookie. The session
          cookie is set by login, session refresh, TOTP redemption, and the OAuth
          callback; <code>/auth/verify</code> sets none.
        </p>
        <Code code={LOGIN_COOKIE_FLOW} lang="rust" />
      </Section>

      <Section title="Logout and CSRF">
        <p>
          Logout is the only core auth route behind <code>csrf_middleware</code>. It uses
          the double-submit pattern: the <code>csrf_token</code> cookie and the{" "}
          <code>X-CSRF-Token</code> header must both equal the token stored on the session.
          On success the handler revokes the session and clears both cookies.
          At service level, <code>AuthServiceImpl::logout</code> is the single
          revocation path: it revokes via <code>SessionService::revoke_by_hash</code>,
          fenced and idempotent, an absent token returns <code>Ok</code>, store errors
          propagate, and with no database backend feature compiled the call fails
          closed with <code>AppError::Internal</code>.
        </p>
        <Code code={LOGOUT_CSRF_FLOW} lang="rust" />
      </Section>

      <Section title="React: useAuth hook">
        <p>
          One hook wraps every core call. Each request uses{" "}
          <code>credentials: &quot;include&quot;</code>; only <code>logout</code> attaches{" "}
          <code>X-CSRF-Token</code>, read from the <code>csrf_token</code> cookie. Errors
          surface as <code>code: message</code>.
        </p>
        <Code code={USE_AUTH} lang="tsx" />
      </Section>

      <Section title="Cookie helpers">
        <p>
          Cookie issuance and clearing are centralized in{" "}
          <code>metal_auth::session::cookie</code>: <code>set_session_cookie</code>,{" "}
          <code>set_csrf_cookie</code>, and their <code>clear_*</code> counterparts. The{" "}
          <code>sid</code> cookie is HttpOnly; <code>csrf_token</code> is deliberately
          readable by client JavaScript so the double-submit header can be sent.
        </p>
      </Section>

      <Section title="Service and model types">
        <p>
          Underneath the HTTP handlers, <code>metal_auth::auth</code> re-exports the core
          service trait and response models:
        </p>
        <KeyTable
          rows={[
            ["AuthService / AuthServiceImpl", "Async trait and default implementation backing signup, login, verification, and password reset."],
            ["AuthenticatedLogin", "Result of a successful credential check: user id plus the verified credential hash."],
            ["UserResponse", "Public user representation returned by auth and session endpoints."],
            ["auth_routes", "Router builder for mounting auth handlers directly when composing custom Axum routers."],
          ]}
        />
        <Code code={AUTH_SERVICE_USAGE} lang="rust" />
        <Callout title="TOTP key requirement on auth_routes vs create_router" variant="warning">
          <p>
            Both <code>auth_routes</code> and <code>create_router</code> fail at startup if{" "}
            <code>Config.totp</code> lacks a valid encryption key. Because{" "}
            <code>auth_routes</code> mounts no session service and no{" "}
            <code>/totp/verify</code> or <code>/totp/backup</code> routes, it cannot redeem
            TOTP challenges. Serve 2FA flows through <code>routes_with_app_state</code> or{" "}
            <code>create_router</code>.
          </p>
        </Callout>
      </Section>

      <Section title="Password security and anti-enumeration">
        <p>
          Passwords are hashed with Argon2id and verified in constant time. Common or
          breached passwords are rejected by the built-in blocklist, and{" "}
          <code>require_email_verification</code> defaults to <code>false</code> unless
          enabled in configuration.
        </p>
        <KeyTable
          rows={[
            ["Argon2id", "Memory-hard password hashing with per-user random salts."],
            ["Constant-time verify", "Prevents timing side-channels during hash comparison."],
            ["Dummy work on unknown email", "Login and reset-request perform equivalent Argon2id work when an email is not found, eliminating timing-based account enumeration."],
          ]}
        />
      </Section>
    </div>
  );
}
