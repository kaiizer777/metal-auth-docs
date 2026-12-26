export type NavIconId =
  | "rocket"
  | "lock"
  | "globe"
  | "shield"
  | "database"
  | "book"
  | "flask"
  | "terminal"
  | "play"
  | "zap"
  | "sliders"
  | "git-branch"
  | "clock"
  | "mail"
  | "key"
  | "layers"
  | "alert"
  | "code"
  | "help"
  | "check";

export interface NavLink {
  href: string;
  label: string;
  blurb?: string;
  icon?: NavIconId;
}

export interface DisabledNavLink {
  label: string;
  icon?: NavIconId;
}

export interface NavSection {
  title: string;
  icon?: NavIconId;
  defaultOpen?: boolean;
  links: NavLink[];
  disabledLinks?: DisabledNavLink[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    title: "Get Started",
    icon: "rocket",
    defaultOpen: true,
    links: [
      {
        href: "/docs/installation",
        label: "Installation",
        blurb: "Add metal-auth to Cargo.toml and choose database features.",
        icon: "terminal",
      },
      {
        href: "/docs/getting-started",
        label: "Getting started",
        blurb: "Boot metal-auth and serve your first request.",
        icon: "play",
      },
      {
        href: "/docs/quickstart",
        label: "Quickstart",
        blurb: "Boot a working Axum server with Auth::from_env().",
        icon: "zap",
      },
      {
        href: "/docs/configuration",
        label: "Configuration",
        blurb: "Configure Config, AppConfig, and environment variables.",
        icon: "sliders",
      },
      {
        href: "/docs/changelog",
        label: "Changelog",
        blurb: "v0.3.0 breaking changes, fixes, and v0.2.0 upgrade notes.",
        icon: "clock",
      },
    ],
  },
  {
    title: "Authentication",
    icon: "lock",
    defaultOpen: true,
    links: [
      {
        href: "/docs/auth-flows",
        label: "Auth flows",
        blurb: "Signup, login, logout, email verification, and password reset endpoints.",
        icon: "git-branch",
      },
      {
        href: "/docs/core-auth",
        label: "Core auth",
        blurb: "Auth facade, constructors, AuthService, and response models.",
        icon: "lock",
      },
      {
        href: "/docs/sessions",
        label: "Sessions",
        blurb: "Opaque 32-byte CSPRNG tokens, SHA-256 hashing, transports, and lifecycle.",
        icon: "clock",
      },
      {
        href: "/docs/email-claims",
        label: "Email & claims",
        blurb: "Verification and password reset payloads and opaque session identity.",
        icon: "mail",
      },
      {
        href: "/docs/email-hooks",
        label: "Email hooks",
        blurb: "EmailSender trait, NoopEmailSender, EmailDispatcher, and OutboxWorkerConfig.",
        icon: "mail",
      },
    ],
    disabledLinks: [],
  },
  {
    title: "OAuth 2.0",
    icon: "globe",
    defaultOpen: true,
    links: [
      {
        href: "/docs/oauth-overview",
        label: "Overview & Security",
        blurb: "PKCE (S256), HMAC-SHA256 state cookies, OAuthService, and endpoints.",
        icon: "shield",
      },
      {
        href: "/docs/oauth-google",
        label: "Google",
        blurb: "GoogleProvider OIDC login and verified email enforcement.",
        icon: "globe",
      },
      {
        href: "/docs/oauth-github",
        label: "GitHub",
        blurb: "GitHubProvider login and primary verified email resolution.",
        icon: "globe",
      },
      {
        href: "/docs/oauth-apple",
        label: "Apple",
        blurb: "AppleProvider ES256 client secrets, JWKS, and form_post callbacks.",
        icon: "globe",
      },
      {
        href: "/docs/oauth-microsoft",
        label: "Microsoft",
        blurb: "MicrosoftProvider Entra ID tenant templates, discovery, and JWKS.",
        icon: "globe",
      },
      {
        href: "/docs/oauth-x",
        label: "X",
        blurb: "XProvider OAuth 2.0 with PKCE and confirmed_email support.",
        icon: "globe",
      },
      {
        href: "/docs/oauth-facebook",
        label: "Facebook",
        blurb: "FacebookProvider Graph API v19.0 and debug_token verification.",
        icon: "globe",
      },
      {
        href: "/docs/oauth-discord",
        label: "Discord",
        blurb: "DiscordProvider OAuth 2.0 login and verified email checks.",
        icon: "globe",
      },
    ],
    disabledLinks: [],
  },
  {
    title: "2FA & Security",
    icon: "shield",
    links: [
      {
        href: "/docs/totp-2fa",
        label: "TOTP/2FA flows",
        blurb: "TOTP enrollment, verification, challenge tokens, and backup codes.",
        icon: "key",
      },
      {
        href: "/docs/security-baseline",
        label: "Security baseline",
        blurb: "Argon2id password hashing, session cookies, and security headers.",
        icon: "shield",
      },
      {
        href: "/docs/middleware-csrf",
        label: "Middleware & CSRF",
        blurb: "require_auth, AuthUser/Session extractors, and Double Submit Cookie CSRF.",
        icon: "layers",
      },
      {
        href: "/docs/rate-limiting",
        label: "Rate limiting",
        blurb: "In-process DashMap sliding-window limiter and RateLimitRejection.",
        icon: "shield",
      },
    ],
  },
  {
    title: "Databases",
    icon: "database",
    links: [
      {
        href: "/docs/storage-overview",
        label: "Storage overview",
        blurb: "Repository traits, persistence models, and forward-only migrations.",
        icon: "database",
      },
      {
        href: "/docs/postgresql",
        label: "PostgreSQL",
        blurb: "Default PgPool backend, PostgresStore, and init_pool_with_options.",
        icon: "database",
      },
      {
        href: "/docs/mysql",
        label: "MySQL",
        blurb: "MySqlStore adapter, duplicate-key detection, and the #119 bridge.",
        icon: "database",
      },
      {
        href: "/docs/mongodb",
        label: "MongoDB",
        blurb: "MongoStore adapter, ensure_indexes, and operation budgets.",
        icon: "database",
      },
      {
        href: "/docs/infrastructure",
        label: "Infrastructure",
        blurb: "DbPoolOptions defaults, retry backoff, and in-process RateLimiter.",
        icon: "layers",
      },
    ],
  },
  {
    title: "Reference",
    icon: "book",
    links: [
      {
        label: "Core & session endpoints",
        href: "/docs/endpoints-core",
        icon: "code",
        blurb: "Signup, login, logout, verification, password reset, and session routes.",
      },
      {
        label: "OAuth & TOTP endpoints",
        href: "/docs/endpoints-oauth-totp",
        icon: "code",
        blurb: "Provider redirects, callbacks, TOTP enrollment, verification, and backup codes.",
      },
      {
        label: "Error handling",
        href: "/docs/error-handling",
        icon: "alert",
        blurb: "JSON wire format, AppError, ErrorCode variants, and HTTP status mapping.",
      },
      {
        label: "API: Core & Config",
        href: "/docs/api-core-config",
        icon: "book",
        blurb: "Auth facade, Config, DatabaseBackend, AppState, and route builders.",
      },
      {
        label: "API: Identity & Auth",
        href: "/docs/api-identity-auth",
        icon: "book",
        blurb: "AuthService, EmailDispatcher, SessionService, and transport helpers.",
      },
      {
        label: "API: Security & Storage",
        href: "/docs/api-security-storage",
        icon: "book",
        blurb: "AuthUser, middleware, TotpService, RateLimiter, and DatabaseStore.",
      },
    ],
  },
  {
    title: "Guides & Testing",
    icon: "flask",
    links: [
      {
        label: "FAQ",
        href: "/docs/faq",
        icon: "help",
        blurb: "Common integration questions, troubleshooting, and production checklist.",
      },
      {
        label: "Testing & verification",
        href: "/docs/testing",
        icon: "check",
        blurb: "Test utilities, CapturingEmailSender, PostgreSQL isolation, and wiremock.",
      },
    ],
  },
];
