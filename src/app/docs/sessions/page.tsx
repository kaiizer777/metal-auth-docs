import Link from "next/link";

import { Callout, Code, JsonDrawer, KeyTable, PageHeader, Section } from "@/components";

const SESSION_PRIMITIVES = `use metal_auth::session::{generate_session_id, hash_session_id};

fn create_token_pair() -> (String, String) {
    // 32-byte CSPRNG -> 64-character lowercase hex string
    let raw_token = generate_session_id();
    // Deterministic SHA-256 hex digest stored in the database
    let token_hash = hash_session_id(&raw_token);
    (raw_token, token_hash)
}`;

const SESSION_SERVICE_RS = `use std::sync::Arc;
use metal_auth::{AppState, Config, DatabaseStore, SessionService};

fn build_session_service(
    store: Arc<dyn DatabaseStore>,
    config: Arc<Config>,
) -> SessionService {
    // Synchronous constructor: the store and config are injected.
    // Never pass a raw connection pool.
    SessionService::new(store, config)
}

fn mount_session_routes(state: AppState) -> axum::Router {
    // session_routes already layers require_auth and csrf_middleware.
    // Merge it as-is; create_router nests the auth router at /auth.
    axum::Router::new().merge(metal_auth::session_routes(state))
}`;

const SESSION_COOKIE_HELPERS_RS = `use axum::http::{HeaderMap, HeaderValue};
use metal_auth::{
    session::cookie::{
        clear_csrf_cookie, clear_session_cookie, read_session_cookie,
        set_csrf_cookie, set_session_cookie,
    },
    Config,
};

fn issue_session_cookies(
    config: &Config,
    raw_session_id: &str,
    csrf_token: &str,
) -> Result<Vec<HeaderValue>, metal_auth::AppError> {
    // Session cookie: HttpOnly is unconditional.
    // CSRF cookie: intentionally NOT HttpOnly so client JS can read it.
    Ok(vec![
        set_session_cookie(config, raw_session_id)?,
        set_csrf_cookie(config, csrf_token)?,
    ])
}

fn clear_all_cookies(config: &Config) -> Result<Vec<HeaderValue>, metal_auth::AppError> {
    Ok(vec![clear_session_cookie(config)?, clear_csrf_cookie(config)?])
}

fn presented_session(headers: &HeaderMap, config: &Config) -> Option<String> {
    read_session_cookie(headers, &config.session.cookie_name)
}`;

const SESSION_LIFECYCLE_RS = `use uuid::Uuid;
use metal_auth::SessionService;

async fn create(
    service: &SessionService,
    user_id: Uuid,
) -> Result<String, metal_auth::AppError> {
    let (_session, raw_id) = service
        .create_session(user_id, "bearer", None, None)
        .await?;
    Ok(raw_id)
}

async fn create_checked(
    service: &SessionService,
    user_id: Uuid,
    credential_hash: &str,
) -> Result<String, metal_auth::AppError> {
    // Re-checks the credential hash under the user row lock before inserting.
    let (_session, raw_id) = service
        .create_session_checked(user_id, credential_hash, "cookie", None, None)
        .await?;
    Ok(raw_id)
}

async fn rotate(
    service: &SessionService,
    raw_id: &str,
) -> Result<String, metal_auth::AppError> {
    // Exactly one concurrent rotation of the same token wins.
    let (_rotated, new_raw_id) = service.rotate_session(raw_id, None, None).await?;
    Ok(new_raw_id)
}

async fn revoke_one(
    service: &SessionService,
    raw_id: &str,
) -> Result<(), metal_auth::AppError> {
    // Idempotent: revoking an already-absent session is not an error.
    service.invalidate_session(raw_id).await
}

async fn revoke_all(
    service: &SessionService,
    user_id: Uuid,
) -> Result<(), metal_auth::AppError> {
    service.invalidate_all_user_sessions(user_id).await
}`;

const SESSION_GET_HTTP = `GET /auth/session
Cookie: session_id=<opaque-token>
# or: Authorization: Bearer <opaque-token>

200 OK
Content-Type: application/json

{
  "session_id": "<token-hash>",
  "created_at": "2026-01-15T12:00:00Z",
  "last_active_at": "2026-01-15T12:15:00Z",
  "expires_at": "2026-01-22T12:00:00Z",
  "session_type": "cookie"
}`;

const SESSION_ME_HTTP = `GET /auth/session/me
Cookie: session_id=<opaque-token>
# or: Authorization: Bearer <opaque-token>

200 OK
Content-Type: application/json

# Same SessionInfoResponse as GET /auth/session; no user object.
{
  "session_id": "<token-hash>",
  "created_at": "2026-01-15T12:00:00Z",
  "last_active_at": "2026-01-15T12:15:00Z",
  "expires_at": "2026-01-22T12:00:00Z",
  "session_type": "cookie"
}`;

