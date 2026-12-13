import { Code, KeyTable, PageHeader, Section } from "@/components";

const ENV_SNIPPET = `OAUTH_FACEBOOK_ENABLED=true
OAUTH_FACEBOOK_CLIENT_ID=<your-facebook-app-id>
OAUTH_FACEBOOK_CLIENT_SECRET=<your-facebook-app-secret>
OAUTH_FACEBOOK_REDIRECT_URI=https://<your-app-host>/auth/oauth/facebook/callback
OAUTH_FACEBOOK_APPSECRET_PROOF_ENABLED=true
OAUTH_STATE_SECRET=<at-least-32-bytes>`;

const CONFIG_SNIPPET = `use std::collections::HashMap;
use std::time::Duration;
use metal_auth::config::{OAuthConfig, ProviderConfig};
use metal_auth::oauth::FacebookProvider;

pub fn build_facebook_oauth() -> Result<(OAuthConfig, FacebookProvider), metal_auth::AppError> {
    let mut provider_cfg = ProviderConfig::new(
        std::env::var("OAUTH_FACEBOOK_CLIENT_ID").unwrap_or_default(),
        std::env::var("OAUTH_FACEBOOK_CLIENT_SECRET").unwrap_or_default(),
        std::env::var("OAUTH_FACEBOOK_REDIRECT_URI")
            .unwrap_or_else(|_| "https://app.example.com/auth/oauth/facebook/callback".into()),
        vec!["email".into(), "public_profile".into()],
        true,
    );
    provider_cfg.appsecret_proof_enabled = Some(true);

    let provider = FacebookProvider::new(&provider_cfg, reqwest::Client::new())?;

    let mut providers = HashMap::new();
    providers.insert("facebook".to_string(), provider_cfg);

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

const PROVIDER = "facebook" as const;

function readCsrfCookie(): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrf_token="));
  return match ? decodeURIComponent(match.slice("csrf_token=".length)) : null;
}

export function FacebookSignInButton({ redirectUrl }: { redirectUrl?: string }) {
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
      Sign in with Facebook
    </button>
  );
}

// The provider redirects to the backend callback, which owns the token
// exchange. This component only forwards code/state, or completes a link.
export function FacebookLinkCallback() {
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
      <button onClick={() => void completeLink()}>Finish linking Facebook</button>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}`;

export default function OAuthFacebookPage() {
  return (
    <div>
      <PageHeader
        kicker="OAuth 2.0"
        title="Facebook"
        lede="Facebook Graph API v19.0 OAuth login with FacebookProvider and debug_token verification."
      />

      <Section title="Console setup">
        <p>
          In Meta for Developers, add the <strong>Facebook Login</strong>{" "}
          product to your app and add{" "}
          <code>
            https://&lt;your-app-host&gt;/auth/oauth/facebook/callback
          </code>{" "}
          to <strong>Valid OAuth Redirect URIs</strong>.
        </p>
      </Section>

      <Section title="Configuration">
        <p>
          <code>FacebookProvider</code> integrates with Graph API v19.0,
          verifying tokens via <code>debug_token</code> and fetching profile
          fields from <code>/me</code>. Set{" "}
          <code>appsecret_proof_enabled</code> on <code>ProviderConfig</code> to
          sign Graph API calls with HMAC-SHA256. These routes are mounted under
          both <code>/auth</code> and <code>/api/auth</code> (see the OAuth
          overview), so the registered redirect URI must match the deployment
          URL.
        </p>
        <KeyTable
          rows={[
            ["Provider ID", "facebook"],
            ["Authorization", "https://www.facebook.com/v19.0/dialog/oauth"],
            ["Token", "https://graph.facebook.com/v19.0/oauth/access_token"],
            ["UserInfo", "https://graph.facebook.com/v19.0/me"],
            ["Debug Token", "https://graph.facebook.com/v19.0/debug_token"],
            ["Default scopes", "email, public_profile"],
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
            ["POST /auth/oauth/facebook", "Public + CSRF middleware (a request carrying a session cookie must present the CSRF pair). Sets the signed state cookie and redirects to Facebook; with Accept: application/json answers 200 { authorize_url } instead."],
            ["GET /auth/oauth/facebook/callback", "Public, no CSRF. Handles the code/state callback and issues session cookies."],
            ["POST /auth/oauth/facebook/link/initiate", "Session + CSRF. Initiates linking bound to the active session; sets the signed state cookie and redirects to Facebook; with Accept: application/json answers 200 { authorize_url } instead."],
            ["POST /auth/oauth/facebook/link", "Session + CSRF. Completes linking from a JSON { code, state } body."],
            ["POST /auth/oauth/facebook/unlink", "Session + CSRF + fresh proof. JSON body with exactly one non-empty password or totp_code. Removes the linked Facebook identity."],
          ]}
        />
      </Section>

      <Section title="Provider gotchas">
        <p>
          <code>FacebookProvider</code> verifies the issued token against{" "}
          <code>/v19.0/debug_token</code> before reading profile fields from{" "}
          <code>/v19.0/me</code>. The legacy{" "}
          <code>OAUTH_FACEBOOK_APPSECRET_PROOF</code> variable is still read as a
          fallback when <code>OAUTH_FACEBOOK_APPSECRET_PROOF_ENABLED</code> is
          empty.
        </p>
      </Section>
    </div>
  );
}
