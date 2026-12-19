import { test } from "node:test";
import assert from "node:assert/strict";
import {
  activeSnippetTabs,
  parseHighlightLines,
  resolveSnippetLang,
  resolveSnippetText,
  resolveSyncedTabIndex,
  snippetCopyLabel,
  snippetSyncStorageKey,
  splitTokensByLine,
  tokenizeSnippet,
} from "./snippet-ui";

test("tab lang wins over block lang", () => {
  assert.equal(resolveSnippetLang("sh", "go"), "sh");
});

test("block lang used when tab has none", () => {
  assert.equal(resolveSnippetLang(undefined, "sh"), "sh");
});

test("blank lang falls back to rust", () => {
  assert.equal(resolveSnippetLang("  ", ""), "rust");
  assert.equal(resolveSnippetLang(undefined, undefined), "rust");
});

test("custom fallback honored", () => {
  assert.equal(resolveSnippetLang(undefined, undefined, "sh"), "sh");
});

test("tab code wins over block code", () => {
  assert.equal(resolveSnippetText("tab", "block"), "tab");
});

test("missing code resolves to empty", () => {
  assert.equal(resolveSnippetText(undefined, undefined), "");
  assert.equal(resolveSnippetText(undefined, "block"), "block");
});

test("empty tab list behaves as no tabs", () => {
  assert.equal(activeSnippetTabs([]), undefined);
  assert.equal(activeSnippetTabs(undefined), undefined);
});

test("non-empty tabs pass through", () => {
  const tabs = [{ label: "Go", code: "x", lang: "go" }];
  assert.deepEqual(activeSnippetTabs(tabs), tabs);
});

test("copy labels match contract", () => {
  assert.equal(snippetCopyLabel("idle"), "Copy");
  assert.equal(snippetCopyLabel("copied"), "Copied ✓");
  assert.equal(snippetCopyLabel("manual"), "Select + copy manually");
});

test("tokenizeSnippet preserves exact input text across languages", () => {
  const goSrc = `package main\nfunc mount(mux *http.ServeMux) {\n\t// comment\n\tcfg.X.Enabled = true\n\tx := os.Getenv("ID")\n}`;
  const goTokens = tokenizeSnippet(goSrc, "go");
  assert.equal(goTokens.map((t) => t.value).join(""), goSrc);
  assert.ok(goTokens.some((t) => t.kind === "kw" && t.value === "package"));
  assert.ok(goTokens.some((t) => t.kind === "kw" && t.value === "func"));
  assert.ok(goTokens.some((t) => t.kind === "fn" && t.value === "mount"));
  assert.ok(goTokens.some((t) => t.kind === "type" && t.value === "ServeMux"));
  assert.ok(goTokens.some((t) => t.kind === "com" && t.value === "// comment"));
  assert.ok(goTokens.some((t) => t.kind === "const" && t.value === "true"));
  assert.ok(goTokens.some((t) => t.kind === "fn" && t.value === "Getenv"));
  assert.ok(goTokens.some((t) => t.kind === "str" && t.value === '"ID"'));
});

test("tokenizeSnippet handles empty, shell, json, and unknown langs", () => {
  assert.deepEqual(tokenizeSnippet("", "go"), []);
  const shTokens = tokenizeSnippet("go get -u $PKG # install", "sh");
  assert.equal(shTokens.map((t) => t.value).join(""), "go get -u $PKG # install");
  assert.ok(shTokens.some((t) => t.kind === "kw" && t.value === "go"));
  assert.ok(shTokens.some((t) => t.kind === "prop" && t.value === "-u"));
  assert.ok(shTokens.some((t) => t.kind === "const" && t.value === "$PKG"));
  assert.ok(shTokens.some((t) => t.kind === "com" && t.value === "# install"));

  const jsonTokens = tokenizeSnippet('{"ok": true, "n": 42}', "json");
  assert.ok(jsonTokens.some((t) => t.kind === "prop" && t.value === '"ok"'));
  assert.ok(jsonTokens.some((t) => t.kind === "const" && t.value === "true"));
  assert.ok(jsonTokens.some((t) => t.kind === "num" && t.value === "42"));

  assert.deepEqual(tokenizeSnippet("hello", "unknown"), [{ kind: "plain", value: "hello" }]);
});