const SESSION_DELETE_HTTP = `DELETE /auth/session
Cookie: session_id=<opaque-token>; csrf_token=<csrf-token>
X-CSRF-Token: <csrf-token>

200 OK
Set-Cookie: session_id=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; HttpOnly
# Clears the session cookie only; the CSRF cookie is left in place.`;

const SESSION_REFRESH_HTTP = `POST /auth/session/refresh
Cookie: session_id=<opaque-token>; csrf_token=<csrf-token>
X-CSRF-Token: <csrf-token>

200 OK
Set-Cookie: session_id=<new-opaque-token>; HttpOnly; Path=/; Max-Age=<absolute-lifetime>
Set-Cookie: csrf_token=<new-csrf-token>; Path=/; SameSite=Strict

# Bearer transport: no cookies, JSON body instead.
POST /auth/session/refresh
Authorization: Bearer <opaque-token>

200 OK
Content-Type: application/json

{
  "token": "<new-opaque-token>",
  "user_id": "550e8400-e29b-41d4-a716-446655440000"
}`;

const SESSION_REVOKE_HTTP = `POST /auth/session/revoke
Cookie: session_id=<opaque-token>; csrf_token=<csrf-token>
X-CSRF-Token: <csrf-token>

200 OK
Set-Cookie: session_id=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; HttpOnly
# Same behavior as DELETE /auth/session.`;

const SESSION_REVOKE_ALL_HTTP = `POST /auth/session/revoke-all
Cookie: session_id=<opaque-token>; csrf_token=<csrf-token>
X-CSRF-Token: <csrf-token>

200 OK
Set-Cookie: session_id=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; HttpOnly
# Same behavior as DELETE /auth/sessions.`;

const SESSION_LIST_HTTP = `GET /auth/sessions
Cookie: session_id=<opaque-token>
# or: Authorization: Bearer <opaque-token>

200 OK
Content-Type: application/json

[
  {
    "session_id": "<token-hash>",
    "created_at": "2026-01-15T12:00:00Z",
    "last_active_at": "2026-01-15T12:15:00Z",
    "expires_at": "2026-01-22T12:00:00Z",
    "session_type": "cookie"
  },
  {
    "session_id": "<other-token-hash>",
    "created_at": "2026-01-14T09:30:00Z",
    "last_active_at": "2026-01-14T09:45:00Z",
    "expires_at": "2026-01-21T09:30:00Z",
    "session_type": "bearer"
  }
]`;

const SESSION_DELETE_ALL_HTTP = `DELETE /auth/sessions
Cookie: session_id=<opaque-token>; csrf_token=<csrf-token>
X-CSRF-Token: <csrf-token>

200 OK
Set-Cookie: session_id=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; HttpOnly
# Revokes every session for the user, including other devices.`;

const PROTECTED_HANDLER_RS = `use axum::{Json, Router, extract::State, middleware, routing::get};
use metal_auth::{
    db::models::Session,
    error::AppError,
    middleware::auth::{AuthUser, require_auth},
    state::AppState,
};
use serde::Serialize;

#[derive(Serialize)]
struct Profile {
    user_id: uuid::Uuid,
    session_type: String,
    session_hash: String,
}

async fn profile(auth_user: AuthUser, session: Session) -> Json<Profile> {
    // Both AuthUser and Session are injected by require_auth into request extensions.
    let _ = session.last_active_at;
    Json(Profile {
        user_id: auth_user.user_id,
        session_type: auth_user.session_type,
        session_hash: auth_user.session_hash,
    })
}

async fn rotate_after_elevation(
    State(state): State<AppState>,
    raw_id: &str,
    ip: Option<&str>,
    user_agent: Option<&str>,
) -> Result<String, AppError> {
    // Pass the raw 64-hex transport token (never session.token_hash).
    let (_new_session, new_raw_id) = state
        .session_service
        .rotate_session(raw_id, ip, user_agent)
        .await?;
    Ok(new_raw_id)
}

pub fn app_router(state: AppState) -> Router {
    Router::new()
        .route("/api/profile", get(profile))
        .route_layer(middleware::from_fn_with_state(state.clone(), require_auth))
        .with_state(state)
}`;

