import { Code, KeyTable, PageHeader, Section } from "@/components";

const ENV_SNIPPET = `OAUTH_APPLE_ENABLED=true
OAUTH_APPLE_CLIENT_ID=<your-services-id>
OAUTH_APPLE_CLIENT_SECRET=<optional-pre-generated-secret>
OAUTH_APPLE_REDIRECT_URI=https://<your-app-host>/auth/oauth/apple/callback
OAUTH_APPLE_TEAM_ID=<your-team-id>
OAUTH_APPLE_KEY_ID=<your-key-id>
OAUTH_APPLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----"
OAUTH_STATE_SECRET=<at-least-32-bytes>`;

const CONFIG_SNIPPET = `use std::collections::HashMap;
use std::time::Duration;
use metal_auth::config::{OAuthConfig, ProviderConfig};
use metal_auth::oauth::AppleProvider;

pub fn build_apple_oauth() -> Result<(OAuthConfig, AppleProvider), metal_auth::AppError> {
    let mut provider_cfg = ProviderConfig::new(
        std::env::var("OAUTH_APPLE_CLIENT_ID").unwrap_or_default(),
        std::env::var("OAUTH_APPLE_CLIENT_SECRET").unwrap_or_default(),
        std::env::var("OAUTH_APPLE_REDIRECT_URI")
            .unwrap_or_else(|_| "https://app.example.com/auth/oauth/apple/callback".into()),
        vec!["name".into(), "email".into()],
        true,
    );
    provider_cfg.team_id = std::env::var("OAUTH_APPLE_TEAM_ID").ok();
    provider_cfg.key_id = std::env::var("OAUTH_APPLE_KEY_ID").ok();
    provider_cfg.private_key = std::env::var("OAUTH_APPLE_PRIVATE_KEY").ok();

    let provider = AppleProvider::new(&provider_cfg, reqwest::Client::new())?;

    let mut providers = HashMap::new();
    providers.insert("apple".to_string(), provider_cfg);

    let oauth_cfg = OAuthConfig {
        providers,
        state_ttl: Duration::from_secs(600),
        state_secret: std::env::var("OAUTH_STATE_SECRET").unwrap_or_default(),
        callback_base_url: "https://app.example.com".to_string(),
        ..OAuthConfig::default()
    };

    Ok((oauth_cfg, provider))
}`;

const REACT_SNIPPET = `const PROVIDER = "apple" as const;

function readCsrfCookie(): string | null {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith("csrf_token="));
  return match ? decodeURIComponent(match.slice("csrf_token=".length)) : null;
}

export function AppleSignInButton({ redirectUrl }: { redirectUrl?: string }) {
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
      Sign in with Apple
    </button>
  );
}

export function AppleLinkButton() {
  async function link() {
    const csrfToken = readCsrfCookie();
    const res = await fetch(\`/auth/oauth/\${PROVIDER}/link/initiate\`, {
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
    <button type="button" onClick={() => void link()}>
      Link Apple account
    </button>
  );
}

// Apple posts response_mode=form_post to /auth/oauth/apple/callback, so the
// backend receives code/state, finishes linking, and redirects. The browser
// never sees code/state for this flow. Only a deployment that registers its
// own redirect URI captures them client-side and calls
// POST /auth/oauth/apple/link with a JSON { code, state } body.`;

export default function OAuthApplePage() {
  return (
    <div>
      <PageHeader
        kicker="OAuth 2.0"
        title="Apple"
        lede="Sign in with Apple using ES256 client secrets, JWKS verification, and form_post callbacks."
      />

      <Section title="Console setup">
        <p>
          In Apple Developer, register a <strong>Services ID</strong> (used as{" "}
          <code>OAUTH_APPLE_CLIENT_ID</code>), enable{" "}
          <strong>Sign in with Apple</strong>, add your domain and{" "}
          <code>https://&lt;your-app-host&gt;/auth/oauth/apple/callback</code> as
          the Return URL, and create an ES256 private key (<code>.p8</code>).
        </p>
      </Section>

      <Section title="Configuration">
        <p>
          <code>AppleProvider</code> verifies ID tokens against Apple&apos;s
          JWKS and signs short-lived client-secret JWTs with your ES256 private
          key. Set <code>team_id</code>, <code>key_id</code>, and{" "}
          <code>private_key</code> on <code>ProviderConfig</code>;{" "}
          <code>client_secret</code> can stay empty when the key is present.
          These routes are mounted under both <code>/auth</code> and{" "}
          <code>/api/auth</code> (see the OAuth overview), so the registered
          redirect URI must match the deployment URL.
        </p>
        <KeyTable
          rows={[
            ["Provider ID", "apple"],
            ["Authorization", "https://appleid.apple.com/auth/authorize"],
            ["Token", "https://appleid.apple.com/auth/token"],
            ["JWKS", "https://appleid.apple.com/auth/keys"],
            ["Issuer", "https://appleid.apple.com"],
            ["Default scopes", "name, email"],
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
            ["POST /auth/oauth/apple", "Public + CSRF middleware (a request carrying a session cookie must present the CSRF pair). Sets the signed state cookie and redirects to Apple; with Accept: application/json answers 200 { authorize_url } instead."],
            ["GET|POST /auth/oauth/apple/callback", "Public, no CSRF. GET handles code/state; POST handles Apple form_post callbacks (1 MiB limit)."],
            ["POST /auth/oauth/apple/link/initiate", "Session + CSRF. Initiates linking bound to the active session; sets the signed state cookie and redirects to Apple; with Accept: application/json answers 200 { authorize_url } instead."],
            ["POST /auth/oauth/apple/link", "Session + CSRF. Completes linking from a JSON { code, state } body."],
            ["POST /auth/oauth/apple/unlink", "Session + CSRF + fresh proof. JSON body with exactly one non-empty password or totp_code. Removes the linked Apple identity."],
          ]}
        />
      </Section>

      <Section title="Provider gotchas">
        <p>
          Apple sends <code>POST /auth/oauth/apple/callback</code> with{" "}
          <code>response_mode=form_post</code>, so your reverse proxy must allow
          cross-site <code>POST</code> requests to that path. When{" "}
          <code>client_secret</code> is empty, the ES256{" "}
          <code>private_key</code> mints the client-secret JWT at token
          exchange, so missing <code>team_id</code>, <code>key_id</code>, or{" "}
          <code>private_key</code> fails there; do not commit the key.
        </p>
      </Section>
    </div>
  );
}
