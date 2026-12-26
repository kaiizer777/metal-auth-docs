import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const AUTH_EXTRACTOR_RUST = `use axum::{routing::get, Json, Router};
use metal_auth::db::models::Session;
use metal_auth::middleware::auth::{require_auth, AuthUser};
use metal_auth::state::AppState;

async fn me(auth: AuthUser, session: Session) -> Json<serde_json::Value> {
    Json(serde_json::json!({
        "user_id": auth.user_id,
        "session_hash": auth.session_hash,
        "session_type": format!("{:?}", auth.session_type),
        "has_session": !session.session_type.is_empty(),
    }))
}

pub fn protected_routes(state: AppState) -> Router {
    Router::new()
        .route("/me", get(me))
        .route_layer(axum::middleware::from_fn_with_state(
            state.clone(),
            require_auth,
        ))
        .with_state(state)
}`;

const CSRF_LAYER_RUST = `use axum::{routing::post, Router};
use metal_auth::middleware::csrf::csrf_middleware;
use metal_auth::state::AppState;

async fn update_profile() -> &'static str {
    "ok"
}

pub fn csrf_protected(state: AppState) -> Router {
    Router::new()
        .route("/profile", post(update_profile))
        .route_layer(axum::middleware::from_fn_with_state(
            state.clone(),
            csrf_middleware,
        ))
        .with_state(state)
}`;

const CSRF_HTTP_EXAMPLE = `POST /auth/logout
Cookie: sid=<opaque-session-token>; csrf_token=<csrf-token>
X-CSRF-Token: <csrf-token>`;

const CSRF_FETCH_REACT = `function readCookie(name: string): string | null {
  const prefix = name + "=";
  for (const part of document.cookie.split("; ")) {
    if (part.startsWith(prefix)) {
      return decodeURIComponent(part.slice(prefix.length));
    }
  }
  return null;
}

// csrf_token is SameSite=Strict and deliberately NOT HttpOnly,
// so browser JavaScript can read it for the double-submit header.
export async function csrfFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  const method = (init.method ?? "GET").toUpperCase();
  const safe = ["GET", "HEAD", "OPTIONS", "TRACE"].includes(method);
  if (!safe) {
    const token = readCookie("csrf_token");
    if (token) headers.set("X-CSRF-Token", token);
  }
  return fetch(path, { ...init, headers, credentials: "include" });
}`;

