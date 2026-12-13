import { Code, KeyTable, PageHeader, Section } from "@/components";

const ENV_SNIPPET = `OAUTH_DISCORD_ENABLED=true
OAUTH_DISCORD_CLIENT_ID=<your-discord-client-id>
OAUTH_DISCORD_CLIENT_SECRET=<your-discord-client-secret>
OAUTH_DISCORD_REDIRECT_URI=https://<your-app-host>/auth/oauth/discord/callback
OAUTH_STATE_SECRET=<at-least-32-bytes>`;

const CONFIG_SNIPPET = `use std::collections::HashMap;
use std::time::Duration;
use metal_auth::config::{OAuthConfig, ProviderConfig};
use metal_auth::oauth::DiscordProvider;

pub fn build_discord_oauth() -> Result<(OAuthConfig, DiscordProvider), metal_auth::AppError> {
    let provider_cfg = ProviderConfig::new(
        std::env::var("OAUTH_DISCORD_CLIENT_ID").unwrap_or_default(),
        std::env::var("OAUTH_DISCORD_CLIENT_SECRET").unwrap_or_default(),
        std::env::var("OAUTH_DISCORD_REDIRECT_URI")
            .unwrap_or_else(|_| "https://app.example.com/auth/oauth/discord/callback".into()),
        vec!["identify".into(), "email".into()],
        true,
    );
    let provider = DiscordProvider::new(&provider_cfg, reqwest::Client::new())?;

    let mut providers = HashMap::new();
    providers.insert("discord".to_string(), provider_cfg);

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

const PROVIDER = "discord" as const;

function readCsrfCookie(): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrf_token="));
  return match ? decodeURIComponent(match.slice("csrf_token=".length)) : null;
}

export function DiscordSignInButton({ redirectUrl }: { redirectUrl?: string }) {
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
      Sign in with Discord
    </button>
  );
}

// The provider redirects to the backend callback, which owns the token
// exchange. This component only forwards code/state, or completes a link.
export function DiscordLinkCallback() {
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
      <button onClick={() => void completeLink()}>Finish linking Discord</button>
      {error ? <p role="alert">{error}</p> : null}
    </div>
  );
}`;

export default function OAuthDiscordPage() {
  return (
    <div>
      <PageHeader
        kicker="OAuth 2.0"
        title="Discord"
        lede="Discord OAuth 2.0 login with DiscordProvider, PKCE S256, and verified email checks."
      />

      <Section title="Console setup">
        <p>
          In the Discord Developer Portal, open your application&apos;s{" "}
          <strong>OAuth2</strong> settings and add{" "}
          <code>https://&lt;your-app-host&gt;/auth/oauth/discord/callback</code>{" "}
          under <strong>Redirects</strong>.
        </p>
      </Section>

      <Section title="Configuration">
        <p>
          <code>DiscordProvider</code> exchanges the authorization code with
          PKCE and fetches the user profile from{" "}
          <code>/api/users/@me</code>. It always requests the{" "}
          <code>email</code> scope and accepts only verified Discord emails for
          provisioning or account linking. These routes are mounted under both{" "}
          <code>/auth</code> and <code>/api/auth</code> (see the OAuth
          overview), so the registered redirect URI must match the deployment
          URL.
        </p>
        <KeyTable
          rows={[
            ["Provider ID", "discord"],
            ["Authorization", "https://discord.com/api/oauth2/authorize"],
            ["Token", "https://discord.com/api/oauth2/token"],
            ["User", "https://discord.com/api/users/@me"],
            ["Default scopes", "identify, email"],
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
            ["POST /auth/oauth/discord", "Public + CSRF middleware (a request carrying a session cookie must present the CSRF pair). Sets the signed state cookie and redirects to Discord; with Accept: application/json answers 200 { authorize_url } instead."],
            ["GET /auth/oauth/discord/callback", "Public, no CSRF. Handles the code/state callback and issues session cookies."],
            ["POST /auth/oauth/discord/link/initiate", "Session + CSRF. Initiates linking bound to the active session; sets the signed state cookie and redirects to Discord; with Accept: application/json answers 200 { authorize_url } instead."],
            ["POST /auth/oauth/discord/link", "Session + CSRF. Completes linking from a JSON { code, state } body."],
            ["POST /auth/oauth/discord/unlink", "Session + CSRF + fresh proof. JSON body with exactly one non-empty password or totp_code. Removes the linked Discord identity."],
          ]}
        />
      </Section>

      <Section title="Provider gotchas">
        <p>
          <code>DiscordProvider</code> requires <code>verified: true</code> and
          a non-empty Discord email; otherwise the callback fails with{" "}
          <code>OAuthEmailUnverified</code> instead of provisioning the user.
          The <code>email</code> scope is force-appended when custom scopes omit
          it.
        </p>
      </Section>
    </div>
  );
}
