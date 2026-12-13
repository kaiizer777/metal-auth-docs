import { Code, KeyTable, PageHeader, Section } from "@/components";

const ENV_SNIPPET = `OAUTH_X_ENABLED=true
OAUTH_X_CLIENT_ID=<your-x-client-id>
OAUTH_X_CLIENT_SECRET=<your-x-client-secret>
OAUTH_X_REDIRECT_URI=https://<your-app-host>/auth/oauth/x/callback
OAUTH_STATE_SECRET=<at-least-32-bytes>`;

const CONFIG_SNIPPET = `use std::collections::HashMap;
use std::time::Duration;
use metal_auth::config::{OAuthConfig, ProviderConfig};
use metal_auth::oauth::XProvider;

pub fn build_x_oauth() -> Result<(OAuthConfig, XProvider), metal_auth::AppError> {
    let provider_cfg = ProviderConfig::new(
        std::env::var("OAUTH_X_CLIENT_ID").unwrap_or_default(),
        std::env::var("OAUTH_X_CLIENT_SECRET").unwrap_or_default(),
        std::env::var("OAUTH_X_REDIRECT_URI")
            .unwrap_or_else(|_| "https://app.example.com/auth/oauth/x/callback".into()),
        vec![
            "tweet.read".into(),
            "users.read".into(),
            "users.email".into(),
            "offline.access".into(),
        ],
        true,
    );
    let provider = XProvider::new(&provider_cfg, reqwest::Client::new())?;

    let mut providers = HashMap::new();
    providers.insert("x".to_string(), provider_cfg);

    let oauth_cfg = OAuthConfig {
        providers,
        state_ttl: Duration::from_secs(600),
        state_secret: std::env::var("OAUTH_STATE_SECRET").unwrap_or_default(),
        callback_base_url: "https://app.example.com".to_string(),
        ..OAuthConfig::default()
    };

    Ok((oauth_cfg, provider))
}`;

const REACT_SNIPPET = `import { useState } from "react";

const PROVIDER = "x" as const;

function readCsrfCookie(): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrf_token="));
  return match ? decodeURIComponent(match.slice("csrf_token=".length)) : null;
}

export function XSignInButton({ redirectUrl }: { redirectUrl?: string }) {
  async function signIn() {
    const params = new URLSearchParams();
    if (redirectUrl) params.set("redirect_url", redirectUrl);
    const query = params.size > 0 ? \`?\${params.toString()}\` : "";
    const csrfToken = readCsrfCookie();
    const res = await fetch(\`/auth/oauth/\${PROVIDER}\${query}\`, {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      },
    });
    if (!res.ok) return;
    const data = (await res.json()) as { authorize_url?: string };
    if (data.authorize_url) window.location.assign(data.authorize_url);
  }

  return (
    <button type="button" onClick={signIn}>
      Sign in with X
    </button>
  );
}

// The provider redirects to the backend callback, which owns the token
// exchange. This component only forwards code/state, or completes a link.
export function XLinkCallback() {
  const [error, setError] = useState<string | null>(null);

  async function completeLink() {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    if (!code || !state) {
      setError("Missing code or state in the callback URL");
      return;
    }

    const csrfToken = readCsrfCookie();
    const res = await fetch(\`/auth/oauth/\${PROVIDER}/link\`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(csrfToken ? { "X-CSRF-Token": csrfToken } : {}),
      },
      body: JSON.stringify({ code, state }),
    });
    if (!res.ok) {
      const body = (await res.json()) as { code?: string; message?: string };
      setError(\`\${body.code ?? "UNKNOWN_ERROR"}: \${body.message ?? res.statusText}\`);
    }
  }

  return (
    <div>
      <button onClick={() => void completeLink()}>Finish linking X</button>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}`;

export default function OAuthXPage() {
  return (
    <div>
      <PageHeader
        kicker="OAuth 2.0"
        title="X"
        lede="X (Twitter) OAuth 2.0 login with XProvider, PKCE S256, and confirmed_email support."
      />

      <Section title="Console setup">
        <p>
          In the X Developer Portal, enable <strong>OAuth 2.0</strong> in User
          Authentication Settings, select <strong>Web App</strong>, and add{" "}
          <code>https://&lt;your-app-host&gt;/auth/oauth/x/callback</code> as the
          Callback URI.
        </p>
      </Section>

      <Section title="Configuration">
        <p>
          <code>XProvider</code> uses OAuth 2.0 with PKCE and requests{" "}
          <code>confirmed_email</code> from the X v2 user endpoint. Configure
          your client credentials and callback URL via environment variables or{" "}
          <code>ProviderConfig</code>. These routes are mounted under both{" "}
          <code>/auth</code> and <code>/api/auth</code> (see the OAuth overview),
          so the registered redirect URI must match the deployment URL.
        </p>
        <KeyTable
          rows={[
            ["Provider ID", "x"],
            ["Authorization", "https://twitter.com/i/oauth2/authorize"],
            ["Token", "https://api.twitter.com/2/oauth2/token"],
            [
              "User",
              "https://api.twitter.com/2/users/me?user.fields=id,name,username,profile_image_url,confirmed_email",
            ],
            ["Default scopes", "tweet.read, users.read, users.email, offline.access"],
          ]}
        />
        <Code code={ENV_SNIPPET} lang="sh" />
        <Code
          tabs={[
            { label: "Rust", lang: "rust", code: CONFIG_SNIPPET },
            { label: "React", lang: "tsx", code: REACT_SNIPPET },
          ]}
        />
      </Section>

      <Section title="Routes">
        <KeyTable
          rows={[
            ["POST /auth/oauth/x", "Public + CSRF middleware (a request carrying a session cookie must present the CSRF pair). Sets the signed state cookie and redirects to X; with Accept: application/json answers 200 { authorize_url } instead."],
            ["GET /auth/oauth/x/callback", "Public, no CSRF. Handles the code/state callback and issues session cookies."],
            ["POST /auth/oauth/x/link/initiate", "Session + CSRF. Initiates linking bound to the active session; sets the signed state cookie and redirects to X; with Accept: application/json answers 200 { authorize_url } instead."],
            ["POST /auth/oauth/x/link", "Session + CSRF. Completes linking from a JSON { code, state } body."],
            ["POST /auth/oauth/x/unlink", "Session + CSRF + fresh proof. JSON body with exactly one non-empty password or totp_code. Removes the linked X identity."],
          ]}
        />
      </Section>

      <Section title="Provider gotchas">
        <p>
          <code>XProvider</code> requests <code>confirmed_email</code> from{" "}
          <code>/2/users/me</code>. When X does not return a confirmed email,
          the identity has <code>email_verified: false</code> and cannot
          auto-link by email. Enable the <code>users.email</code> scope in your X
          app settings if the login flow requires a verified email address.
        </p>
      </Section>
    </div>
  );
}
