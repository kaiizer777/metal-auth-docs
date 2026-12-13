import { Callout, Code, KeyTable, PageHeader, Section } from "@/components";

const TOTP_SERVICE_RUST = `use metal_auth::db::store::DatabaseStore;
use metal_auth::totp::service::{EnrollTotpResponse, FreshAuthProof, TotpService};
use metal_auth::{AppConfig, Config};
use std::sync::Arc;

fn build_service(
    store: Arc<dyn DatabaseStore>,
    config: Arc<Config>,
    auth_config: Arc<AppConfig>,
) -> TotpService {
    TotpService::new(store, config, auth_config)
}

async fn totp_flows(
    totp: &TotpService,
    user_id: uuid::Uuid,
    client_ip: &str,
    code: &str,
    challenge_token: &str,
    backup_code: &str,
    proof: FreshAuthProof,
) -> Result<(), metal_auth::AppError> {
    // Enroll: rotate the pending secret, return the URI and one-time backup codes.
    let enrolled: EnrollTotpResponse = totp.enroll_totp(user_id).await?;
    let _ = (&enrolled.secret_base32, &enrolled.otpauth_uri, &enrolled.backup_codes);

    // Confirm: verify the first code against the pending secret and enable 2FA.
    totp.confirm_enrollment(user_id, code, client_ip).await?;

    // Login challenge: resolve the token minted at login, then redeem a factor.
    let challenge_user = totp.validate_two_factor_token(challenge_token).await?;
    totp.verify_totp(challenge_user, code, client_ip).await?;
    totp.verify_backup_code(challenge_user, backup_code, client_ip).await?;

    // Disable: requires one fresh-auth proof (password or a live TOTP code).
    totp.disable_totp(user_id, proof, client_ip).await?;
    Ok(())
}`;

const TOTP_STORE_RUST = `use metal_auth::db::store::StoreTx;

async fn activate_factor(
    tx: &mut dyn StoreTx,
    user_id: uuid::Uuid,
    encrypted_secret: &[u8],
) -> Result<(), metal_auth::AppError> {
    let enabled = tx.totp().is_totp_enabled_locked(user_id).await?;
    if !enabled {
        tx.totp()
            .activate_pending_secret(user_id, encrypted_secret)
            .await?;
    }
    Ok(())
}`;

const TOTP_TYPES_RUST = `use metal_auth::handler::totp::{
    ConfirmTotpRequest, DisableTotpRequest, TwoFactorChallengeRequest,
};
use metal_auth::totp::service::{EnrollTotpResponse, FreshAuthProof};

fn inspect_types(
    confirm: ConfirmTotpRequest,
    challenge: TwoFactorChallengeRequest,
    disable: DisableTotpRequest,
    enrolled: EnrollTotpResponse,
    proof: FreshAuthProof,
) {
    let _ = (&confirm.code, &challenge.challenge_token, &challenge.code);
    let _ = (&disable.password, &disable.totp_code);
    let _ = (&enrolled.secret_base32, &enrolled.otpauth_uri, &enrolled.backup_codes);
    match proof {
        FreshAuthProof::Password(pw) => drop(pw),
        FreshAuthProof::TotpCode(code) => drop(code),
    }
}`;

const TOTP_CURL_FLOWS = `# 1. Enroll TOTP (authenticated + CSRF)
curl -sS -b cookies.txt -X POST http://localhost:3000/auth/totp/enroll \\
  -H 'Content-Type: application/json' \\
  -H 'X-CSRF-Token: <csrf-token>' \\
  -d '{"password":"current-password"}'

# 2. Confirm enrollment with 6-digit code
curl -sS -b cookies.txt -X POST http://localhost:3000/auth/totp/confirm \\
  -H 'Content-Type: application/json' \\
  -H 'X-CSRF-Token: <csrf-token>' \\
  -d '{"code":"123456"}'

# 3. Verify 2FA challenge during login (outside CSRF layer)
curl -sS -c cookies.txt -X POST http://localhost:3000/auth/totp/verify \\
  -H 'Content-Type: application/json' \\
  -d '{"challenge_token":"<opaque-challenge-token>","code":"123456"}'

# 4. Redeem a single-use backup code instead of TOTP
curl -sS -c cookies.txt -X POST http://localhost:3000/auth/totp/backup \\
  -H 'Content-Type: application/json' \\
  -d '{"challenge_token":"<opaque-challenge-token>","code":"<backup-code>"}'

# 5. Disable TOTP (FreshAuthProof via password or totp_code)
curl -sS -b cookies.txt -X DELETE http://localhost:3000/auth/totp \\
  -H 'Content-Type: application/json' \\
  -H 'X-CSRF-Token: <csrf-token>' \\
  -d '{"password":"current-password"}'`;