test("shell tokenizer terminates on unmatched dollar forms", () => {
  const shaped = "echo $(openssl rand -hex 32)";
  const shapedTokens = tokenizeSnippet(shaped, "sh");
  assert.equal(shapedTokens.map((t) => t.value).join(""), shaped);
  assert.ok(shapedTokens.some((t) => t.kind === "prop" && t.value === "-hex"));
  assert.ok(shapedTokens.some((t) => t.kind === "plain" && t.value.includes("$(")));

  const cmdSub = "TOTP_ENCRYPTION_KEY=$(openssl rand -hex 32)";
  const cmdSubTokens = tokenizeSnippet(cmdSub, "sh");
  assert.equal(cmdSubTokens.map((t) => t.value).join(""), cmdSub);
  assert.ok(cmdSubTokens.some((t) => t.kind === "prop" && t.value === "TOTP_ENCRYPTION_KEY"));
  assert.ok(cmdSubTokens.some((t) => t.kind === "prop" && t.value === "-hex"));

  for (const src of ["echo $", "echo $1", "echo ${NAME:-default}", "echo hi\fthere"]) {
    assert.equal(tokenizeSnippet(src, "sh").map((t) => t.value).join(""), src);
  }

  const ffTokens = tokenizeSnippet("rand\f-hex", "sh");
  assert.equal(ffTokens.map((t) => t.value).join(""), "rand\f-hex");
  assert.ok(ffTokens.some((t) => t.kind === "prop" && t.value === "-hex"));

  const quoted = 'echo "$(openssl rand -hex 32)"';
  const quotedTokens = tokenizeSnippet(quoted, "sh");
  assert.equal(quotedTokens.map((t) => t.value).join(""), quoted);
  assert.deepEqual(quotedTokens.filter((t) => t.kind === "str"), [
    { kind: "str", value: '"$(openssl rand -hex 32)"' },
  ]);

  assert.ok(tokenizeSnippet("echo $PKG", "sh").some((t) => t.kind === "const" && t.value === "$PKG"));
});

test("tokenizeSnippet handles // comments in json without splitting string urls", () => {
  const jsonSrc = `// wire envelope\n{"url": "https://example.com", "ok": true}\n// eof`;
  const tokens = tokenizeSnippet(jsonSrc, "json");
  assert.equal(tokens.map((t) => t.value).join(""), jsonSrc);
  assert.ok(tokens.some((t) => t.kind === "com" && t.value === "// wire envelope"));
  assert.ok(tokens.some((t) => t.kind === "com" && t.value === "// eof"));
  assert.ok(tokens.some((t) => t.kind === "str" && t.value === '"https://example.com"'));
  assert.ok(tokens.some((t) => t.kind === "prop" && t.value === '"url"'));
  assert.ok(tokens.some((t) => t.kind === "const" && t.value === "true"));
});

test("tokenizeSnippet supports tsx and jsx via js/ts tokenizer", () => {
  const src = `export function App() {\n  const ok = true;\n  return fetch("/me");\n}`;
  for (const lang of ["tsx", "jsx"]) {
    const tokens = tokenizeSnippet(src, lang);
    assert.equal(tokens.map((t) => t.value).join(""), src);
    assert.ok(tokens.some((t) => t.kind === "kw" && t.value === "export"));
    assert.ok(tokens.some((t) => t.kind === "const" && t.value === "true"));
    assert.ok(tokens.some((t) => t.kind === "fn" && t.value === "fetch"));
  }
});

test("tokenizeSnippet rust preserves text and classifies keywords, fns, types", () => {
  const src = [
    "#[tokio::main]",
    "async fn main() -> Result<(), Box<dyn std::error::Error>> {",
    "    let port = 3000;",
    "    let auth = metal_auth::Auth::from_env().await?;",
    "    let listener = tokio::net::TcpListener::bind(\"127.0.0.1:3000\").await?;",
    "    axum::serve(listener, auth.into_router().into_make_service_with_connect_info::<std::net::SocketAddr>()).await?;",
    "    Ok(())",
    "}",
  ].join("\n");
  for (const lang of ["rust", "rs"]) {
    const tokens = tokenizeSnippet(src, lang);
    assert.equal(tokens.map((t) => t.value).join(""), src);
    assert.ok(tokens.some((t) => t.kind === "kw" && t.value === "async"), lang);
    assert.ok(tokens.some((t) => t.kind === "kw" && t.value === "fn"), lang);
    assert.ok(tokens.some((t) => t.kind === "kw" && t.value === "let"), lang);
    assert.ok(tokens.some((t) => t.kind === "kw" && t.value === "dyn"), lang);
    assert.ok(tokens.some((t) => t.kind === "fn" && t.value === "main"), lang);
    assert.ok(tokens.some((t) => t.kind === "fn" && t.value === "from_env"), lang);
    assert.ok(tokens.some((t) => t.kind === "fn" && t.value === "serve"), lang);
    assert.ok(tokens.some((t) => t.kind === "type" && t.value === "Auth"), lang);
    assert.ok(tokens.some((t) => t.kind === "type" && t.value === "SocketAddr"), lang);
    assert.ok(tokens.some((t) => t.kind === "type" && t.value === "TcpListener"), lang);
    assert.ok(tokens.some((t) => t.kind === "str" && t.value === '"127.0.0.1:3000"'), lang);
    assert.ok(tokens.some((t) => t.kind === "num" && t.value === "3000"), lang);
  }
});