const USE_SESSION = `import { useCallback, useEffect, useState } from "react";

export interface ApiError {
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

function readCsrfToken(): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrf_token="));
  return match ? decodeURIComponent(match.slice("csrf_token=".length)) : null;
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(path, { credentials: "include" });
  if (!res.ok) {
    const err = (await res.json()) as ApiError;
    throw new Error(err.code + ": " + err.message);
  }
  return (await res.json()) as T;
}

async function post(path: string): Promise<unknown> {
  const headers: Record<string, string> = {};
  const token = readCsrfToken();
  if (token) headers["X-CSRF-Token"] = token;
  const res = await fetch(path, {
    method: "POST",
    credentials: "include",
    headers,
  });
  if (!res.ok) {
    const err = (await res.json()) as ApiError;
    throw new Error(err.code + ": " + err.message);
  }
  // Cookie refresh returns an empty 200; bearer refresh returns JSON.
  const text = await res.text();
  return text ? JSON.parse(text) : undefined;
}

export function useSession() {
  const [session, setSession] = useState<SessionInfo | null>(null);
  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [error, setError] = useState<string | null>(null);

  const run = useCallback(async <T,>(task: () => Promise<T>) => {
    try {
      setError(null);
      return await task();
    } catch (err) {
      setError((err as Error).message);
      return undefined;
    }
  }, []);

  const me = useCallback(
    () =>
      run(async () => {
        const current = await getJson<SessionInfo>("/auth/session/me");
        setSession(current);
        return current;
      }),
    [run],
  );

  const refresh = useCallback(
    () =>
      run(async () => {
        const rotated = await post("/auth/session/refresh");
        // Bearer clients must persist rotated.token; cookie clients get new cookies.
        await me();
        return rotated;
      }),
    [run, me],
  );

  const revoke = useCallback(
    () =>
      run(async () => {
        await post("/auth/session/revoke");
        setSession(null);
      }),
    [run],
  );

  const revokeAll = useCallback(
    () =>
      run(async () => {
        await post("/auth/session/revoke-all");
        setSession(null);
        setSessions([]);
      }),
    [run],
  );

  const listSessions = useCallback(
    () =>
      run(async () => {
        const list = await getJson<SessionInfo[]>("/auth/sessions");
        setSessions(list);
        return list;
      }),
    [run],
  );

  useEffect(() => {
    void me();
  }, [me]);

  return {
    session,
    sessions,
    error,
    me,
    refresh,
    revoke,
    revokeAll,
    listSessions,
  };
}`;

const SESSION_LIST = `import { useEffect } from "react";
import { useSession } from "./use-session";

export function SessionList() {
  const { session, sessions, error, listSessions, revoke, revokeAll } =
    useSession();

  useEffect(() => {
    void listSessions();
  }, [listSessions]);

  return (
    <section>
      <header>
        <h3>Active sessions</h3>
        <button onClick={() => void revokeAll()}>Revoke all</button>
      </header>
      {error ? <p role="alert">{error}</p> : null}
      {sessions.length === 0 ? <p>No active sessions.</p> : null}
      <ul>
        {sessions.map((item) => {
          const isCurrent = item.session_id === session?.session_id;
          return (
            <li key={item.session_id}>
              <code>{item.session_type}</code> · last active{" "}
              {item.last_active_at}
              {isCurrent ? (
                <button onClick={() => void revoke()}>Revoke this session</button>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}`;

const SESSION_INFO_DATA = {
  session_id: "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  created_at: "2026-01-15T12:00:00Z",
  last_active_at: "2026-01-15T12:15:00Z",
  expires_at: "2026-01-22T12:00:00Z",
  session_type: "cookie",
};