const TOTP_API_TS = `export interface ApiErrorPayload {
  code: string;
  message: string;
}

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

// CSRF only rides on session-authenticated management calls.
export function jsonHeaders(withCsrf: boolean): Record<string, string> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (!withCsrf) return headers;
  const csrfToken = readCsrfCookie();
  if (csrfToken) headers["X-CSRF-Token"] = csrfToken;
  return headers;
}`;

const TOTP_ENROLLMENT_TSX = `import { useState } from "react";
import { jsonHeaders, parseApiError } from "./totpApi";

interface EnrollResponse {
  secret_base32: string;
  otpauth_uri: string;
  backup_codes: string[];
}

export function TotpEnrollment({ onEnabled }: { onEnabled: () => void }) {
  const [enrollment, setEnrollment] = useState<EnrollResponse | null>(null);
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function startEnrollment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/auth/totp/enroll", {
        method: "POST",
        credentials: "include",
        headers: jsonHeaders(true),
        body: JSON.stringify({ password }),
      });
      if (!res.ok) {
        const err = await parseApiError(res);
        setError(\`\${err.code}: \${err.message}\`);
        return;
      }
      setEnrollment((await res.json()) as EnrollResponse);
      setPassword("");
    } finally {
      setPending(false);
    }
  }

  async function confirmEnrollment(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await fetch("/auth/totp/confirm", {
        method: "POST",
        credentials: "include",
        headers: jsonHeaders(true),
        body: JSON.stringify({ code }),
      });
      if (!res.ok) {
        const err = await parseApiError(res);
        setError(\`\${err.code}: \${err.message}\`);
        return;
      }
      setEnrollment(null);
      setCode("");
      onEnabled();
    } finally {
      setPending(false);
    }
  }

  if (!enrollment) {
    return (
      <form onSubmit={startEnrollment}>
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        <button type="submit" disabled={pending}>
          Enable two-factor authentication
        </button>
        {error && <p role="alert">{error}</p>}
      </form>
    );
  }

  return (
    <div>
      <p>Scan this URI in your authenticator app:</p>
      <code>{enrollment.otpauth_uri}</code>
      <p>
        Or enter the secret manually: <code>{enrollment.secret_base32}</code>
      </p>
      <p>Store these backup codes now. They are shown once:</p>
      <ul>
        {enrollment.backup_codes.map((backupCode) => (
          <li key={backupCode}>
            <code>{backupCode}</code>
          </li>
        ))}
      </ul>
      <form onSubmit={confirmEnrollment}>
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
        <button type="submit" disabled={pending}>
          Confirm
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}`;

const TOTP_CHALLENGE_TSX = `import { useState } from "react";
import { parseApiError } from "./totpApi";

export function TotpChallenge({
  challengeToken,
  onVerified,
  onCancel,
}: {
  challengeToken: string;
  onVerified: () => void;
  onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function verify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      // Public challenge route: the token is the credential, no CSRF header.
      const res = await fetch("/auth/totp/verify", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ challenge_token: challengeToken, code }),
      });
      if (!res.ok) {
        const err = await parseApiError(res);
        setError(\`\${err.code}: \${err.message}\`);
        return;
      }
      onVerified();
    } finally {
      setPending(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Two-factor challenge">
      <form onSubmit={verify}>
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
        <button type="submit" disabled={pending}>
          Verify
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}`;

const TOTP_CHALLENGE_COOKIE_TSX = `import { useState } from "react";
import { parseApiError } from "./totpApi";

export function TotpChallengeCookie({
  onVerified,
  onCancel,
}: {
  onVerified: () => void;
  onCancel: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function verify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      // The HttpOnly totp_challenge cookie carries the challenge token;
      // the client never reads or stores it. No CSRF header: public route.
      const res = await fetch("/auth/totp/verify", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      if (!res.ok) {
        const err = await parseApiError(res);
        setError(\`\${err.code}: \${err.message}\`);
        return;
      }
      onVerified();
    } finally {
      setPending(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label="Two-factor challenge">
      <form onSubmit={verify}>
        <input
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]{6}"
          maxLength={6}
          value={code}
          onChange={(e) => setCode(e.target.value)}
          required
        />
        <button type="submit" disabled={pending}>
          Verify
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}`;