test("tokenizeSnippet rust keeps lifetimes out of strings, chars as strings", () => {
  const src = "fn f<'a, T: 'static>(x: &'a str) -> char { let c = 'x'; let n = '\\n'; c }";
  const tokens = tokenizeSnippet(src, "rust");
  assert.equal(tokens.map((t) => t.value).join(""), src);
  assert.ok(!tokens.some((t) => t.kind === "str" && t.value.includes("'static")));
  assert.ok(!tokens.some((t) => t.kind === "str" && t.value.includes("'a")));
  assert.ok(tokens.some((t) => t.kind === "str" && t.value === "'x'"));
  assert.ok(tokens.some((t) => t.kind === "str" && t.value === "'\\n'"));
  assert.ok(tokens.some((t) => t.value === "'static"));
  assert.ok(tokens.some((t) => t.value === "'a"));
  assert.ok(!tokens.some((t) => t.value === "'_'"));
  const underscore = tokenizeSnippet("let x: &'_ mut i32 = y;", "rust");
  assert.equal(underscore.map((t) => t.value).join(""), "let x: &'_ mut i32 = y;");
  assert.ok(underscore.some((t) => t.value === "'_"));
  assert.ok(!underscore.some((t) => t.kind === "str"));
});

test("tokenizeSnippet rust handles comments, macros, consts, numbers, empty", () => {
  assert.deepEqual(tokenizeSnippet("", "rust"), []);
  const src = "// line\n/* block\ncomment */\nconst MAX: u32 = 0x10;\nlet v = vec![1, 2];\nlet ok = true;";
  const tokens = tokenizeSnippet(src, "rust");
  assert.equal(tokens.map((t) => t.value).join(""), src);
  assert.ok(tokens.some((t) => t.kind === "com" && t.value === "// line"));
  assert.ok(tokens.some((t) => t.kind === "com" && t.value.includes("/* block")));
  assert.ok(tokens.some((t) => t.kind === "kw" && t.value === "const"));
  assert.ok(tokens.some((t) => t.kind === "const" && t.value === "MAX"));
  assert.ok(tokens.some((t) => t.kind === "const" && t.value === "true"));
  assert.ok(tokens.some((t) => t.kind === "fn" && t.value === "vec"));
  assert.ok(tokens.some((t) => t.kind === "num" && t.value === "0x10"));
  assert.ok(tokens.some((t) => t.kind === "type" && t.value === "u32"));
});

test("parseHighlightLines parses numbers, ranges, and arrays while ignoring invalid input", () => {
  assert.deepEqual([...parseHighlightLines(undefined)], []);
  assert.deepEqual([...parseHighlightLines("   ")], []);
  assert.deepEqual([...parseHighlightLines("1, 3-5, 8")], [1, 3, 4, 5, 8]);
  assert.deepEqual([...parseHighlightLines([2, 0, -1, 4.5, 4])], [2, 4]);
  assert.deepEqual([...parseHighlightLines("0, -3, 7-4, abc, 1-2-3, , 2")], [2]);
});

test("splitTokensByLine preserves exact text across multiline comments, templates, and trailing newlines", () => {
  assert.deepEqual(splitTokensByLine([]), []);

  const src = "/* line1\nline2 */\nconst s = `a\nb`;\n";
  const tokens = tokenizeSnippet(src, "ts");
  const lines = splitTokensByLine(tokens);
  assert.equal(lines.length, 5);
  assert.equal(
    lines.map((line) => line.map((t) => t.value).join("")).join("\n"),
    src,
  );
  assert.deepEqual(lines[0], [{ kind: "com", value: "/* line1" }]);
  assert.deepEqual(lines[1], [{ kind: "com", value: "line2 */" }]);
  assert.deepEqual(lines[4], []);
});

test("snippetSyncStorageKey and resolveSyncedTabIndex handle valid, missing, and empty inputs", () => {
  assert.equal(snippetSyncStorageKey(undefined), undefined);
  assert.equal(snippetSyncStorageKey("   "), undefined);
  assert.equal(snippetSyncStorageKey("sdk-lang"), "metal-auth-docs:code-tab:sdk-lang");

  const tabs = [
    { label: "Go", code: "go" },
    { label: "cURL", code: "curl" },
  ];
  assert.equal(resolveSyncedTabIndex(tabs, "cURL"), 1);
  assert.equal(resolveSyncedTabIndex(tabs, "Python", 1), 1);
  assert.equal(resolveSyncedTabIndex(tabs, null, 99), 1);
  assert.equal(resolveSyncedTabIndex(tabs, undefined, -5), 0);
  assert.equal(resolveSyncedTabIndex([], "Go", 2), 0);
});

