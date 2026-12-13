import { Code, KeyTable, PageHeader, Section } from "@/components";

const PKCE_SNIPPET = `use metal_auth::oauth::{generate_pkce, verify_pkce};

pub fn pkce_example() -> Result<(), metal_auth::AppError> {
    let pkce = generate_pkce()?;
    assert_eq!(pkce.method, "S256");
    assert!(verify_pkce(&pkce.verifier, &pkce.challenge));
    Ok(())
}`;

const STATE_SNIPPET = `use chrono::{Duration, Utc};
use metal_auth::oauth::{
    OAuthStatePayload, create_state_cookie_value, generate_state_token, validate_state,
};

pub fn state_example(secret: &[u8], code_verifier: String) -> Result<(), metal_auth::AppError> {
    let token = generate_state_token();
    let payload = OAuthStatePayload {
        token: token.clone(),
        provider_id: "google".to_string(),
        code_verifier,
        redirect_url: Some("/dashboard".to_string()),
        expires_at: Utc::now() + Duration::minutes(10),
        user_id: None,
        session_hash: None,
    };

    let cookie_val = create_state_cookie_value(&payload, secret)?;
    let validated = validate_state(&cookie_val, &token, "google", secret)?;
    assert_eq!(validated.provider_id, "google");
    Ok(())
}`;

const CONFIG_SNIPPET = `use std::collections::HashMap;
use std::time::Duration;
use metal_auth::config::{OAuthConfig, ProviderConfig};

pub fn build_oauth_config() -> OAuthConfig {
    let mut providers = HashMap::new();
    providers.insert(
        "google".to_string(),
        ProviderConfig::new(
            std::env::var("OAUTH_GOOGLE_CLIENT_ID").unwrap_or_default(),
            std::env::var("OAUTH_GOOGLE_CLIENT_SECRET").unwrap_or_default(),
            "https://app.example.com/auth/oauth/google/callback",
            vec!["openid".into(), "email".into(), "profile".into()],
            true,
        ),
    );

    OAuthConfig {
        providers,
        state_cookie_name: "oauth_state".to_string(),
        state_cookie_path: "/".to_string(),
        state_ttl: Duration::from_secs(600),
        state_secret: std::env::var("OAUTH_STATE_SECRET").unwrap_or_default(),
        callback_base_url: "https://app.example.com".to_string(),
    }
}`;

const SERVICE_SNIPPET = `use std::sync::Arc;
use metal_auth::{
    Config, DatabaseStore, OAuthService, SessionService, SharedStateStore, TotpService,
};

pub fn build_oauth_service(
    store: Arc<dyn DatabaseStore>,
    config: Arc<Config>,
    session_service: Arc<SessionService>,
    totp_service: Arc<TotpService>,
    shared_state_store: Arc<dyn SharedStateStore>,
) -> Result<OAuthService, metal_auth::AppError> {
    OAuthService::new(
        store,
        config,
        session_service,
        totp_service,
        shared_state_store,
    )
}`;

const OUTCOME_SNIPPET = `use metal_auth::oauth::OAuthCallbackOutcome;

pub fn handle_outcome(outcome: OAuthCallbackOutcome) {
    match outcome {
        OAuthCallbackOutcome::Login(res) => {
            let _token = res.raw_token;
            let _redirect = res.redirect_url;
        }
        OAuthCallbackOutcome::TwoFactorRequired {
            challenge_token,
            redirect_url,
            ..
        } => {
            let _ = (challenge_token, redirect_url);
        }
        OAuthCallbackOutcome::Linked { user, account, .. } => {
            let _ = (user.id, account.provider_id);
        }
        _ => {}
    }
}`;

