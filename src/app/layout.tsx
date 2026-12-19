import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import {
  BrandLogo,
  Breadcrumbs,
  HeaderActions,
  MobileNav,
  OnThisPage,
  Pager,
  Sidebar,
  SiteSearch,
} from "@/chrome";
import { DocsUIProvider } from "@/docs-ui-context";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "700"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const HYDRATION_BOOT_SCRIPT = `(function(){try{var d=document.documentElement,s=window.localStorage;d.dataset.hydrating="true";var t=s.getItem("metal-auth-docs:theme");d.dataset.theme=t==="light"?"light":"dark";var c=s.getItem("metal-auth-docs:code-lang");if(c)d.dataset.codeLang=c;var db=s.getItem("metal-auth-docs:code-tab:db-engine");if(db)d.dataset.dbEngine=db;var esc=function(v){return v.replace(/\\\\/g,"\\\\\\\\").replace(/"/g,'\\\\"');};var codePrefix="metal-auth-docs:code-tab:";var ccss="";for(var i=0;i<s.length;i++){var ck=s.key(i);if(!ck||ck.indexOf(codePrefix)!==0)continue;var sk=ck.slice(codePrefix.length).trim();var lbl=s.getItem(ck);if(!sk||!lbl)continue;var eSk=esc(sk),eLbl=esc(lbl);var cRoot='html[data-hydrating="true"] [data-code-sync="'+eSk+'"]:has([data-tab-panel][data-tab-label="'+eLbl+'"])';ccss+=cRoot+' [data-tab-panel]{display:none!important}'+cRoot+' [data-tab-panel][data-tab-label="'+eLbl+'"]{display:block!important}'+cRoot+' [data-tab-meta]{display:none!important}'+cRoot+' [data-tab-meta][data-tab-label="'+eLbl+'"]{display:inline-flex!important}'+cRoot+' [role="tab"]{background-color:transparent!important;color:var(--text-muted)!important}'+cRoot+' [role="tab"][data-tab-label="'+eLbl+'"]{background-color:var(--bg-t2)!important;color:var(--accent)!important}';}if(ccss){var cst=document.createElement("style");cst.id="metal-auth-code-boot";cst.textContent=ccss;document.head.appendChild(cst);}var jd=s.getItem("metal-auth-docs:json-drawers");if(jd){var jm=JSON.parse(jd);if(jm&&typeof jm==="object"&&!Array.isArray(jm)){var jcss="";for(var jk in jm){if(Object.prototype.hasOwnProperty.call(jm,jk)&&typeof jm[jk]==="boolean"){var jsel='html[data-hydrating="true"] [data-json-drawer="'+esc(jk)+'"]';jcss+=jm[jk]?jsel+" [data-drawer-panel]{display:block!important}"+jsel+" [data-drawer-chevron]{rotate:90deg!important;color:var(--accent)!important}":jsel+" [data-drawer-panel]{display:none!important}"+jsel+" [data-drawer-chevron]{rotate:0deg!important;color:var(--text-muted)!important}";}}if(jcss){var jst=document.createElement("style");jst.id="metal-auth-drawer-boot";jst.textContent=jcss;document.head.appendChild(jst);}}}var sb=s.getItem("metal-auth-docs:sidebar-toggles");if(sb){var m=JSON.parse(sb);if(m&&typeof m==="object"&&!Array.isArray(m)){var css="";for(var k in m){if(Object.prototype.hasOwnProperty.call(m,k)&&typeof m[k]==="boolean"){var sel='html[data-hydrating="true"] [data-sidebar-section="'+esc(k)+'"]:not([data-route-active="true"])';css+=m[k]?sel+" .sidebar-accordion-panel{grid-template-rows:1fr}"+sel+" .sidebar-chevron{rotate:90deg}":sel+" .sidebar-accordion-panel{grid-template-rows:0fr}"+sel+" .sidebar-chevron{rotate:0deg}";}}if(css){var st=document.createElement("style");st.id="metal-auth-sidebar-boot";st.textContent=css;document.head.appendChild(st);}}}var toc=window.sessionStorage.getItem("metal-auth-docs:toc:"+location.pathname);if(toc){var tp=JSON.parse(toc);if(tp&&typeof tp==="object"){var tcss="";var hasInd=typeof tp.top==="number"&&isFinite(tp.top)&&typeof tp.height==="number"&&isFinite(tp.height)&&tp.height>0;if(typeof tp.id==="string"&&tp.id){tcss+='html[data-hydrating="true"] .docs-toc-link[data-toc-id="'+esc(tp.id)+'"]{background-color:var(--accent-dim);color:var(--accent);font-weight:500;translate:0.125rem 0'+(hasInd?"":";box-shadow:inset 2px 0 0 var(--accent)")+'}';}if(hasInd){tcss+='html[data-hydrating="true"] [data-toc-indicator]{transform:translateY('+tp.top+'px)!important;height:'+tp.height+'px!important;opacity:1!important}';}if(typeof tp.progress==="number"&&isFinite(tp.progress)){tcss+='html[data-hydrating="true"] [data-toc-progress]{width:'+Math.max(0,Math.min(100,tp.progress))+'%!important}';}if(tp.backToTop===true){tcss+='html[data-hydrating="true"] [data-toc-back-to-top]{opacity:1!important;translate:0 0!important;pointer-events:auto!important}';}if(tcss){var tst=document.createElement("style");tst.id="metal-auth-toc-boot";tst.textContent=tcss;document.head.appendChild(tst);}}}}catch(e){document.documentElement.dataset.hydrating="true";document.documentElement.dataset.theme="dark";}})();`;

