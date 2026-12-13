import { Code, KeyTable, PageHeader, Section } from "@/components";

const ENV_SNIPPET = `OAUTH_MICROSOFT_ENABLED=true
OAUTH_MICROSOFT_CLIENT_ID=<your-azure-app-id>
OAUTH_MICROSOFT_CLIENT_SECRET=<your-azure-client-secret>
OAUTH_MICROSOFT_REDIRECT_URI=https://<your-app-host>/auth/oauth/microsoft/callback
OAUTH_MICROSOFT_TENANT_ID=common
OAUTH_MICROSOFT_ALLOWED_TENANTS=<optional-comma-separated-tenant-ids>
OAUTH_STATE_SECRET=<at-least-32-bytes>`;

const CONFIG_SNIPPET = `use std::collections::HashMap;
use std::time::Duration;
use metal_auth::config::{OAuthConfig, ProviderConfig};
use metal_auth::oauth::MicrosoftProvider;

pub fn build_microsoft_oauth() -> Result<(OAuthConfig, MicrosoftProvider), metal_auth::AppError> {
    let mut provider_cfg = ProviderConfig::new(
        std::env::var("OAUTH_MICROSOFT_CLIENT_ID").unwrap_or_default(),
        std::env::var("OAUTH_MICROSOFT_CLIENT_SECRET").unwrap_or_default(),
        std::env::var("OAUTH_MICROSOFT_REDIRECT_URI")
            .unwrap_or_else(|_| "https://app.example.com/auth/oauth/microsoft/callback".into()),
        vec![
            "openid".into(),
            "profile".into(),
            "email".into(),
            "offline_access".into(),
        ],
        true,
    );
    provider_cfg.tenant_id = std::env::var("OAUTH_MICROSOFT_TENANT_ID").ok();
    provider_cfg.allowed_tenants = std::env::var("OAUTH_MICROSOFT_ALLOWED_TENANTS")
        .ok()
        .map(|tenants| tenants.split(',').map(|t| t.trim().to_string()).collect());

    let provider = MicrosoftProvider::new(&provider_cfg, reqwest::Client::new())?;

    let mut providers = HashMap::new();
    providers.insert("microsoft".to_string(), provider_cfg);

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

const PROVIDER = "microsoft" as const;

function readCsrfCookie(): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrf_token="));
  return match ? decodeURIComponent(match.slice("csrf_token=".length)) : null;
}

export function MicrosoftSignInButton({ redirectUrl }: { redirectUrl?: string }) {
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
      Sign in with Microsoft
    </button>
  );
}

// The provider redirects to the backend callback, which owns the token
// exchange. This component only forwards code/state, or completes a link.
export function MicrosoftLinkCallback() {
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
      <button onClick={() => void completeLink()}>Finish linking Microsoft</button>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}`;

export default function OAuthMicrosoftPage() {
  return (
    <div>
      <PageHeader
        kicker="OAuth 2.0"
        title="Microsoft"
        lede="Microsoft Entra ID (Azure AD) OIDC login with tenant templates, discovery, and JWKS validation."
      />

      <Section title="Console setup">
        <p>
          In the Microsoft Entra admin center, register an App Registration under{" "}
          <strong>Web</strong> platform and add{" "}
          <code>
            https://&lt;your-app-host&gt;/auth/oauth/microsoft/callback
          </code>{" "}
          as a Redirect URI.
        </p>
      </Section>

      <Section title="Configuration">
        <p>
          <code>MicrosoftProvider</code> supports <code>common</code>,{" "}
          <code>organizations</code>, <code>consumers</code>, or a specific
          tenant GUID via <code>tenant_id</code>, and an optional{" "}
          <code>allowed_tenants</code> list. OIDC discovery uses a 5-second
          timeout, and JWKS keys are cached for 24 hours with a 5-minute refresh
          cooldown. These routes are mounted under both <code>/auth</code> and{" "}
          <code>/api/auth</code> (see the OAuth overview), so the registered
          redirect URI must match the deployment URL.
        </p>
        <KeyTable
          rows={[
            ["Provider ID", "microsoft"],
            ["Discovery", "https://login.microsoftonline.com/{tenant}/v2.0/.well-known/openid-configuration"],
            ["Authorization", "https://login.microsoftonline.com/{tenant}/oauth2/v2.0/authorize"],
            ["Token", "https://login.microsoftonline.com/{tenant}/oauth2/v2.0/token"],
            ["JWKS", "https://login.microsoftonline.com/{tenant}/discovery/v2.0/keys"],
            ["Default scopes", "openid, profile, email, offline_access"],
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
            ["POST /auth/oauth/microsoft", "Public + CSRF middleware (a request carrying a session cookie must present the CSRF pair). Sets the signed state cookie and redirects to Microsoft; with Accept: application/json answers 200 { authorize_url } instead."],
            ["GET /auth/oauth/microsoft/callback", "Public, no CSRF. Handles the code/state callback and issues session cookies."],
            ["POST /auth/oauth/microsoft/link/initiate", "Session + CSRF. Initiates linking bound to the active session; sets the signed state cookie and redirects to Microsoft; with Accept: application/json answers 200 { authorize_url } instead."],
            ["POST /auth/oauth/microsoft/link", "Session + CSRF. Completes linking from a JSON { code, state } body."],
            ["POST /auth/oauth/microsoft/unlink", "Session + CSRF + fresh proof. JSON body with exactly one non-empty password or totp_code. Removes the linked Microsoft identity."],
          ]}
        />
      </Section>

      <Section title="Provider gotchas">
        <p>
          In <code>organizations</code> mode, the personal consumer tenant GUID (
          <code>9188040d-6c67-4c5b-b112-36a304b66dad</code>) is rejected; in{" "}
          <code>consumers</code> mode, organizational tenants are rejected.{" "}
          <code>allowed_tenants</code> is an allowlist of tenant IDs and also
          accepts the literal <code>consumers</code> for the personal tenant.
        </p>
      </Section>
    </div>
  );
}