const REACT_CLIENT_SNIPPET = `import { useEffect, useState } from "react";

export type OAuthProviderId =
  | "google"
  | "github"
  | "apple"
  | "microsoft"
  | "discord"
  | "facebook"
  | "x";

const PROVIDERS: readonly OAuthProviderId[] = [
  "google",
  "github",
  "apple",
  "microsoft",
  "discord",
  "facebook",
  "x",
];

export function isOAuthProviderId(value: string): value is OAuthProviderId {
  return PROVIDERS.some((provider) => provider === value);
}

export interface OAuthAccount {
  id: string;
  user_id: string;
  provider_id: string;
  provider_user_id: string;
  email: string;
  created_at: string;
  updated_at: string;
}

export function isOAuthAccount(value: unknown): value is OAuthAccount {
  if (typeof value !== "object" || value === null) return false;
  const account = value as Record<string, unknown>;
  return (
    typeof account.id === "string" &&
    typeof account.user_id === "string" &&
    typeof account.provider_id === "string" &&
    typeof account.provider_user_id === "string" &&
    typeof account.email === "string" &&
    typeof account.created_at === "string" &&
    typeof account.updated_at === "string"
  );
}

export function readCsrfCookie(): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrf_token="));
  return match ? decodeURIComponent(match.slice("csrf_token=".length)) : null;
}

function isApiError(value: unknown): value is { code?: string; message?: string } {
  if (typeof value !== "object" || value === null) return false;
  const body = value as Record<string, unknown>;
  return (
    (body.code === undefined || typeof body.code === "string") &&
    (body.message === undefined || typeof body.message === "string")
  );
}

export async function formatApiError(res: Response): Promise<string> {
  try {
    const body: unknown = await res.json();
    if (!isApiError(body)) return \`UNKNOWN_ERROR: \${res.statusText}\`;
    return \`\${body.code ?? "UNKNOWN_ERROR"}: \${body.message ?? res.statusText}\`;
  } catch {
    return \`UNKNOWN_ERROR: \${res.statusText}\`;
  }
}

export function SignInButton({
  provider,
  redirectUrl,
}: {
  provider: OAuthProviderId;
  redirectUrl?: string;
}) {
  function signIn() {
    const params = new URLSearchParams();
    if (redirectUrl) params.set("redirect_url", redirectUrl);
    const query = params.size > 0 ? \`?\${params.toString()}\` : "";
    // Top-level form POST: a navigation request takes the redirect
    // arm, answering 302 to the provider with a signed state
    // cookie and no JSON body, so the browser itself must make
    // the request and follow it. A fetch cannot navigate this
    // page, and a manual-redirect response hides the Location
    // header. JSON clients (Accept: application/json as an exact
    // media range, multi-field OK, or x-auth-type: bearer) get
    // 200 {"authorize_url": ...} with the same cookie, and
    // navigate to it. This needs no ambient cookies: the CSRF
    // middleware passes a headerless POST only when no session
    // or csrf_token cookie (and no x-csrf-token header) is sent.
    const form = document.createElement("form");
    form.method = "POST";
    form.action = \`/auth/oauth/\${provider}\${query}\`;
    document.body.appendChild(form);
    form.submit();
  }

  return (
    <button type="button" onClick={signIn}>
      Sign in with {provider}
    </button>
  );
}

// The provider redirects to the backend callback, which owns the token
// exchange. This component only forwards code/state, or completes a link.
export function OAuthCallback({
  provider,
  linking = false,
}: {
  provider: OAuthProviderId;
  linking?: boolean;
}) {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    if (!code || !state) {
      setError("Missing code or state in the callback URL");
      return;
    }

    if (!linking) {
      const query = new URLSearchParams({ code, state });
      window.location.replace(
        \`/auth/oauth/\${provider}/callback?\${query.toString()}\`,
      );
      return;
    }

    const csrfToken = readCsrfCookie();
    void fetch(\`/auth/oauth/\${provider}/link\`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      },
      body: JSON.stringify({ code, state }),
    }).then(async (res) => {
      if (!res.ok) setError(await formatApiError(res));
    });
  }, [provider, linking]);

  return error ? <p role="alert">{error}</p> : null;
}`;

const REACT_ACCOUNTS_SNIPPET = `import { useCallback, useEffect, useState } from "react";
import {
  formatApiError,
  isOAuthAccount,
  isOAuthProviderId,
  readCsrfCookie,
  type OAuthAccount,
  type OAuthProviderId,
} from "./oauth-client";

export function AccountsPanel({
  availableProviders,
}: {
  availableProviders: OAuthProviderId[];
}) {
  const [accounts, setAccounts] = useState<OAuthAccount[]>([]);
  const [error, setError] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    const res = await fetch("/auth/oauth/accounts", { credentials: "include" });
    if (!res.ok) {
      setError(await formatApiError(res));
      return;
    }
    const data: unknown = await res.json();
    if (!Array.isArray(data) || !data.every(isOAuthAccount)) {
      setError("Unexpected response from /auth/oauth/accounts");
      return;
    }
    setAccounts(data);
  }, []);

  useEffect(() => {
    void loadAccounts();
  }, [loadAccounts]);

  async function link(providerId: OAuthProviderId) {
    const csrfToken = readCsrfCookie();
    const res = await fetch(\`/auth/oauth/\${providerId}/link/initiate\`, {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      },
    });
    if (!res.ok) {
      setError(await formatApiError(res));
      return;
    }
    const data = (await res.json()) as { authorize_url?: string };
    if (data.authorize_url) window.location.assign(data.authorize_url);
  }

  async function unlink(
    providerId: string,
    proof: { password: string } | { totp_code: string },
  ) {
    if (!isOAuthProviderId(providerId)) {
      setError(\`Unsupported provider: \${providerId}\`);
      return;
    }
    const csrfToken = readCsrfCookie();
    const res = await fetch(\`/auth/oauth/\${providerId}/unlink\`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      },
      body: JSON.stringify(proof),
    });
    if (!res.ok) {
      setError(await formatApiError(res));
      return;
    }
    await loadAccounts();
  }

  return (
    <div>
      {accounts.length === 0 ? <p>No linked accounts</p> : null}
      <ul>
        {accounts.map((account) => (
          <li key={account.id}>
            {account.provider_id} ({account.email})
            <button
              onClick={() => {
                const password = window.prompt(
                  "Confirm with your account password to unlink",
                );
                if (password) {
                  void unlink(account.provider_id, { password });
                }
              }}
            >
              Unlink
            </button>
          </li>
        ))}
      </ul>
      {availableProviders.map((provider) => (
        <button
          key={provider}
          onClick={() => void link(provider)}
        >
          Link {provider}
        </button>
      ))}
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}`;

