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

const OAUTH_SUCCESS_RESPONSE = `{
  "user_id": "550e8400-e29b-41d4-a716-446655440000",
  "token": "<opaque-session-token>",
  "csrf_token": "<csrf-token>",
  "expires_at": "2026-12-19T10:00:00Z",
  "redirect_url": "/dashboard"
}`;

const OAUTH_TOTP_CURL_EXAMPLES = `# List linked OAuth accounts
curl -sS -b cookies.txt http://localhost:3000/auth/oauth/accounts

# Complete OAuth provider link (CSRF required for cookie auth)
curl -sS -b cookies.txt -X POST http://localhost:3000/auth/oauth/github/link \\
  -H 'Content-Type: application/json' \\
  -H 'X-CSRF-Token: <csrf-token>' \\
  -d '{"code":"<oauth-code>","state":"<pkce-state>"}'

# Enroll TOTP (authenticated + CSRF; account password body required)
curl -sS -b cookies.txt -X POST http://localhost:3000/auth/totp/enroll \\
  -H 'Content-Type: application/json' \\
  -H 'X-CSRF-Token: <csrf-token>' \\
  -d '{"password":"<current-password>"}'

# Confirm TOTP enrollment
curl -sS -b cookies.txt -X POST http://localhost:3000/auth/totp/confirm \\
  -H 'Content-Type: application/json' \\
  -H 'X-CSRF-Token: <csrf-token>' \\
  -d '{"code":"123456"}'

# Verify TOTP challenge (outside CSRF layer)
curl -sS -c cookies.txt -X POST http://localhost:3000/auth/totp/verify \\
  -H 'Content-Type: application/json' \\
  -d '{"challenge_token":"<opaque-challenge-token>","code":"123456"}'

# Redeem backup code (outside CSRF layer)
curl -sS -c cookies.txt -X POST http://localhost:3000/auth/totp/backup \\
  -H 'Content-Type: application/json' \\
  -d '{"challenge_token":"<opaque-challenge-token>","code":"<backup-code>"}'

# Disable TOTP (authenticated + CSRF; exactly one proof)
curl -sS -b cookies.txt -X DELETE http://localhost:3000/auth/totp \\
  -H 'Content-Type: application/json' \\
  -H 'X-CSRF-Token: <csrf-token>' \\
  -d '{"totp_code":"123456"}'`;

const CONFIRM_TOTP_REQUEST = `{
  "code": "123456"
}`;

const CHALLENGE_REQUEST = `{
  "challenge_token": "<opaque-challenge-token>",
  "code": "123456"
}`;

const DISABLE_TOTP_REQUEST = `{
  "password": "current-password"
}`;

const DISABLE_TOTP_CODE_REQUEST = `{
  "totp_code": "123456"
}`;

const TOTP_ROUTER_RUST = `use axum::Router;
use metal_auth::{AppError, AppState, totp_routes};

pub fn auth_router(state: AppState) -> Result<Router, AppError> {
    // TOTP is mounted under /auth, next to the auth and session routes.
    // /api/auth carries only the OAuth router.
    Ok(Router::new().nest("/auth", totp_routes(state)?))
}`;

const TOTP_CHALLENGE_HELPER_TSX = `type ChallengeEndpoint = "/auth/totp/verify" | "/auth/totp/backup";

interface ChallengeError {
  code: string;
  message: string;
}

export async function submitChallenge(
  endpoint: ChallengeEndpoint,
  challengeToken: string,
  code: string,
): Promise<{ ok: true } | ({ ok: false } & ChallengeError)> {
  const res = await fetch(endpoint, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ challenge_token: challengeToken, code }),
  });
  if (res.ok) return { ok: true };

  try {
    const body = (await res.json()) as Partial<ChallengeError>;
    return {
      ok: false,
      code: body.code ?? "UNKNOWN_ERROR",
      message: body.message ?? res.statusText,
    };
  } catch {
    return { ok: false, code: "UNKNOWN_ERROR", message: res.statusText };
  }
}`;

