import { Code, KeyTable, PageHeader, Section } from "@/components";

const ENV_SNIPPET = `OAUTH_GITHUB_ENABLED=true
OAUTH_GITHUB_CLIENT_ID=<your-github-client-id>
OAUTH_GITHUB_CLIENT_SECRET=<your-github-client-secret>
OAUTH_GITHUB_REDIRECT_URI=https://<your-app-host>/auth/oauth/github/callback
OAUTH_STATE_SECRET=<at-least-32-bytes>`;

const CONFIG_SNIPPET = `use std::collections::HashMap;
use std::time::Duration;
use metal_auth::config::{OAuthConfig, ProviderConfig};
use metal_auth::oauth::GitHubProvider;

pub fn build_github_oauth() -> Result<(OAuthConfig, GitHubProvider), metal_auth::AppError> {
    let provider_cfg = ProviderConfig::new(
        std::env::var("OAUTH_GITHUB_CLIENT_ID").unwrap_or_default(),
        std::env::var("OAUTH_GITHUB_CLIENT_SECRET").unwrap_or_default(),
        std::env::var("OAUTH_GITHUB_REDIRECT_URI")
            .unwrap_or_else(|_| "https://app.example.com/auth/oauth/github/callback".into()),
        vec!["read:user".into(), "user:email".into()],
        true,
    );
    let provider = GitHubProvider::new(&provider_cfg, reqwest::Client::new())?;

    let mut providers = HashMap::new();
    providers.insert("github".to_string(), provider_cfg);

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

const PROVIDER = "github" as const;

function readCsrfCookie(): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrf_token="));
  return match ? decodeURIComponent(match.slice("csrf_token=".length)) : null;
}

export function GitHubSignInButton({ redirectUrl }: { redirectUrl?: string }) {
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
      Sign in with GitHub
    </button>
  );
}

// The provider redirects to the backend callback, which owns the token
// exchange. This component only forwards code/state, or completes a link.
export function GitHubLinkCallback() {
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
      <button onClick={() => void completeLink()}>Finish linking GitHub</button>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}`;

export default function OAuthGitHubPage() {
  return (
    <div>
      <PageHeader
        kicker="OAuth 2.0"
        title="GitHub"
        lede="GitHub OAuth login with GitHubProvider, primary verified email resolution, and PKCE."
      />

      <Section title="Console setup">
        <p>
          In GitHub Developer Settings, create an OAuth App (or GitHub App) and
          set the <strong>Authorization callback URL</strong> to{" "}
          <code>https://&lt;your-app-host&gt;/auth/oauth/github/callback</code>.
        </p>
      </Section>

      <Section title="Configuration">
        <p>
          <code>GitHubProvider</code> fetches the user profile from{" "}
          <code>/user</code> (using the numeric <code>id</code> as{" "}
          <code>provider_user_id</code>) and resolves verified email addresses
          from <code>/user/emails</code>. The <code>user:email</code> scope is
          force-appended when a custom scope list omits it. These routes are
          mounted under both <code>/auth</code> and <code>/api/auth</code> (see
          the OAuth overview), so the registered redirect URI must match the
          deployment URL.
        </p>
        <KeyTable
          rows={[
            ["Provider ID", "github"],
            ["Authorization", "https://github.com/login/oauth/authorize"],
            ["Token", "https://github.com/login/oauth/access_token"],
            ["User", "https://api.github.com/user"],
            ["Emails", "https://api.github.com/user/emails"],
            ["Default scopes", "read:user, user:email"],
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
            ["POST /auth/oauth/github", "Public + CSRF middleware (a request carrying a session cookie must present the CSRF pair). Sets the signed state cookie and redirects to GitHub; with Accept: application/json answers 200 { authorize_url } instead."],
            ["GET /auth/oauth/github/callback", "Public, no CSRF. Handles the code/state callback and issues session cookies."],
            ["POST /auth/oauth/github/link/initiate", "Session + CSRF. Initiates linking bound to the active session; sets the signed state cookie and redirects to GitHub; with Accept: application/json answers 200 { authorize_url } instead."],
            ["POST /auth/oauth/github/link", "Session + CSRF. Completes linking from a JSON { code, state } body."],
            ["POST /auth/oauth/github/unlink", "Session + CSRF + fresh proof. JSON body with exactly one non-empty password or totp_code. Removes the linked GitHub identity."],
          ]}
        />
      </Section>

      <Section title="Provider gotchas">
        <p>
          GitHub does not always return a public email on <code>/user</code>.
          Keep <code>user:email</code> in scopes so <code>GitHubProvider</code>{" "}
          can query <code>/user/emails</code> and select the primary verified
          address. On GitHub Enterprise, override{" "}
          <code>userinfo_url</code> and the emails endpoint derives from it.
        </p>
      </Section>
    </div>
  );
}