export default function OAuthOverviewPage() {
  return (
    <div>
      <PageHeader
        kicker="OAuth 2.0"
        title="Overview & security"
        lede="PKCE (S256), HMAC-SHA256 state cookies, OAuthService, and the seven built-in providers."
      />

      <Section title="Supported providers">
        <p>
          <code>metal-auth</code> ships seven built-in OAuth 2.0 / OIDC providers
          listed in <code>SUPPORTED_PROVIDERS</code>:{" "}
          <code>google</code>, <code>github</code>, <code>apple</code>,{" "}
          <code>microsoft</code>, <code>discord</code>, <code>facebook</code>,
          and <code>x</code>. Each provider is opt-in via{" "}
          <code>ProviderConfig</code> and shares a 10-second HTTP timeout (
          <code>OAUTH_HTTP_TIMEOUT</code>) and a 1 MiB response body limit (
          <code>OAUTH_BODY_LIMIT</code>).
        </p>
      </Section>

      <Section title="PKCE (S256)">
        <p>
          Every authorization request uses RFC 7636 PKCE with the{" "}
          <code>S256</code> method. <code>generate_pkce()</code> draws 32 CSPRNG
          bytes, encodes them as a 43-character unpadded base64url{" "}
          <code>verifier</code>, and derives the SHA-256{" "}
          <code>challenge</code>. The <code>plain</code> method is prohibited;{" "}
          <code>verify_pkce()</code> checks the verifier in constant time.
        </p>
        <Code code={PKCE_SNIPPET} lang="rust" />
      </Section>

      <Section title="HMAC-SHA256 state cookie">
        <p>
          CSRF and replay protection are enforced via{" "}
          <code>OAuthStatePayload</code> signed with HMAC-SHA256 and stored in
          an <code>HttpOnly</code> cookie as{" "}
          <code>{"<payload_b64>.<hmac_sig_b64>"}</code> (capped at 4096 bytes).
          The payload binds the 32-byte CSPRNG <code>token</code>,{" "}
          <code>provider_id</code>, PKCE <code>code_verifier</code>, optional{" "}
          <code>redirect_url</code>, <code>expires_at</code>, and—for account
          linking—<code>user_id</code> and <code>session_hash</code>.
        </p>
        <Code code={STATE_SNIPPET} lang="rust" />
      </Section>

      <Section title="OAuthProvider trait">
        <p>
          All providers implement the async <code>OAuthProvider</code> trait,
          returning normalized <code>UserInfo</code> (<code>OAuthUserInfo</code>)
          and <code>TokenResponse</code> (<code>OAuthTokenResponse</code>)
          values. <code>email_verified</code> is <code>true</code> only when the
          provider asserts verification and the address is non-empty.
        </p>
        <KeyTable
          rows={[
            ["id(&self)", "Canonical slug matching ProviderConfig and SUPPORTED_PROVIDERS."],
            ["auth_url(&self, state, code_challenge)", "Builds the provider authorization URL with PKCE and state."],
            ["exchange_code(&self, code, code_verifier)", "Exchanges the authorization code and PKCE verifier for tokens."],
            ["fetch_user_info(&self, tokens)", "Retrieves and normalizes UserInfo; rejects malformed responses with AppError::OAuthProviderError."],
          ]}
        />
      </Section>

      <Section title="OAuthConfig & ProviderConfig wiring">
        <p>
          Configure OAuth globally via <code>OAuthConfig</code> and opt into
          each provider with a <code>ProviderConfig</code> entry keyed by its
          canonical slug. <code>state_secret</code> must be at least 32 bytes
          when any provider is enabled.
        </p>
        <Code code={CONFIG_SNIPPET} lang="rust" />
      </Section>

      <Section title="OAuthService & callback outcomes">
        <p>
          <code>OAuthService</code> coordinates initiation, state validation,
          token exchange, user provisioning, and account linking (including{" "}
          <code>link_account_identity</code> for verified identity binding).{" "}
          <code>OAuthCallbackOutcome</code> is <code>#[non_exhaustive]</code>{" "}
          and distinguishes standard login, TOTP second-factor challenges,
          and account linking. On the two-factor outcome, a browser callback
          answers <code>302</code> to the sanitized destination and sets a
          short-lived HttpOnly <code>totp_challenge</code> cookie (
          <code>Path=/</code>, Max-Age equal to the challenge TTL); the token
          never appears in a URL. Bearer/JSON clients instead receive{" "}
          <code>200</code> with{" "}
          <code>
            &#123; &quot;two_factor_required&quot;: true, &quot;challenge_token&quot;:
            …
          &#125;
          </code>{" "}
          and no challenge cookie.
        </p>
        <p>
          On the <code>Login</code> outcome, a presented live session for a
          different user rejects the callback with <code>OAuthStateInvalid</code>:
          the session minted for the callback user is discarded and the
          presented victim session is left untouched. Session lookup errors
          other than not-found or expired fail closed the same way; an absent
          or expired session cookie proceeds. This guard runs only on the
          non-bearer Login path, because bearer callbacks return the JSON
          success body earlier. Apple&apos;s cross-site <code>form_post</code>{" "}
          POST lacks the <code>SameSite=Lax</code> session cookie, so the guard
          cannot see a victim session in that case; the signed state still
          binds the request.
        </p>
        <Code
          tabs={[
            {
              label: "build_oauth_service",
              lang: "rust",
              code: SERVICE_SNIPPET,
            },
            {
              label: "handle_outcome",
              lang: "rust",
              code: OUTCOME_SNIPPET,
            },
          ]}
        />
      </Section>

      <Section title="HTTP endpoints (oauth_routes)">
        <p>
          Mount <code>oauth_routes</code> on your Axum router to expose the
          built-in login, callback, link, unlink, and account-listing handlers.
          The OAuth router is nested at both <code>/auth</code> and{" "}
          <code>/api/auth</code>, so every path below also resolves under{" "}
          <code>/api/auth</code>. Register the same callback URL with each
          provider that your deployment serves:{" "}
          <code>https://&lt;your-app-host&gt;/auth/oauth/&#123;provider&#125;/callback</code>.
        </p>
        <KeyTable
          rows={[
            ["POST /auth/oauth/{provider}", "Public + CSRF middleware (a request carrying a session cookie must present the CSRF pair). Initiates login, sets the signed state cookie, and answers 302 to the provider; with Accept: application/json answers 200 { authorize_url } instead."],
            ["GET /auth/oauth/{provider}/callback", "Public, no CSRF. Handles code/state; sets session/CSRF cookies, or on the two-factor outcome answers 302 with a short-lived HttpOnly totp_challenge cookie (bearer/JSON clients get the 200 challenge body instead)."],
            ["POST /auth/oauth/{provider}/callback", "Public, no CSRF. Handles form_post callbacks (Apple Sign In) with a 1 MiB body limit."],
            ["POST /auth/oauth/{provider}/link/initiate", "Session + CSRF. Initiates linking bound to the active session_hash; sets the signed state cookie and answers 302 to the provider; with Accept: application/json answers 200 { authorize_url } instead."],
            ["POST /auth/oauth/{provider}/link", "Session + CSRF. Completes linking from a JSON { code, state } body."],
            ["POST /auth/oauth/{provider}/unlink", "Session + CSRF + fresh proof. JSON body with exactly one non-empty password or totp_code. Removes a linked OAuth provider from the user."],
            ["GET /auth/oauth/accounts", "Session required, no CSRF. Lists OAuth accounts linked to the current user."],
          ]}
        />
      </Section>

      <Section title="React client">
        <p>
          The browser never exchanges the authorization code: the callback
          component forwards <code>code</code>/<code>state</code> to the backend
          (or to the link endpoint when linking). Send cookies with{" "}
          <code>credentials: &quot;include&quot;</code> and add{" "}
          <code>X-CSRF-Token</code> from the <code>csrf_token</code> cookie on{" "}
          <code>POST</code> initiation, link completion, and unlink. Unlink
          additionally requires a JSON body with exactly one non-empty proof:{" "}
          <code>password</code> or <code>totp_code</code>. Errors use the{" "}
          <code>&#123; code, message &#125;</code> envelope.
        </p>
        <Code
          syncKey="oauth-overview-react"
          tabs={[
            {
              label: "oauth-client.tsx",
              lang: "tsx",
              filename: "oauth-client.tsx",
              code: REACT_CLIENT_SNIPPET,
            },
            {
              label: "AccountsPanel.tsx",
              lang: "tsx",
              filename: "AccountsPanel.tsx",
              code: REACT_ACCOUNTS_SNIPPET,
            },
          ]}
        />
      </Section>
    </div>
  );
}