export default function MiddlewareCsrfPage() {
  return (
    <div>
      <PageHeader
        kicker="2FA & Security"
        title="Middleware & CSRF"
        lede="Authentication extractors, require_auth, and session-bound Double Submit Cookie CSRF protection."
      />
      <Section title="Authentication middleware & extractors">
        <p>
          <code>require_auth</code> validates incoming cookie or bearer
          sessions and rejects unauthenticated requests. Handlers can extract{" "}
          <code>AuthUser</code> (<code>user_id</code>, <code>session_hash</code>
          , <code>session_type</code>) or <code>Session</code> via{" "}
          <code>FromRequestParts</code>.
        </p>
        <Code code={AUTH_EXTRACTOR_RUST} lang="rust" />
      </Section>
      <Section title="Which routes require CSRF">
        <p>
          CSRF is mounted per route group, not globally. Mounted is not the same
          as enforced: safe methods and requests with no ambient cookie or
          header bypass verification (see the table below).
        </p>
        <KeyTable
          rows={[
            [
              "CSRF mounted",
              "POST /auth/logout; GET, DELETE /auth/session; GET /auth/session/me; POST /auth/session/refresh; POST /auth/session/revoke; POST /auth/session/revoke-all; GET, DELETE /auth/sessions; POST /auth/totp/enroll (account password body required); POST /auth/totp/confirm; DELETE /auth/totp; POST /auth/oauth/{provider} (public, csrf_middleware only — a request carrying a session cookie must present the CSRF pair); POST /auth/oauth/{provider}/link/initiate (authenticated); POST /auth/oauth/{provider}/link; POST /auth/oauth/{provider}/unlink (fresh-proof body required).",
            ],
            [
              "No CSRF",
              "POST /auth/signup; POST /auth/login; POST /auth/verify; POST /auth/password/reset-request; POST /auth/password/reset; POST /auth/totp/verify; POST /auth/totp/backup; GET, POST /auth/oauth/{provider}/callback; GET /auth/oauth/accounts.",
            ],
          ]}
        />
        <Callout variant="info" title="Layer order: require_auth runs outermost">
          <p>
            On session, TOTP management and OAuth link/unlink routes the code
            layers CSRF first and <code>require_auth</code> second. In Axum the
            last layer added runs first, so an anonymous request gets 401 before
            CSRF can answer 403. <code>POST /auth/logout</code> has CSRF but no{" "}
            <code>require_auth</code>, so it resolves the session from the
            cookie itself. OAuth initiation shows both placements:{" "}
            <code>POST /auth/oauth/&#123;provider&#125;</code> is public behind{" "}
            <code>csrf_middleware</code> only (no <code>require_auth</code>),
            while <code>POST /auth/oauth/&#123;provider&#125;/link/initiate</code>{" "}
            is authenticated, so it sits with the session-required link and
            unlink routes. <code>/auth/totp/verify</code> and{" "}
            <code>/auth/totp/backup</code> authenticate with a body-borne
            challenge token and are intentionally outside the CSRF layer.
          </p>
          <p>
            On logout with conflicting session cookies, a CSRF-protected route
            returns <code>403</code> unless an authenticated session and its
            matching CSRF pair are present (in which case logout returns{" "}
            <code>401</code> without a bearer token, or <code>204</code>{" "}
            clearing cookies); a route without CSRF protection returns{" "}
            <code>401</code> without a bearer token, or <code>204</code>{" "}
            clearing cookies. A conflicting cookie is never treated as a
            successful logout by itself.
          </p>
        </Callout>
      </Section>

      <Section title="Session-bound CSRF (Double Submit Cookie)">
        <p>
          <code>csrf_middleware</code> implements a session-bound Double Submit
          Cookie pattern: the client must echo the <code>csrf_token</code>{" "}
          cookie value in the <code>X-CSRF-Token</code> request header.
        </p>
        <Code code={CSRF_LAYER_RUST} lang="rust" />
        <Code code={CSRF_HTTP_EXAMPLE} lang="http" />
        <KeyTable
          rows={[
            [
              "Bearer-only requests",
              "Requests authenticated via Authorization: Bearer without a session cookie bypass CSRF.",
            ],
            [
              "Safe methods",
              "GET, HEAD, OPTIONS, and TRACE bypass CSRF validation and repair or attach the csrf_token cookie when a session resolves.",
            ],
            [
              "No cookie or header",
              "Requests carrying neither a session/CSRF cookie nor an X-CSRF-Token header have no ambient authority and bypass CSRF.",
            ],
            [
              "Apple OAuth form_post",
              "Apple OAuth form_post callbacks are exempt from CSRF checks.",
            ],
            [
              "Split-host deployments",
              "Set SESSION_COOKIE_DOMAIN so both the API and frontend share the csrf_token cookie scope.",
            ],
          ]}
        />
        <Callout variant="info" title="Cookie repair on safe methods">
          If a browser has a valid session cookie but is missing{" "}
          <code>csrf_token</code>, any safe method (<code>GET</code>,{" "}
          <code>HEAD</code>, <code>OPTIONS</code>, <code>TRACE</code>)
          automatically re-attaches a fresh <code>csrf_token</code> cookie.
        </Callout>
        <p>
          The session cookie is named <code>sid</code> by default
          (<code>SESSION_COOKIE_NAME</code>), and the CSRF cookie is always{" "}
          <code>csrf_token</code>. Startup rejects{" "}
          <code>OAUTH_STATE_COOKIE_NAME</code> if it collides with the session,
          CSRF, or TOTP challenge cookie name. Embedders and middleware that
          must fail closed on conflicting session cookies should use{" "}
          <code>CookieResolution</code> and <code>resolve_cookie</code> rather
          than the lossy <code>read_session_cookie</code> wrapper.
        </p>
      </Section>

      <Section title="Sending the CSRF token from React">
        <p>
          Read the <code>csrf_token</code> cookie, send it as{" "}
          <code>X-CSRF-Token</code>, and include credentials so the session
          cookie travels with the request.
        </p>
        <Code code={CSRF_FETCH_REACT} lang="tsx" />
      </Section>
    </div>
  );
}
