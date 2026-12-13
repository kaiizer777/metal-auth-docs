import { Code, PageHeader, Section } from "@/components";

const CARGO_TOML = `[package]
name = "metal-auth-quickstart"
version = "0.1.0"
edition = "2024"

[dependencies]
# The default features include postgres.
metal-auth = { git = "https://github.com/kaiizer777/metal-auth" }
axum = "0.8"
tokio = { version = "1", features = ["macros", "rt-multi-thread"] }`;

const ENV_VARS = `DATABASE_URL=postgres://postgres:postgres@localhost:5432/metal_auth
BASE_URL=http://127.0.0.1:3000
PORT=3000
TOTP_ENCRYPTION_KEY=$(openssl rand -hex 32)

# Optional cookie settings (defaults shown)
SESSION_COOKIE_NAME=sid
SESSION_COOKIE_PATH=/
SESSION_COOKIE_SAME_SITE=Lax
SESSION_COOKIE_SECURE=true`;

const MAIN_RS = `#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    let auth = metal_auth::Auth::from_env().await?;

    let listener = tokio::net::TcpListener::bind("127.0.0.1:3000").await?;

    axum::serve(
        listener,
        auth.into_router()
            .into_make_service_with_connect_info::<std::net::SocketAddr>(),
    )
    .await?;

    Ok(())
}`;

const RUN_CMD = `cargo run`;

const EXPLICIT_RS = `let cfg = metal_auth::Config::from_env()?;

let auth = metal_auth::Auth::new(cfg).await?;`;

const HTTP_SIGNUP = `POST /auth/signup HTTP/1.1
Host: 127.0.0.1:3000
Content-Type: application/json

{"email":"alice@example.com","password":"correct-horse-battery-staple"}

HTTP/1.1 200 OK
Content-Type: application/json

{"message":"if this email is new, a verification link has been sent"}`;

const HTTP_LOGIN = `POST /auth/login HTTP/1.1
Host: 127.0.0.1:3000
Content-Type: application/json

{"email":"alice@example.com","password":"correct-horse-battery-staple"}

HTTP/1.1 200 OK
Set-Cookie: sid=...
Set-Cookie: csrf_token=...
Content-Type: application/json

{"user_id":"3f1c2b9e-..."}`;

const HTTP_LOGIN_2FA = `HTTP/1.1 200 OK
Content-Type: application/json

{"two_factor_required":true,"challenge_token":"..."}`;

const HTTP_ERROR = `HTTP/1.1 401 Unauthorized
Content-Type: application/json

{"code":"INVALID_CREDENTIALS","message":"Invalid email or password"}`;

const AUTH_CLIENT_TSX = `const AUTH_URL =
  process.env.NEXT_PUBLIC_AUTH_URL || "http://127.0.0.1:3000";

export interface AuthError {
  code: string;
  message: string;
}

export interface LoginResult {
  user_id?: string;
  token?: string;
  two_factor_required?: boolean;
  challenge_token?: string;
}

function readCookie(name: string): string | undefined {
  const match = document.cookie
    .split("; ")
    .find((row) => row.startsWith(\`\${name}=\`));
  return match?.slice(name.length + 1);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = init.method ?? "GET";
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init.headers as Record<string, string> | undefined),
  };

  if (method !== "GET" && method !== "HEAD") {
    const csrf = readCookie("csrf_token");
    if (csrf) headers["X-CSRF-Token"] = csrf;
  }

  const res = await fetch(\`\${AUTH_URL}\${path}\`, {
    ...init,
    method,
    headers,
    credentials: "include",
  });

  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as AuthError | null;
    throw body ?? { code: \`HTTP_\${res.status}\`, message: res.statusText };
  }

  return res.json() as Promise<T>;
}

export function login(email: string, password: string) {
  return request<LoginResult>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}`;

export default function Quickstart() {
  return (
    <div>
      <PageHeader
        kicker="Getting Started"
        title="Quickstart"
        lede="Boot a working Axum server with metal-auth in under five minutes."
      />
      <Section title="Add the dependency">
        <p>
          The default <code>postgres</code> feature is all you need for a first
          run. Add <code>metal-auth</code> from the repository alongside{" "}
          <code>axum</code> and <code>tokio</code>:
        </p>
        <Code code={CARGO_TOML} lang="toml" />
      </Section>
      <Section title="Set required environment">
        <p>
          <code>Auth::from_env()</code> reads directly from the process
          environment and does not load a <code>.env</code> file. Export the
          core variables before running your binary:
        </p>
        <Code code={ENV_VARS} lang="sh" />
        <p>
          <code>DATABASE_URL</code> and <code>BASE_URL</code> are required, and{" "}
          <code>PORT</code> defaults to <code>3000</code>.{" "}
          <code>TOTP_ENCRYPTION_KEY</code> must be exactly 64 hex characters
          when set: a malformed key fails at config load. It is also required
          before the router is built, so a missing key fails at startup. The{" "}
          <code>SESSION_COOKIE_*</code> variables are optional and fall back to
          the defaults shown above.
        </p>
      </Section>
      <Section title="Minimal Axum server">
        <p>
          Build the auth stack with <code>Auth::from_env().await?</code>,
          convert it to an Axum router with <code>auth.into_router()</code>,
          and serve it with{" "}
          <code>into_make_service_with_connect_info::&lt;std::net::SocketAddr&gt;()</code>{" "}
          so per-IP rate limiting has a real client address.
        </p>
        <Code code={MAIN_RS} lang="rust" />
        <Code code={RUN_CMD} lang="sh" />
        <p>
          <code>Auth::from_env()</code> is shorthand for{" "}
          <code>Auth::new(Config::from_env()?)</code>. Call{" "}
          <code>Auth::new(cfg)</code> directly when you already hold a{" "}
          <code>Config</code>:
        </p>
        <Code code={EXPLICIT_RS} lang="rust" />
      </Section>
      <Section title="Sign up and log in">
        <p>
          Auth, session, and TOTP routes are mounted under <code>/auth</code>.
          Only the OAuth router is mounted under <code>/api/auth</code>. Send a
          signup request first; it always answers <code>200</code> with the same
          message, whether or not the email already exists.
        </p>
        <Code code={HTTP_SIGNUP} lang="http" />
        <p>
          Login sets the <code>sid</code> session cookie and a{" "}
          <code>csrf_token</code> cookie. Send{" "}
          <code>X-Auth-Type: bearer</code> to get a <code>token</code> in the
          body instead of cookies.
        </p>
        <Code code={HTTP_LOGIN} lang="http" />
        <p>
          With two-factor enabled, login returns a challenge instead of a
          session:
        </p>
        <Code code={HTTP_LOGIN_2FA} lang="http" />
        <p>Failures use the same envelope on every endpoint:</p>
        <Code code={HTTP_ERROR} lang="http" />
      </Section>
      <Section title="React client">
        <p>
          A small typed wrapper is enough to talk to the API. It sends cookies
          with <code>credentials: &quot;include&quot;</code>, copies the CSRF
          cookie into <code>X-CSRF-Token</code> on mutating requests, and parses
          the <code>{"{ code, message }"}</code> error envelope.
        </p>
        <Code code={AUTH_CLIENT_TSX} lang="tsx" />
      </Section>
    </div>
  );
}