const TOTP_BACKUP_TSX = `import { useState } from "react";
import { parseApiError } from "./totpApi";

export function TotpBackupCodeForm({
  challengeToken,
  onVerified,
}: {
  challengeToken: string;
  onVerified: () => void;
}) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function redeem(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      // Backup codes are displayed with separators; the API expects the raw code.
      const normalized = code.replace(/[\\s-]/g, "").toUpperCase();
      const res = await fetch("/auth/totp/backup", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challenge_token: challengeToken,
          code: normalized,
        }),
      });
      if (!res.ok) {
        const err = await parseApiError(res);
        setError(\`\${err.code}: \${err.message}\`);
        return;
      }
      onVerified();
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={redeem}>
      <input
        autoComplete="off"
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder="Backup code"
        required
      />
      <button type="submit" disabled={pending}>
        Use backup code
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}`;

export default function Totp2faPage() {
  return (
    <div>
      <PageHeader
        kicker="2FA & Security"
        title="TOTP & 2FA"
        lede="Time-based one-time passwords, backup codes, and two-factor challenge flows."
      />
      <Section title="HTTP routes">
        <p>
          All TOTP endpoints are mounted under <code>/auth</code>. Enrollment
          and management routes require an authenticated session and CSRF
          verification; challenge verification routes are public. The{" "}
          <code>challenge_token</code> is optional in the body: the HttpOnly{" "}
          <code>totp_challenge</code> cookie supplies it when omitted or
          empty, and a non-empty body token wins when both are present. On
          the cookie path the response clears the cookie on success or a
          terminal 401. If
          neither is present the request fails with{" "}
          <code>VALIDATION_ERROR</code>. Bearer/JSON clients are unchanged.
        </p>
        <KeyTable
          rows={[
            [
              "POST /auth/totp/enroll",
              "Protected (require_auth + csrf_middleware). Requires a JSON password body. Rotates the pending TOTP secret and returns the otpauth URI plus 10 backup codes. A totp_code proof returns VALIDATION_ERROR before any budget is spent; a missing, blank, or ambiguous (both-fields) proof likewise fails validation. Enrolment charges its own enrol budgets before password verification. OAuth-only accounts (no usable password and no TOTP factor) can neither enrol nor unlink a provider — a recorded capability regression.",
            ],
            [
              "POST /auth/totp/confirm",
              "Protected (require_auth + csrf_middleware). Confirms enrollment by verifying an initial 6-digit TOTP code.",
            ],
            [
              "DELETE /auth/totp",
              "Protected (require_auth + csrf_middleware). Disables TOTP after verifying FreshAuthProof::Password or FreshAuthProof::TotpCode.",
            ],
            [
              "POST /auth/totp/verify",
              "Public, CSRF-exempt. Verifies a 6-digit TOTP code against a pending challenge and issues a session. challenge_token is optional when the HttpOnly totp_challenge cookie is present; a non-empty body token wins, and an empty one falls back to the cookie.",
            ],
            [
              "POST /auth/totp/backup",
              "Public, CSRF-exempt. Consumes a single-use backup code against a pending challenge and issues a session. challenge_token is optional when the HttpOnly totp_challenge cookie is present; a non-empty body token wins, and an empty one falls back to the cookie.",
            ],
          ]}
        />
        <p>
          Only one challenge is live per user at a time: minting a new
          challenge revokes the user&apos;s prior challenges in the same
          transaction, so multi-tab and multi-device logins supersede each
          other and older challenges stop working. The enrolment-confirm code
          that is accepted is burned in the activation transaction, so
          replaying it inside its window is rejected. A standalone
          (non-transactional) Mongo mint fails rather than destroying the
          prior token.
        </p>
      </Section>
      <Section title="TotpService">
        <p>
          Build the service with the shared store and config handles:{" "}
          <code>TotpService::new(store, config, auth_config)</code> takes an{" "}
          <code>Arc&lt;dyn DatabaseStore&gt;</code>, never a concrete pool. It
          encapsulates enrollment, verification, two-factor challenge tokens,
          and backup code consumption.
        </p>
        <Code code={TOTP_SERVICE_RUST} lang="rust" />
        <KeyTable
          rows={[
            [
              "enroll_totp / confirm_enrollment",
              "Generates encrypted secret + backup codes, then activates 2FA once a valid code is confirmed.",
            ],
            [
              "verify_totp / verify_backup_code",
              "Validates a 6-digit TOTP code (±1 step window) or a single-use Argon2id-hashed backup code.",
            ],
            [
              "disable_totp",
              "Removes TOTP configuration and invalidates remaining backup codes.",
            ],
            [
              "generate_two_factor_token / validate_two_factor_token / consume_two_factor_token",
              "Issues, inspects, and atomically consumes short-lived challenge tokens during login.",
            ],
            [
              "is_totp_enabled",
              "Returns whether the user has a confirmed TOTP factor.",
            ],
          ]}
        />
      </Section>
      <Section title="Custom stores">
        <p>
          A custom <code>DatabaseStore</code> must implement the TOTP-specific
          methods below. They carry the row locks and atomic guards the service
          relies on; the service never falls back to plain reads for them. See
          the{" "}
          <a href="/docs/storage-overview">Storage overview</a> page for the
          full trait layout.
        </p>
        <Code code={TOTP_STORE_RUST} lang="rust" />
        <KeyTable
          rows={[
            [
              "TotpStore::is_totp_enabled_locked",
              "Read enabled under a row share lock held until the transaction ends.",
            ],
            [
              "TotpStore::activate_pending_secret",
              "Enable exactly the pending secret that was verified, fenced on user + secret + enabled = false.",
            ],
            [
              "TotpStore::consume_backup_code",
              "Atomically remove one matched backup-code hash; false means it was already spent.",
            ],
            [
              "TotpStore::delete_secret_and_used_codes",
              "Delete the secret row and wipe the user's used-code log on disable.",
            ],
            [
              "TotpStore::record_used_code_guarded",
              "Prune old codes, then insert the replay tombstone only while the database clock is inside the acceptance window.",
            ],
            [
              "TotpStore::peek_two_factor_token",
              "Resolve a challenge token by hash without consuming it, so a mistyped code can retry.",
            ],
            [
              "StoreTx::lock_totp_user",
              "Serialize code consumption per user until the transaction ends.",
            ],
            [
              "StoreTx::now",
              "Read the database clock once per transaction as the counter reference.",
            ],
          ]}
        />
      </Section>
      <Section title="Cryptography & backup codes">
        <p>
          TOTP secrets are encrypted at rest with AES-256-GCM (
          <code>AES_KEY_BYTES = 32</code>, configured via{" "}
          <code>TOTP_ENCRYPTION_KEY</code>). Decrypted secrets are wrapped in{" "}
          <code>DecryptedSecret</code>, which zeroizes memory on drop.
        </p>
        <KeyTable
          rows={[
            ["TOTP_STEP_SECS", "30 seconds per time step, ±1 step window."],
            ["TOTP_DIGITS", "6-digit codes."],
            [
              "BACKUP_CODE_COUNT / BACKUP_CODE_LEN",
              "10 single-use backup codes, each 10 characters long, hashed with Argon2id.",
            ],
          ]}
        />
      </Section>
      <Section title="Request & response types">
        <p>
          Handler payloads live in <code>metal_auth::handler::totp</code>.
        </p>
        <Code code={TOTP_TYPES_RUST} lang="rust" />
        <Callout variant="warning" title="Backup codes are shown once">
          <code>EnrollTotpResponse.backup_codes</code> is returned only during
          enrollment. Store or display them to the user immediately; only their
          Argon2id hashes are persisted.
        </Callout>
      </Section>
      <Section title="React components">
        <p>
          The enrollment flow sends <code>X-CSRF-Token</code> read from the{" "}
          <code>csrf_token</code> cookie because enroll, confirm, and disable
          run on an authenticated session. The challenge modal and backup-code
          form post to the public routes with the <code>challenge_token</code>{" "}
          only; the cookie variant instead relies on the HttpOnly{" "}
          <code>totp_challenge</code> cookie the handler set and sends only the
          code. Every response is checked for the{" "}
          <code>{"{ code, message }"}</code> error envelope, and secrets stay in
          component state, never in logs.
        </p>
        <Code
          syncKey="totp-2fa-react"
          tabs={[
            {
              label: "totpApi.ts",
              lang: "ts",
              filename: "totpApi.ts",
              code: TOTP_API_TS,
            },
            {
              label: "TotpEnrollment",
              lang: "tsx",
              filename: "TotpEnrollment.tsx",
              code: TOTP_ENROLLMENT_TSX,
            },
            {
              label: "TotpChallenge",
              lang: "tsx",
              filename: "TotpChallenge.tsx",
              code: TOTP_CHALLENGE_TSX,
            },
            {
              label: "TotpChallengeCookie",
              lang: "tsx",
              filename: "TotpChallengeCookie.tsx",
              code: TOTP_CHALLENGE_COOKIE_TSX,
            },
            {
              label: "TotpBackupCodeForm",
              lang: "tsx",
              filename: "TotpBackupCodeForm.tsx",
              code: TOTP_BACKUP_TSX,
            },
          ]}
        />
      </Section>
      <Section title="cURL examples">
        <Code code={TOTP_CURL_FLOWS} lang="bash" />
      </Section>
    </div>
  );
}