test("tokenizeSnippet toml preserves text and highlights tables, keys, inline tables, and comments", () => {
  assert.deepEqual(tokenizeSnippet("", "toml"), []);

  const src = [
    "# backend config",
    "[package]",
    'name = "my-app"',
    'rust-version = "1.94"',
    "[[bin]]",
    'a.b = 42',
    '"quoted-key" = true',
    "[dependencies]",
    'metal-auth = { version = "0.1.0", default-features = false, features = ["mysql"] }',
  ].join("\n");

  const tokens = tokenizeSnippet(src, " TOML ");
  assert.equal(tokens.map((t) => t.value).join(""), src);
  assert.ok(tokens.some((t) => t.kind === "com" && t.value === "# backend config"));
  assert.ok(tokens.some((t) => t.kind === "type" && t.value === "package"));
  assert.ok(tokens.some((t) => t.kind === "type" && t.value === "bin"));
  assert.ok(tokens.some((t) => t.kind === "prop" && t.value === "rust-version"));
  assert.ok(tokens.some((t) => t.kind === "prop" && t.value === "metal-auth"));
  assert.ok(tokens.some((t) => t.kind === "prop" && t.value === "default-features"));
  assert.ok(tokens.some((t) => t.kind === "prop" && t.value === "a"));
  assert.ok(tokens.some((t) => t.kind === "prop" && t.value === '"quoted-key"'));
  assert.ok(tokens.some((t) => t.kind === "str" && t.value === '"0.1.0"'));
  assert.ok(tokens.some((t) => t.kind === "str" && t.value === '"mysql"'));
  assert.ok(tokens.some((t) => t.kind === "const" && t.value === "false"));
  assert.ok(tokens.some((t) => t.kind === "const" && t.value === "true"));
  assert.ok(tokens.some((t) => t.kind === "num" && t.value === "42"));
  assert.ok(tokens.some((t) => t.kind === "op" && t.value.includes("=")));
});

test("tokenizeSnippet toml terminates on unclosed quote and bracket", () => {
  for (const src of ['[unclosed\nname = "oops', 'key = "eof', "["]) {
    const tokens = tokenizeSnippet(src, "toml");
    assert.equal(tokens.map((t) => t.value).join(""), src);
  }
});

test("tokenizeSnippet http handles request/response blocks, comments, json bodies, and crlf", () => {
  assert.deepEqual(tokenizeSnippet("", "http"), []);

  const src = [
    "POST /auth/logout",
    "Cookie: sid=<session-id>",
    "# optional bearer auth",
    "",
    "204 No Content",
    "",
    "HTTP/1.1 401 Unauthorized",
    "Content-Type: application/json",
    "",
    "{",
    '  "email": "user@example.com",',
    '  "ok": false,',
    '  "code": 401',
    "}",
    "",
    "200 OK",
    "",
    "unrecognized plain line",
    "",
  ].join("\r\n");

  const tokens = tokenizeSnippet(src, " HTTP ");
  assert.equal(tokens.map((t) => t.value).join(""), src);
  assert.ok(tokens.some((t) => t.kind === "kw" && t.value === "POST"));
  assert.ok(tokens.some((t) => t.kind === "str" && t.value === "/auth/logout"));
  assert.ok(tokens.some((t) => t.kind === "prop" && t.value === "Cookie"));
  assert.ok(tokens.some((t) => t.kind === "com" && t.value === "# optional bearer auth"));
  assert.ok(tokens.some((t) => t.kind === "num" && t.value === "204"));
  assert.ok(tokens.some((t) => t.kind === "const" && t.value === "No Content"));
  assert.ok(tokens.some((t) => t.kind === "type" && t.value === "HTTP/1.1"));
  assert.ok(tokens.some((t) => t.kind === "num" && t.value === "401"));
  assert.ok(tokens.some((t) => t.kind === "const" && t.value === "Unauthorized"));
  assert.ok(tokens.some((t) => t.kind === "prop" && t.value === '"email"'));
  assert.ok(tokens.some((t) => t.kind === "str" && t.value === '"user@example.com"'));
  assert.ok(tokens.some((t) => t.kind === "const" && t.value === "false"));
  assert.ok(tokens.some((t) => t.kind === "num" && t.value === "200"));
  assert.ok(tokens.some((t) => t.kind === "const" && t.value === "OK"));
  assert.ok(tokens.some((t) => t.kind === "plain" && t.value.includes("unrecognized plain line")));
});
