import { NAV_SECTIONS } from "@/nav";
import { normalizeDocPathname, slugifySectionTitle, type TocHeading } from "@/lib/docs-ui";

type TocEntry = readonly [text: string] | readonly [text: string, id: string];

function expand(entries: readonly TocEntry[]): TocHeading[] {
  return entries.map(([text, id]) => ({
    id: id ?? slugifySectionTitle(text),
    text,
    level: 2,
  }));
}

const RAW_TOC_ROUTES: Record<string, readonly TocEntry[]> = {
  "/docs/getting-started": [
    ["What metal-auth is"],
    ["Map"],
    ["Environment"],
    ["Choose a backend"],
    ["React client"],
    ["Reading order"],
    ["Where detail lives"],
  ],
  "/docs/installation": [
    ["Toolchain requirements"],
    ["Cargo dependency"],
    ["Feature flags"],
  ],
  "/docs/quickstart": [
    ["Set required environment"],
    ["Minimal Axum server"],
    ["Verify the running server"],
  ],
  "/docs/configuration": [
    ["Loading configuration"],
    ["Config structure"],
    ["Environment variables"],
    ["Defaults"],
  ],
  "/docs/changelog": [
    ["v0.3.0"],
    ["v0.3.0 breaking changes"],
    ["v0.3.0 added"],
    ["v0.3.0 fixed"],
    ["Upgrading from v0.2.0"],
    ["v0.2.0"],
    ["v0.2.0 breaking changes"],
    ["v0.2.0 fixed"],
    ["Upgrading from v0.1.0"],
    ["v0.1.0"],
    ["Pre-release changes (Unreleased)"],
  ],
  "/docs/auth-flows": [
    ["Route mounting"],
    ["Signup and verification"],
    ["Login and logout"],
    ["Password reset"],
    ["React full-stack integration"],
  ],
  "/docs/core-auth": [
    ["The Auth facade"],
    ["Serving the router"],
    ["Service and model types"],
    ["Password security and anti-enumeration"],
  ],
  "/docs/sessions": [
    ["Session tokens"],
    ["Transports and CSRF"],
    ["Session timeouts"],
    ["Session endpoints"],
    ["SessionInfoResponse"],
    ["Protecting a handler"],
  ],
  "/docs/email-claims": [
    ["Opaque sessions instead of JWT claims"],
    ["VerificationEmailPayload"],
    ["PasswordResetEmailPayload"],
    ["URL builders"],
    ["Consuming tokens over HTTP"],
    ["Debug redaction"],
  ],
  "/docs/email-hooks": [
    ["The EmailSender trait"],
    ["NoopEmailSender and EmailDispatcher"],
    ["OutboxWorkerConfig"],
    ["Running the outbox worker"],
  ],
  "/docs/oauth-overview": [
    ["Supported providers"],
    ["PKCE (S256)"],
    ["HMAC-SHA256 state cookie"],
    ["OAuthProvider trait"],
    ["OAuthConfig & ProviderConfig wiring"],
    ["OAuthService & callback outcomes"],
    ["HTTP endpoints (oauth_routes)"],
  ],
  "/docs/oauth-google": [
    ["Console setup"],
    ["Endpoints & defaults"],
    ["Configuration"],
    ["Callback URLs & routes"],
    ["Provider gotchas"],
  ],
  "/docs/oauth-github": [
    ["Console setup"],
    ["Endpoints & defaults"],
    ["Configuration"],
    ["Callback URLs & routes"],
    ["Provider gotchas"],
  ],
  "/docs/oauth-apple": [
    ["Console setup"],
    ["Endpoints & defaults"],
    ["Form POST & JWKS"],
    ["Callback URLs & routes"],
    ["Provider gotchas"],
  ],
  "/docs/oauth-microsoft": [
    ["Console setup"],
    ["Endpoints & defaults"],
    ["Tenant & JWKS handling"],
    ["Callback URLs & routes"],
    ["Provider gotchas"],
  ],
  "/docs/oauth-x": [
    ["Console setup"],
    ["Endpoints & defaults"],
    ["Configuration"],
    ["Callback URLs & routes"],
    ["Provider gotchas"],
  ],
  "/docs/oauth-facebook": [
    ["Console setup"],
    ["Endpoints & defaults"],
    ["Configuration"],
    ["Callback URLs & routes"],
    ["Provider gotchas"],
  ],
  "/docs/oauth-discord": [
    ["Console setup"],
    ["Endpoints & defaults"],
    ["Configuration"],
    ["Callback URLs & routes"],
    ["Provider gotchas"],
  ],
  "/docs/totp-2fa": [
    ["HTTP routes"],
    ["TotpService"],
    ["Cryptography & backup codes"],
    ["Request & response types"],
    ["cURL examples"],
  ],
  "/docs/security-baseline": [
    ["Password hashing (Argon2id)"],
    ["Session cookies"],
    ["Security headers"],
  ],
  "/docs/middleware-csrf": [
    ["Authentication middleware & extractors"],
    ["Session-bound CSRF (Double Submit Cookie)"],
  ],
  "/docs/rate-limiting": [
    ["Sliding-window limiter"],
    ["RateLimitRejection & Retry-After"],
  ],
  "/docs/storage-overview": [
    ["Repository traits"],
    ["Persistence models"],
    ["Migrations"],
  ],
  "/docs/postgresql": [
    ["Feature flag"],
    ["Pool initialization"],
    ["PostgresStore"],
  ],
  "/docs/mysql": [
    ["Feature flag and bridge"],
    ["MySqlStore"],
    ["Duplicate key detection"],
  ],
  "/docs/mongodb": [
    ["Feature flag and bridge"],
    ["MongoStore and indexes"],
    ["Operation budget"],
  ],
  "/docs/infrastructure": [
    ["Connection pool defaults"],
    ["In-process rate limiting"],
    ["Deployment and pooling"],
  ],
  "/docs/endpoints-core": [
    ["Core auth routes"],
    ["Session routes"],
    ["Request & response schemas"],
  ],
  "/docs/endpoints-oauth-totp": [
    ["OAuth routes"],
    ["TOTP routes"],
    ["TOTP request payloads"],
  ],
  "/docs/error-handling": [
    ["Wire format"],
    ["Error types"],
    ["HTTP status mappings"],
  ],
  "/docs/api-core-config": [
    ["Auth facade"],
    ["Config & DatabaseBackend"],
    ["Sub-configs"],
    ["AppState & route builders"],
  ],
  "/docs/api-identity-auth": [
    ["AuthService & login types"],
    ["Domain models"],
    ["Email & outbox"],
    ["SessionService & transport helpers"],
  ],
  "/docs/api-security-storage": [
    ["Middleware & AuthUser"],
    ["TOTP & rate limiting"],
    ["OAuth"],
    ["Storage traits & backends"],
  ],
  "/docs/faq": [
    ["Common integration questions"],
    ["Troubleshooting"],
    ["Production checklist"],
  ],
  "/docs/testing": [
    ["Test utilities and Cargo setup"],
    ["Capturing emails in tests"],
    ["Database isolation and HTTP mocking"],
  ],
};

export const TOC_BY_ROUTE: Record<string, readonly TocHeading[]> = {
  "/docs": NAV_SECTIONS.map((s) => ({
    id: slugifySectionTitle(s.title),
    text: s.title,
    level: 2 as const,
  })),
  ...Object.fromEntries(
    Object.entries(RAW_TOC_ROUTES).map(([route, entries]) => [route, expand(entries)]),
  ),
};

const EMPTY_TOC: readonly TocHeading[] = [];

export function getTocHeadingsForPath(pathname: string | null | undefined): TocHeading[] {
  const norm = normalizeDocPathname(pathname);
  return [...(TOC_BY_ROUTE[norm] ?? EMPTY_TOC)];
}