const DEFAULT_SITE_URL = "https://metal-auth-docs.workers.dev";

function resolveSiteUrl(): URL {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return new URL(DEFAULT_SITE_URL);

  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return new URL(DEFAULT_SITE_URL);
    }
    return new URL(parsed.origin);
  } catch {
    return new URL(DEFAULT_SITE_URL);
  }
}

export const metadata: Metadata = {
  metadataBase: resolveSiteUrl(),
  title: {
    default: "Metal-Auth docs",
    template: "%s — Metal-Auth docs",
  },
  description:
    "Documentation for the Metal-Auth Rust authentication library.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-theme="dark"
      className={`${inter.variable} ${jetBrainsMono.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: HYDRATION_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-[100dvh] overflow-x-clip bg-[var(--bg-base)] font-sans text-[var(--text-primary)] antialiased">
        <DocsUIProvider>
          <div className="mx-auto flex min-h-[100dvh] max-w-[96rem]">
            <Sidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <header className="sticky top-0 z-20">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 -z-10 border-b border-[var(--border-top)] bg-[var(--header-bg)] shadow-[var(--header-shadow)] backdrop-blur-md"
                />
                <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8 max-md:gap-2">
                  <div className="flex min-w-0 shrink-0 items-center lg:hidden">
                    <BrandLogo />
                  </div>
                  <SiteSearch />
                  <HeaderActions />
                  <div className="ml-auto shrink-0 lg:hidden">
                    <MobileNav />
                  </div>
                </div>
              </header>
              <div className="flex min-w-0 flex-1">
                <main className="min-w-0 flex-1 px-5 py-10 sm:px-8">
                  <div className="mx-auto w-full max-w-[57.5rem]">
                    <Breadcrumbs />
                    {children}
                    <Pager />
                    <footer className="mt-12 flex flex-wrap items-baseline justify-between gap-2 border-t border-[var(--border-top)] pt-6 text-xs text-[var(--text-secondary)]">
                      <span>
                        Metal-Auth docs for{" "}
                        <code className="font-mono text-[var(--text-secondary)]">
                          github.com/kaiizer777/metal-auth
                        </code>
                      </span>
                    </footer>
                  </div>
                </main>
                <OnThisPage />
              </div>
            </div>
          </div>
        </DocsUIProvider>
      </body>
    </html>
  );
}
