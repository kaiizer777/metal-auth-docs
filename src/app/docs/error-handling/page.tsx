import {
  Callout,
  Code,
  JsonDrawer,
  KeyTable,
  PageHeader,
  Section,
  StatusBadge,
} from "@/components";

const APP_ERROR_RUST = `use axum::response::IntoResponse;
use metal_auth::{AppError, ErrorCode};

fn handle_error(err: AppError) -> axum::response::Response {
    let code = err.error_code();
    let status = err.status_code();
    match code {
        ErrorCode::InvalidCredentials => {
            // Log or count the failed attempt before responding.
        }
        // ErrorCode is #[non_exhaustive]: the wildcard keeps this
        // compiling when a new code lands.
        _ => {}
    }
    tracing::debug!(%status, ?code, "auth error");
    err.into_response()
}`;

const ERROR_TYPE_MAPPING_RUST = `use metal_auth::{AppError, ConfigError};

fn classify(err: &AppError) -> &'static str {
    match err {
        AppError::Config(ConfigError::MissingEnvVar(name)) => {
            let _ = name;
            "startup"
        }
        AppError::Config(_) => "startup",
        AppError::Database(db) => {
            let _ = &db.message;
            "database"
        }
        AppError::DatabaseUnavailable(_) => "database-unavailable",
        AppError::Migration(_) => "migration",
        // AppError is #[non_exhaustive]: always keep a wildcard arm.
        _ => "request",
    }
}`;

const AUTH_ERROR_REACT = `type ErrorEnvelope = { code: string; message: string };

export class AuthError extends Error {
  readonly code: string;
  readonly status: number;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "AuthError";
    this.code = code;
    this.status = status;
  }
}

// The server's ErrorCode is #[non_exhaustive]: always keep a default branch.
export function parseError(status: number, body: unknown): AuthError {
  const envelope = (body ?? {}) as Partial<ErrorEnvelope>;
  const code =
    typeof envelope.code === "string" ? envelope.code : "UNKNOWN_ERROR";
  const message =
    typeof envelope.message === "string" ? envelope.message : "Request failed";

  switch (code) {
    case "INVALID_CREDENTIALS":
      return new AuthError(status, code, "Email or password is wrong.");
    case "EMAIL_NOT_VERIFIED":
      return new AuthError(status, code, "Verify your email before signing in.");
    case "CSRF_TOKEN_MISSING":
    case "CSRF_TOKEN_INVALID":
      return new AuthError(status, code, "Session expired. Reload the page.");
    case "RATE_LIMIT_EXCEEDED":
      return new AuthError(status, code, "Too many attempts. Try again later.");
    default:
      return new AuthError(status, code, message);
  }
}

export function ErrorMessage({ error }: { error: AuthError }) {
  return (
    <p role="alert">
      <strong>{error.code}</strong>: {error.message}
    </p>
  );
}`;

const ERROR_RESPONSE_EXAMPLE = `{
  "code": "INVALID_CREDENTIALS",
  "message": "Invalid email or password"
}`;

const NOT_FOUND_EXAMPLE = `{
  "code": "NOT_FOUND",
  "message": "Not found"
}`;