export default function SessionsPage() {
  return (
    <div>
      <PageHeader
        kicker="Authentication"
        title="Sessions"
        lede="Opaque 32-byte CSPRNG session tokens, SHA-256 storage hashing, cookie and bearer transports, and lifecycle endpoints."
      />
      <Section title="Session tokens">
        <p>
          <code>metal-auth</code> uses opaque session tokens rather than JWTs.{" "}
          <code>generate_session_id()</code> reads 32 bytes from{" "}
          <code>OsRng</code> and encodes them as a 64-character lowercase hex
          string. Only the SHA-256 digest from{" "}
          <code>hash_session_id()</code> is persisted in the database.
        </p>
        <Code code={SESSION_PRIMITIVES} lang="rust" />
      </Section>
      <Section title="Session service and routing">
        <p>
          <code>SessionService</code> is constructed with an injected{" "}
          <code>Arc&lt;dyn DatabaseStore&gt;</code> and <code>Arc&lt;Config&gt;</code>.
          The constructor is synchronous and never takes a raw connection
          pool. The session router is <code>session_routes</code>; it is merged
          into the auth router, which <code>create_router</code> nests at{" "}
          <code>/auth</code>. It already carries <code>require_auth</code> and{" "}
          <code>csrf_middleware</code>, so merge it as-is.
        </p>
        <Code code={SESSION_SERVICE_RS} lang="rust" />
      </Section>
      <Section title="Session cookies">
        <p>
          Cookie helpers live in <code>metal_auth::session::cookie</code>. The
          session cookie is always <code>HttpOnly</code>; the CSRF cookie is
          deliberately readable by client JavaScript so it can be echoed in{" "}
          <code>X-CSRF-Token</code>. Cookie name, path, SameSite, Secure, and
          Domain come from config (<code>SESSION_COOKIE_NAME</code>,{" "}
          <code>SESSION_COOKIE_PATH</code>,{" "}
          <code>SESSION_COOKIE_SAME_SITE</code>,{" "}
          <code>SESSION_COOKIE_SECURE</code>,{" "}
          <code>SESSION_COOKIE_DOMAIN</code>).
        </p>
        <p>
          Session cookies are resolved across all <code>Cookie</code> header
          fields and fail closed when values conflict, stopping at the second
          distinct value. Use the public <code>CookieResolution</code> and{" "}
          <code>resolve_cookie</code> APIs to distinguish an absent session
          cookie from conflicting duplicates; <code>read_session_cookie</code>{" "}
          remains a lossy wrapper returning <code>None</code> for both and must
          not be used where conflicts must fail closed.
        </p>
        <Code code={SESSION_COOKIE_HELPERS_RS} lang="rust" />
      </Section>
      <Section title="Session lifecycle">
        <p>
          Creation, rotation, and revoke-all run inside store transactions.
          Postgres and MySQL lock the user row; Mongo uses transaction-scoped
          version fences with bounded retries. Rotation re-reads the session
          under the lock so only one concurrent rotation of a token wins,
          re-checks expiry against the transaction clock, then deletes the old
          row and inserts the new one while preserving the original absolute
          deadline. Revocation is idempotent, and raw tokens are never logged.
        </p>
        <Code code={SESSION_LIFECYCLE_RS} lang="rust" />
        <Callout title="Custom stores must implement get_session_locked" variant="warning">
          <p>
            <code>SessionStore::get_session_locked(token_hash, user_id)</code>{" "}
            was added for the locked rotation path. Postgres and MySQL issue{" "}
            <code>FOR UPDATE</code>; Mongo applies a transaction-scoped version
            fence. It returns <code>None</code> when the session is absent and
            is inert outside a real transaction. Any custom{" "}
            <code>DatabaseStore</code> must implement it. See{" "}
            <Link href="/docs/storage-overview">Storage overview</Link> for the
            store traits.
          </p>
        </Callout>
      </Section>
      <Section title="Transports and CSRF">
        <p>
          Sessions can be presented either via HttpOnly cookies or via an{" "}
          <code>Authorization: Bearer &lt;token&gt;</code> header. Every session
          route requires an authenticated session and sits behind{" "}
          <code>csrf_middleware</code>, but the middleware does not demand a
          header on every request:
        </p>
        <KeyTable
          rows={[
            ["GET, HEAD, OPTIONS, TRACE", "The X-CSRF-Token header is not verified; the middleware only refreshes the CSRF cookie."],
            ["Bearer-only request", "No session cookie is present, so CSRF verification is bypassed entirely."],
            ["POST or DELETE with cookies", "Both the csrf_token cookie and the X-CSRF-Token header must equal the session's stored token. Missing returns CSRF_TOKEN_MISSING; mismatch returns CSRF_TOKEN_INVALID."],
          ]}
        />
        <Callout title="Logout conflict matrix and multi-session revocation" variant="warning">
          <p>
            On a CSRF-protected route, conflicting session cookies return{" "}
            <code>403</code> unless the request already carries an authenticated
            session and its matching CSRF pair, in which case logout returns{" "}
            <code>401</code> without a bearer token or <code>204</code> clearing
            cookies. On a route without CSRF protection, logout returns{" "}
            <code>401</code> without a bearer token or <code>204</code> clearing
            cookies. A conflicting cookie is never treated as a successful
            logout by itself.
          </p>
          <p>
            Logout revokes every distinct session presented (session cookie
            values or bearer token, up to 8 distinct values). Presenting more
            than 8 distinct values, or 2 distinct session cookie values without
            a bearer token, is rejected with <code>SessionInvalid</code> before
            any revocation.
          </p>
        </Callout>
        <Callout title="Transport binding (no cross-transport reads)" variant="security">
          <p>
            A session is bound to its creation transport (<code>cookie</code> or{" "}
            <code>bearer</code>). Cookie-bound sessions are never accepted from{" "}
            <code>Authorization: Bearer</code>, and bearer-bound sessions are
            never accepted from cookies.
          </p>
        </Callout>
      </Section>
      <Section title="Session timeouts">
        <p>
          Sessions enforce both an idle timeout and an absolute lifetime cap:
        </p>
        <KeyTable
          rows={[
            ["Idle timeout", "Expires the session if no authenticated request updates last_active_at within the configured idle window."],
            ["Absolute timeout", "Hard upper bound (expires_at / absolute_expires_at) beyond which the session cannot be refreshed."],
          ]}
        />
      </Section>
      <Section title="SessionInfoResponse">
        <p>
          <code>SessionInfoResponse</code> exposes non-secret session metadata
          and intentionally omits <code>csrf_token</code>:
        </p>
        <KeyTable
          rows={[
            ["session_id", "The stored token_hash identifier (never the raw session token)."],
            ["created_at", "Timestamp when the session was created."],
            ["last_active_at", "Timestamp of the most recent authenticated activity."],
            ["expires_at", "Absolute expiration timestamp (absolute_expires_at)."],
            ["session_type", "Transport/session classification."],
          ]}
        />
        <JsonDrawer title="SessionInfoResponse" status={200} data={SESSION_INFO_DATA} />
        <Callout title="No raw token in responses">
          <p>
            <code>SessionInfoResponse</code> returns <code>token_hash</code> as{" "}
            <code>session_id</code> and omits <code>csrf_token</code>, so
            listing or inspecting sessions never leaks active bearer/cookie
            secrets.
          </p>
        </Callout>
      </Section>
      <Section title="Session endpoints">
        <KeyTable
          rows={[
            ["GET /auth/session", "Return SessionInfoResponse for the current session."],
            ["GET /auth/session/me", "Alias for GET /auth/session: the same SessionInfoResponse, with no user object."],
            ["POST /auth/session/refresh", "Rotate the session token. Cookie clients get new cookies; bearer clients get { token, user_id }."],
            ["DELETE /auth/session", "Revoke the current session and clear the session cookie."],
            ["POST /auth/session/revoke", "Alias for DELETE /auth/session."],
            ["POST /auth/session/revoke-all", "Revoke all sessions for the authenticated user and clear the session cookie."],
            ["GET /auth/sessions", "List active sessions for the authenticated user, most recently active first."],
            ["DELETE /auth/sessions", "Revoke all sessions for the authenticated user and clear the session cookie."],
          ]}
        />
        <Code
          tabs={[
            { label: "GET /session", lang: "http", code: SESSION_GET_HTTP },
            { label: "GET /session/me", lang: "http", code: SESSION_ME_HTTP },
            { label: "POST /refresh", lang: "http", code: SESSION_REFRESH_HTTP },
            { label: "DELETE /session", lang: "http", code: SESSION_DELETE_HTTP },
            { label: "POST /revoke", lang: "http", code: SESSION_REVOKE_HTTP },
            { label: "POST /revoke-all", lang: "http", code: SESSION_REVOKE_ALL_HTTP },
            { label: "GET /sessions", lang: "http", code: SESSION_LIST_HTTP },
            { label: "DELETE /sessions", lang: "http", code: SESSION_DELETE_ALL_HTTP },
          ]}
        />
      </Section>
      <Section title="Protecting a handler">
        <p>
          Guard routes with <code>require_auth</code> and extract{" "}
          <code>AuthUser</code> or <code>Session</code> directly in Axum
          handlers. Call <code>session_service.rotate_session</code> on
          privilege escalation using the raw transport token, never{" "}
          <code>session.token_hash</code>.
        </p>
        <p>
          The hook wraps every session route. Reads send no CSRF header;
          mutating calls read <code>X-CSRF-Token</code> from the non-HttpOnly{" "}
          <code>csrf_token</code> cookie. Every fetch sets{" "}
          <code>credentials: &quot;include&quot;</code>, and errors surface as{" "}
          <code>code: message</code>.
        </p>
        <p>
          There is no per-session-id revoke endpoint, so a row can only revoke
          the current session. Revoking any other session means revoke-all.
        </p>
        <Code
          tabs={[
            { label: "Rust", lang: "rust", code: PROTECTED_HANDLER_RS },
            {
              label: "use-session.ts",
              lang: "tsx",
              filename: "use-session.ts",
              code: USE_SESSION,
            },
            {
              label: "SessionList.tsx",
              lang: "tsx",
              filename: "SessionList.tsx",
              code: SESSION_LIST,
            },
          ]}
        />
      </Section>
    </div>
  );
}
