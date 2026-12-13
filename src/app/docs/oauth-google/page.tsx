import { Code, KeyTable, PageHeader, Section } from "@/components";

const ENV_SNIPPET = `OAUTH_GOOGLE_ENABLED=true
OAUTH_GOOGLE_CLIENT_ID=<your-google-client-id>
OAUTH_GOOGLE_CLIENT_SECRET=<your-google-client-secret>
OAUTH_GOOGLE_REDIRECT_URI=https://<your-app-host>/auth/oauth/google/callback
OAUTH_STATE_SECRET=<at-least-32-bytes>`;

const CONFIG_SNIPPET = `use std::collections::HashMap;
use std::time::Duration;
use metal_auth::config::{OAuthConfig, ProviderConfig};
use metal_auth::oauth::GoogleProvider;

pub fn build_google_oauth() -> Result<(OAuthConfig, GoogleProvider), metal_auth::AppError> {
    let provider_cfg = ProviderConfig::new(
        std::env::var("OAUTH_GOOGLE_CLIENT_ID").unwrap_or_default(),
        std::env::var("OAUTH_GOOGLE_CLIENT_SECRET").unwrap_or_default(),
        std::env::var("OAUTH_GOOGLE_REDIRECT_URI")
            .unwrap_or_else(|_| "https://app.example.com/auth/oauth/google/callback".into()),
        vec!["openid".into(), "email".into(), "profile".into()],
        true,
    );
    let provider = GoogleProvider::new(&provider_cfg, reqwest::Client::new())?;

    let mut providers = HashMap::new();
    providers.insert("google".to_string(), provider_cfg);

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

const PROVIDER = "google" as const;

function readCsrfCookie(): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrf_token="));
  return match ? decodeURIComponent(match.slice("csrf_token=".length)) : null;
}

export function GoogleSignInButton({ redirectUrl }: { redirectUrl?: string }) {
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
      Sign in with Google
    </button>
  );
}

// The provider redirects to the backend callback, which owns the token
// exchange. This component only forwards code/state, or completes a link.
export function GoogleLinkCallback() {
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
      <button onClick={() => void completeLink()}>Finish linking Google</button>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}`;

export default function OAuthGooglePage() {
  return (
    <div>
      <PageHeader
        kicker="OAuth 2.0"
        title="Google"
        lede="OpenID Connect login with GoogleProvider, PKCE S256, and verified email enforcement."
      />

      <Section title="Console setup">
        <p>
          In the Google Cloud Console, create an OAuth 2.0 Client ID (Web
          application) and add{" "}
          <code>https://&lt;your-app-host&gt;/auth/oauth/google/callback</code>{" "}
          to <strong>Authorized redirect URIs</strong>.
        </p>
      </Section>

      <Section title="Configuration">
        <p>
          Configure Google via environment variables or{" "}
          <code>ProviderConfig</code>. <code>GoogleProvider::new</code> validates
          the client credentials and redirect URI, then uses the standard OIDC
          userinfo endpoint to populate <code>UserInfo</code> with Google&apos;s
          stable <code>sub</code> identifier. These routes are mounted under
          both <code>/auth</code> and <code>/api/auth</code> (see the OAuth
          overview), so the registered redirect URI must match the deployment
          URL.
        </p>
        <KeyTable
          rows={[
            ["Provider ID", "google"],
            ["Authorization", "https://accounts.google.com/o/oauth2/v2/auth"],
            ["Token", "https://oauth2.googleapis.com/token"],
            ["UserInfo", "https://openidconnect.googleapis.com/v1/userinfo"],
            ["Default scopes", "openid, email, profile"],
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
            ["POST /auth/oauth/google", "Public + CSRF middleware (a request carrying a session cookie must present the CSRF pair). Sets the signed state cookie and redirects to Google; with Accept: application/json answers 200 { authorize_url } instead."],
            ["GET /auth/oauth/google/callback", "Public, no CSRF. Handles the code/state callback and issues session cookies."],
            ["POST /auth/oauth/google/link/initiate", "Session + CSRF. Initiates linking bound to the active session; sets the signed state cookie and redirects to Google; with Accept: application/json answers 200 { authorize_url } instead."],
            ["POST /auth/oauth/google/link", "Session + CSRF. Completes linking from a JSON { code, state } body."],
            ["POST /auth/oauth/google/unlink", "Session + CSRF + fresh proof. JSON body with exactly one non-empty password or totp_code. Removes the linked Google identity."],
          ]}
        />
      </Section>

      <Section title="Provider gotchas">
        <p>
          <code>GoogleProvider</code> populates <code>UserInfo</code> from the
          OIDC userinfo endpoint using Google&apos;s stable <code>sub</code>{" "}
          claim and sets <code>email_verified</code> only when Google asserts{" "}
          <code>email_verified: true</code> and the email is non-empty.
        </p>
      </Section>
    </div>
  );
}