export default function ErrorHandlingPage() {
  return (
    <div>
      <PageHeader
        kicker="Reference"
        title="Error handling"
        lede="Typed error codes, wire responses, and HTTP status mappings defined in src/error.rs."
      />

      <Section title="Wire format">
        <p>
          All HTTP error responses serialize <code>ErrorResponse</code> as{" "}
          <code>{"{ code, message }"}</code>. <code>ErrorCode</code> is marked{" "}
          <code>#[non_exhaustive]</code> and serialized in{" "}
          <code>SCREAMING_SNAKE_CASE</code>.
        </p>
        <JsonDrawer
          title="ErrorResponse"
          status={401}
          statusLabel="Unauthorized"
          data={ERROR_RESPONSE_EXAMPLE}
        />
      </Section>

      <Section title="Error types">
        <KeyTable
          rows={[
            [
              "AppError",
              "Top-level #[non_exhaustive] application error enum implementing IntoResponse.",
            ],
            [
              "ErrorCode",
              "#[non_exhaustive] wire-stable enum serialized as SCREAMING_SNAKE_CASE.",
            ],
            [
              "ErrorResponse",
              "JSON body { code: ErrorCode, message: String } returned by AppError::into_response.",
            ],
            [
              "ConfigError",
              "Startup configuration validation errors (missing env vars, invalid port, invalid TOTP key).",
            ],
            [
              "DbError",
              "Database layer errors mapped into DatabaseError, DatabaseUnavailable, or MigrationFailed.",
            ],
          ]}
        />
        <Code code={APP_ERROR_RUST} lang="rust" />
        <Code code={ERROR_TYPE_MAPPING_RUST} lang="rust" />
        <p>
          <code>AppError::Config(_)</code> maps to 500{" "}
          <code>INVALID_CONFIG</code>, <code>AppError::Database(_)</code> to 500{" "}
          <code>DATABASE_ERROR</code>, <code>AppError::DatabaseUnavailable(_)</code>{" "}
          to 503, and <code>AppError::Migration(_)</code> to 500{" "}
          <code>MIGRATION_FAILED</code>.
        </p>
        <Callout variant="info" title="MongoDB-only builds and sqlx">
          <p>
            The <code>From&lt;sqlx::Error&gt;</code> conversions for{" "}
            <code>DbError</code> and <code>AppError</code> are compiled only with
            the <code>postgres</code> or <code>mysql</code> feature. A
            mongodb-only build has no <code>sqlx::Error -&gt; AppError</code>{" "}
            conversion; MongoDB driver, BSON serialization and BSON
            deserialization errors still convert into <code>DbError</code>.
          </p>
        </Callout>
      </Section>

      <Section title="404 fallback">
        <p>
          Unknown routes are not empty responses. The router is wired with{" "}
          <code>.fallback(fallback_not_found)</code>, and{" "}
          <code>fallback_not_found()</code> returns <code>AppError::NotFound</code>{" "}
          (see <code>src/handler.rs</code>). A 404 therefore carries the same
          envelope with code <code>NOT_FOUND</code> and message{" "}
          <code>Not found</code>.
        </p>
        <JsonDrawer
          title="404 ErrorResponse"
          status={404}
          statusLabel="Not Found"
          data={NOT_FOUND_EXAMPLE}
        />
      </Section>

      <Section title="HTTP status mappings">
        <KeyTable
          rows={[
            [
              "200 OK",
              "TwoFactorRequired (wire mapping only; handlers return the success body).",
            ],
            [
              "400 Bad Request",
              "ValidationError, PasswordTooShort, PasswordTooLong, PasswordTooCommon, InvalidEmail, InvalidToken, TokenExpired, OAuthCodeInvalid, OAuthEmailUnverified, OAuthEmailRequired, OAuthIdTokenInvalid, TotpNotEnrolled, TotpCodeInvalid, TotpCodeExpired, TotpCodeReplayed, TotpBackupCodeInvalid, EmailNotVerified (TOTP enrollment only).",
            ],
            [
              "401 Unauthorized",
              "InvalidCredentials, Unauthenticated, SessionNotFound, SessionExpired, SessionInvalid, TwoFactorTokenInvalid, TwoFactorTokenExpired.",
            ],
            [
              "403 Forbidden",
              "EmailNotVerified (login), CsrfTokenMissing, CsrfTokenInvalid, OAuthStateInvalid, OAuthTenantInvalid.",
            ],
            [
              "404 Not Found",
              "NotFound, OAuthProviderNotFound.",
            ],
            [
              "405 Method Not Allowed",
              "MethodNotAllowed.",
            ],
            [
              "409 Conflict",
              "OAuthAccountLinkConflict, TotpAlreadyEnabled.",
            ],
            [
              "429 Too Many Requests",
              "RateLimitExceeded, OAuthRateLimitExceeded, TotpRateLimitExceeded (Retry-After on OAuth). A store failure (StoreUnavailable) also returns 429 with no Retry-After and wire code RATE_LIMIT_EXCEEDED; its Rust Display text \"rate limiter store unavailable\" is not the wire message. It is distinct from CapacityExhausted, which has the same no-header shape for a different cause.",
            ],
            [
              "500 Internal Server Error",
              "InvalidConfig, DatabaseError, MigrationFailed, InternalError, UnsupportedDatabaseBackend.",
            ],
            [
              "501 Not Implemented",
              "TransactionNotSupported.",
            ],
            [
              "502 Bad Gateway",
              "OAuthProviderError, OAuthTokenExchangeFailed.",
            ],
            [
              "503 Service Unavailable",
              "DatabaseUnavailable, TwoFactorUnavailable.",
            ],
          ]}
        />
        <Callout variant="info" title="EMAIL_NOT_VERIFIED maps to two statuses">
          <p>
            Login with an unverified email returns{" "}
            <StatusBadge status={403} label="Forbidden" /> from{" "}
            <code>AppError::EmailNotVerified</code>. TOTP enrollment with an
            unverified email returns <StatusBadge status={400} label="Bad Request" />{" "}
            from <code>AppError::TotpEmailNotVerified</code>. Both share the wire
            code <code>EMAIL_NOT_VERIFIED</code>, so branch on the status too.
          </p>
        </Callout>
        <Callout variant="info" title="Two-factor login is a success body">
          <p>
            When a user with TOTP enabled signs in, <code>POST /auth/login</code>{" "}
            answers <StatusBadge status={200} label="OK" /> with{" "}
            <code>{"{ two_factor_required: true, challenge_token }"}</code>.
            Normal logins return <code>{"{ user_id }"}</code> and set the session
            cookies; bearer clients also get a <code>token</code>:{" "}
            <code>{"{ user_id, token }"}</code>. The token is omitted for cookie
            logins. The{" "}
            <code>TWO_FACTOR_REQUIRED</code> code only documents the wire mapping
            of <code>AppError::TwoFactorRequired</code>; no handler returns it as
            an error envelope.
          </p>
        </Callout>
      </Section>

      <Section title="React error handling">
        <p>
          Parse the envelope into a typed error and switch on <code>code</code>.
          Keep a default branch because the server enum is{" "}
          <code>#[non_exhaustive]</code>.
        </p>
        <Code code={AUTH_ERROR_REACT} lang="tsx" />
      </Section>
    </div>
  );
}