export default function EndpointsOauthTotpPage() {
  return (
    <div>
      <PageHeader
        kicker="Reference"
        title="OAuth & TOTP endpoints"
        lede="HTTP routes for PKCE OAuth2 providers and TOTP two-factor authentication."
      />

      <Section title="OAuth routes">
        <p>
          Defined in <code>src/handler/oauth.rs</code>. Supports seven
          providers in <code>SUPPORTED_PROVIDERS</code>: <code>google</code>,{" "}
          <code>github</code>, <code>apple</code>, <code>microsoft</code>,{" "}
          <code>discord</code>, <code>facebook</code>, and <code>x</code>.
          Request bodies are capped by <code>OAUTH_BODY_LIMIT</code>.
        </p>
        <EndpointTable
          rows={[
            [
              "POST",
              "/auth/oauth/:provider",
              "Initiate OAuth2 PKCE flow (redirect_url as a query param, InitiateQuery). Public behind csrf_middleware only; a JSON request (Accept with the exact application/json media range, including in a multi-field Accept header, or x-auth-type: bearer) answers 200 {\"authorize_url\": …} with the signed oauth_state cookie and no Location header; otherwise answers 302 to the provider authorization URL with the same cookie.",
            ],
            [
              "GET",
              "/auth/oauth/:provider/callback",
              "Handle OAuth2 redirect callback (CallbackQuery). Returns OAuthSuccessResponse or sets session cookies.",
            ],
            [
              "POST",
              "/auth/oauth/apple/callback",
              "Handle Apple form_post callback (AppleCallbackForm).",
            ],
            [
              "GET",
              "/auth/oauth/accounts",
              "List linked OAuth accounts for the authenticated user.",
            ],
            [
              "POST",
              "/auth/oauth/:provider/link/initiate",
              "Initiate OAuth2 PKCE flow to link a provider to the current user. Authenticated + CSRF; signed state bound to the current session; a JSON request (Accept with the exact application/json media range, including in a multi-field Accept header, or x-auth-type: bearer) answers 200 {\"authorize_url\": …} with the same signed oauth_state cookie and no Location header; otherwise answers 302 to the provider with the same cookie.",
            ],
            [
              "POST",
              "/auth/oauth/:provider/link",
              "Complete linking an OAuth provider (LinkRequest). Rejects malformed, non-JSON, or oversized bodies with VALIDATION_ERROR (413 and \"Request body too large\" for oversized bodies), and reports unsupported providers as 404 even when the body is invalid. link_account_op accepts Result<LinkRequest, JsonBodyError>.",
            ],
            [
              "POST",
              "/auth/oauth/:provider/unlink",
              "Unlink an OAuth provider from the authenticated user. Authenticated + CSRF; JSON body with exactly one non-empty fresh proof (password or totp_code); charged to the shared totp:ip / totp:user proof budgets.",
            ],
          ]}
        />
        <Callout variant="warning" title="Session cookie conflicts on callback">
          <p>
            Cookie-session OAuth callbacks report a session error and keep the
            OAuth state cookie for retry when session cookies conflict.
            Bearer-session callbacks do not resolve session cookies.
          </p>
        </Callout>
        <Callout variant="security" title="Facebook OAuth trust rules">
          <p>
            Facebook logins trust the Facebook identity, never its email: a
            first login creates an unverified local account, email collisions
            never auto-link, and concurrent first logins converge on one linked
            account. Proving the mailbox via email verification or password
            reset on a previously unverified account unlinks Facebook identities
            linked while unverified and revokes sessions; Facebook linked after
            verification is kept.
          </p>
        </Callout>
        <JsonDrawer
          title="OAuthSuccessResponse"
          status={200}
          statusLabel="OK"
          data={OAUTH_SUCCESS_RESPONSE}
        />
      </Section>

      <Section title="TOTP routes">
        <p>
          Defined in <code>src/handler/totp.rs</code> and mounted under{" "}
          <code>/auth</code> (never <code>/api/auth</code>). Enrollment,
          confirmation, and disabling require an authenticated session and CSRF
          protection. Challenge redemption routes are outside the CSRF layer
          because the caller holds a pending challenge token rather than a full
          session.
        </p>
        <EndpointTable
          rows={[
            [
              "POST",
              "/auth/totp/enroll",
              "Rotate the pending TOTP secret and return the otpauth URI plus 10 backup codes (EnrollTotpResponse). Requires require_auth + CSRF and a JSON {\"password\": …} body: a totp_code proof is rejected with VALIDATION_ERROR before any budget is spent, as are missing, blank, or ambiguous proofs.",
            ],
            [
              "POST",
              "/auth/totp/confirm",
              "Verify the first 6-digit code (ConfirmTotpRequest) and activate the pending secret. Returns MessageResponse. Requires require_auth + CSRF.",
            ],
            [
              "POST",
              "/auth/totp/verify",
              "Redeem a TOTP code with TwoFactorChallengeRequest and issue a session. Public challenge route, no CSRF. challenge_token is optional in the body: the HttpOnly totp_challenge cookie supplies it when omitted (body wins when both are present); missing both fails validation.",
            ],
            [
              "POST",
              "/auth/totp/backup",
              "Redeem a single-use backup code with TwoFactorChallengeRequest and issue a session. Public challenge route, no CSRF. challenge_token is optional in the body: the HttpOnly totp_challenge cookie supplies it when omitted (body wins when both are present); missing both fails validation.",
            ],
            [
              "DELETE",
              "/auth/totp",
              "Disable TOTP with exactly one FreshAuthProof (password or totp_code). Requires require_auth + CSRF.",
            ],
          ]}
        />
        <Callout variant="warning" title="Auth vs CSRF boundary">
          <p>
            <code>require_auth</code> is the outermost layer, so an anonymous
            request to <code>enroll</code>, <code>confirm</code>, or{" "}
            <code>DELETE /auth/totp</code> gets{" "}
            <StatusBadge status={401} label="Unauthorized" />. A session with a
            missing or invalid CSRF token gets{" "}
            <StatusBadge status={403} label="Forbidden" />.{" "}
            <code>POST /auth/totp/verify</code> and{" "}
            <code>POST /auth/totp/backup</code> carry no ambient authority and
            sit outside <code>csrf_middleware</code>.
          </p>
        </Callout>
        <KeyTable
          rows={[
            [
              "401 UNAUTHORIZED",
              "No session on a protected route, or an invalid/expired challenge token (TWO_FACTOR_TOKEN_INVALID / TWO_FACTOR_TOKEN_EXPIRED).",
            ],
            [
              "403 FORBIDDEN",
              "Session present but the CSRF token is missing or wrong.",
            ],
            [
              "429 TOTP_RATE_LIMIT_EXCEEDED",
              "Per-IP or per-user TOTP budget exhausted. Honors Retry-After when a window remains.",
            ],
            [
              "409 TOTP_ALREADY_ENABLED",
              "Enrolling or confirming while a factor is already enabled.",
            ],
            [
              "503 TWO_FACTOR_UNAVAILABLE",
              "The encryption key is missing or unusable. Router construction normally fails at startup first.",
            ],
            [
              "400 TOTP_CODE_INVALID / TOTP_CODE_REPLAYED / TOTP_BACKUP_CODE_INVALID / TOTP_NOT_ENROLLED",
              "Code rejected, code already used inside its window, unknown backup code, or no pending secret.",
            ],
          ]}
        />
      </Section>

      <Section title="TOTP request payloads">
        <KeyTable
          rows={[
            ["ConfirmTotpRequest", "6-digit TOTP code to activate enrollment."],
            [
              "TwoFactorChallengeRequest",
              "Optional body challenge_token (from a bearer/JSON login) plus a TOTP or backup code. When omitted, the HttpOnly totp_challenge cookie from a browser OAuth callback supplies the token; a body token wins when both are present, and missing both fails validation.",
            ],
            [
              "DisableTotpRequest",
              "Exactly one of password or totp_code. A blank or ambiguous pair is rejected with 400 before any rate-limit budget is spent.",
            ],
          ]}
        />
        <Code
          tabs={[
            { label: "ConfirmTotpRequest", lang: "json", code: CONFIRM_TOTP_REQUEST },
            { label: "TwoFactorChallengeRequest", lang: "json", code: CHALLENGE_REQUEST },
            { label: "DisableTotpRequest (password)", lang: "json", code: DISABLE_TOTP_REQUEST },
            { label: "DisableTotpRequest (TOTP)", lang: "json", code: DISABLE_TOTP_CODE_REQUEST },
          ]}
        />
      </Section>

      <Section title="TOTP configuration">
        <p>
          Settings live on <code>TotpConfig</code> and are read from the
          environment at startup.
        </p>
        <KeyTable
          rows={[
            [
              "TOTP_ENCRYPTION_KEY",
              "No default. 64 hex characters (32 bytes) for AES-256-GCM. Required to build the router; startup fails without a usable key.",
            ],
            ["TOTP_ISSUER", "Default: metal-auth. Issuer label in the otpauth URI."],
            ["TOTP_RATE_LIMIT_IP_MAX_ATTEMPTS", "Default: 10."],
            ["TOTP_RATE_LIMIT_USER_MAX_ATTEMPTS", "Default: 5."],
            ["TOTP_RATE_LIMIT_WINDOW_SECS", "Default: 600. Must be greater than 0."],
            [
              "TOTP_CHALLENGE_TOKEN_TTL_SECS",
              "Default: 900. Valid range: 300-1800.",
            ],
            [
              "TOTP_USED_CODE_PRUNE_AGE_SECS",
              "Default: MIN_USED_CODE_PRUNE_AGE_SECS (120, derived from three 30-second steps plus a margin). Valid range: 120-31536000.",
            ],
          ]}
        />
      </Section>

      <Section title="Rust routing">
        <p>
          <code>totp_routes</code> builds the protected and public TOTP routers;
          the auth router merges them and is nested at <code>/auth</code>. Auth
          routers that do not mount the TOTP verification routes refuse a
          TOTP-enabled password login with a server error instead of minting a
          challenge token they cannot redeem; <code>create_router</code>{" "}
          continues to issue and redeem challenges.
        </p>
        <Code code={TOTP_ROUTER_RUST} lang="rust" />
      </Section>

      <Section title="React challenge helper">
        <p>
          Both redemption routes take the same body. The challenge token may
          travel in JSON (never in the URL) or, for the browser cookie flow,
          be supplied by the HttpOnly <code>totp_challenge</code> cookie when
          the body field is omitted; a body token wins when both are present.
          Branch on the <code>{"{ code, message }"}</code> error envelope.
        </p>
        <Code code={TOTP_CHALLENGE_HELPER_TSX} lang="tsx" />
      </Section>

      <Section title="cURL examples">
        <Code code={OAUTH_TOTP_CURL_EXAMPLES} lang="bash" />
      </Section>
    </div>
  );
}
