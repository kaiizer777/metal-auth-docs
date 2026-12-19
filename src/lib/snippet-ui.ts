// Pure presentation helpers behind the Code snippet block.
//
// Dependency-free on purpose: no React, no DOM, no Next imports — so this
// module runs under `node --test` with zero new dependencies.

export type SnippetCopyState = "idle" | "copied" | "manual";

export interface SnippetTabInput {
  label: string;
  code: string;
  lang?: string;
  filename?: string;
  highlightLines?: string | readonly number[];
}

// Empty tab lists behave as no tabs; preserves prior Code behavior.
export function activeSnippetTabs<T extends SnippetTabInput>(
  tabs: readonly T[] | undefined,
): readonly T[] | undefined {
  return tabs !== undefined && tabs.length > 0 ? tabs : undefined;
}

// First non-blank language wins: active tab, then block, then fallback.
export function resolveSnippetLang(
  tabLang: string | undefined,
  blockLang: string | undefined,
  fallback = "rust",
): string {
  if (tabLang !== undefined && tabLang.trim() !== "") return tabLang;
  if (blockLang !== undefined && blockLang.trim() !== "") return blockLang;
  return fallback;
}

// Active tab code wins; single-snippet blocks fall back to `code`.
export function resolveSnippetText(
  tabCode: string | undefined,
  code: string | undefined,
): string {
  return tabCode ?? code ?? "";
}

// User-facing copy button labels; matches the Code contract.
export function snippetCopyLabel(state: SnippetCopyState): string {
  if (state === "copied") return "Copied ✓";
  if (state === "manual") return "Select + copy manually";
  return "Copy";
}

export type SnippetTokenKind =
  | "plain"
  | "kw"
  | "type"
  | "fn"
  | "str"
  | "num"
  | "const"
  | "prop"
  | "op"
  | "com";

export interface SnippetToken {
  kind: SnippetTokenKind;
  value: string;
}

const GO_KEYWORDS = new Set([
  "break", "case", "chan", "const", "continue", "default", "defer", "else",
  "fallthrough", "for", "func", "go", "goto", "if", "import", "interface",
  "map", "package", "range", "return", "select", "struct", "switch", "type", "var",
]);

const GO_CONSTANTS = new Set(["true", "false", "nil", "iota", "_"]);

const GO_BUILTIN_TYPES = new Set([
  "any", "bool", "byte", "comparable", "complex64", "complex128", "error",
  "float32", "float64", "int", "int8", "int16", "int32", "int64", "rune",
  "string", "uint", "uint8", "uint16", "uint32", "uint64", "uintptr",
]);

const JS_KEYWORDS = new Set([
  "async", "await", "break", "case", "catch", "class", "const", "continue",
  "default", "delete", "else", "export", "extends", "finally", "for",
  "from", "function", "if", "import", "in", "instanceof", "let", "new",
  "of", "return", "switch", "throw", "try", "typeof", "var", "void", "while",
]);

const RUST_KEYWORDS = new Set([
  "as", "async", "await", "break", "const", "continue", "crate", "dyn", "else",
  "enum", "extern", "for", "fn", "if", "impl", "in", "let", "loop", "match",
  "mod", "move", "mut", "pub", "ref", "return", "self", "static", "struct",
  "super", "trait", "type", "unsafe", "use", "where", "while",
]);

const RUST_BUILTIN_TYPES = new Set([
  "bool", "char", "str", "i8", "i16", "i32", "i64", "i128", "isize", "u8",
  "u16", "u32", "u64", "u128", "usize", "f32", "f64", "String", "Result",
  "Option", "Box", "Vec", "SocketAddr", "TcpListener",
]);

const SH_COMMANDS = new Set([
  "cd", "curl", "docker", "echo", "export", "git", "go", "npm", "npx", "pnpm",
]);

function pushToken(tokens: SnippetToken[], kind: SnippetTokenKind, value: string) {
  if (value === "") return;
  const last = tokens[tokens.length - 1];
  if (last !== undefined && last.kind === kind) {
    last.value += value;
    return;
  }
  tokens.push({ kind, value });
}

function scanQuoted(code: string, start: number, quote: string, multiline: boolean): number {
  let i = start + 1;
  while (i < code.length) {
    const ch = code[i];
    if (ch === "\\" && quote !== "`") {
      i += 2;
      continue;
    }
    if (ch === quote) return i + 1;
    if (!multiline && ch === "\n") return i;
    i++;
  }
  return code.length;
}

function nextNonSpaceChar(code: string, from: number): string {
  let i = from;
  while (i < code.length && (code[i] === " " || code[i] === "\t")) i++;
  return code[i] ?? "";
}

function tokenizeGoLike(code: string, isGo: boolean): SnippetToken[] {
  const tokens: SnippetToken[] = [];
  const keywords = isGo ? GO_KEYWORDS : JS_KEYWORDS;
  let i = 0;
  let prev1 = "";
  let prev1Kind: SnippetTokenKind = "plain";
  let prev2 = "";
  let prev3 = "";

  const recordNonWs = (kind: SnippetTokenKind, value: string) => {
    prev3 = prev2;
    prev2 = prev1;
    prev1 = value;
    prev1Kind = kind;
  };

  while (i < code.length) {
    const ch = code[i];

    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      let j = i + 1;
      while (j < code.length && (code[j] === " " || code[j] === "\t" || code[j] === "\n" || code[j] === "\r")) j++;
      pushToken(tokens, "plain", code.slice(i, j));
      i = j;
      continue;
    }

    if (ch === "/" && code[i + 1] === "/") {
      const nl = code.indexOf("\n", i + 2);
      const end = nl === -1 ? code.length : nl;
      pushToken(tokens, "com", code.slice(i, end));
      i = end;
      continue;
    }

    if (ch === "/" && code[i + 1] === "*") {
      const close = code.indexOf("*/", i + 2);
      const end = close === -1 ? code.length : close + 2;
      pushToken(tokens, "com", code.slice(i, end));
      i = end;
      continue;
    }

    if (ch === '"' || ch === "'" || ch === "`") {
      const end = scanQuoted(code, i, ch, ch === "`");
      const val = code.slice(i, end);
      pushToken(tokens, "str", val);
      recordNonWs("str", val);
      i = end;
      continue;
    }

    if (/[0-9]/.test(ch)) {
      const slice = code.slice(i);
      const m = slice.match(/^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?i?)/);
      const val = m ? m[0] : ch;
      pushToken(tokens, "num", val);
      recordNonWs("num", val);
      i += val.length;
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let j = i + 1;
      while (j < code.length && /[a-zA-Z0-9_]/.test(code[j])) j++;
      const word = code.slice(i, j);
      const nextCh = nextNonSpaceChar(code, j);
      let kind: SnippetTokenKind = "plain";

      if (keywords.has(word)) {
        kind = "kw";
      } else if (isGo && GO_CONSTANTS.has(word)) {
        kind = "const";
      } else if (!isGo && (word === "true" || word === "false" || word === "null" || word === "undefined")) {
        kind = "const";
      } else if (isGo && GO_BUILTIN_TYPES.has(word)) {
        kind = "type";
      } else if (nextCh === "(") {
        kind = "fn";
      } else if (prev1 === ".") {
        const isTypeQual = prev3 === "*" || prev3 === "]" || (prev3 !== "" && /^[a-z]/.test(prev3) && prev3 !== "return");
        if (/^[A-Z][A-Z0-9_]{2,}$/.test(word)) kind = "const";
        else if (isGo && isTypeQual && /^[A-Z]/.test(word)) kind = "type";
        else kind = "prop";
      } else if (isGo && /^[A-Z]/.test(word)) {
        if (/^[A-Z][A-Z0-9_]{2,}$/.test(word)) kind = "const";
        else if (nextCh === "{" || prev1 === "*" || prev1 === "type" || prev1 === "]" || (prev1Kind === "plain" && /^[a-z]/.test(prev1))) {
          kind = "type";
        }
      }

      pushToken(tokens, kind, word);
      recordNonWs(kind, word);
      i = j;
      continue;
    }

    const opMatch = code.slice(i).match(/^(?::=|<-|&&|\|\||==|!=|<=|>=|<<|>>|\+\+|--|\+=|-=|\*=|\/=|\.\.\.|[+\-*/%&|^!<>=.:,;()[\]{}])+/);
    if (opMatch) {
      const val = opMatch[0];
      pushToken(tokens, "op", val);
      recordNonWs("op", val[val.length - 1]);
      i += val.length;
      continue;
    }

    pushToken(tokens, "plain", ch);
    i++;
  }

  return tokens;
}

function tokenizeRust(code: string): SnippetToken[] {
  const tokens: SnippetToken[] = [];
  let i = 0;
  let prev1 = "";

  const recordNonWs = (value: string) => {
    prev1 = value;
  };

  while (i < code.length) {
    const ch = code[i];

    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      let j = i + 1;
      while (j < code.length && (code[j] === " " || code[j] === "\t" || code[j] === "\n" || code[j] === "\r")) j++;
      pushToken(tokens, "plain", code.slice(i, j));
      i = j;
      continue;
    }

    if (ch === "/" && code[i + 1] === "/") {
      const nl = code.indexOf("\n", i + 2);
      const end = nl === -1 ? code.length : nl;
      pushToken(tokens, "com", code.slice(i, end));
      i = end;
      continue;
    }

    if (ch === "/" && code[i + 1] === "*") {
      const close = code.indexOf("*/", i + 2);
      const end = close === -1 ? code.length : close + 2;
      pushToken(tokens, "com", code.slice(i, end));
      i = end;
      continue;
    }

    if (ch === '"') {
      const end = scanQuoted(code, i, ch, false);
      const val = code.slice(i, end);
      pushToken(tokens, "str", val);
      recordNonWs(val);
      i = end;
      continue;
    }

    if (ch === "'") {
      let charEnd = -1;
      if (code[i + 1] === "\\") {
        if (code[i + 2] === "x" && /^[0-9a-fA-F]{2}$/.test(code.slice(i + 3, i + 5)) && code[i + 5] === "'") {
          charEnd = i + 6;
        } else if (code[i + 2] === "u" && code[i + 3] === "{") {
          const close = code.indexOf("}", i + 4);
          if (close !== -1 && code[close + 1] === "'") charEnd = close + 2;
        } else if (code[i + 3] === "'") {
          charEnd = i + 4;
        }
      } else if (code[i + 1] !== undefined && code[i + 1] !== "'" && code[i + 1] !== "\n" && code[i + 2] === "'") {
        charEnd = i + 3;
      }
      if (charEnd !== -1) {
        const val = code.slice(i, charEnd);
        pushToken(tokens, "str", val);
        recordNonWs(val);
        i = charEnd;
        continue;
      }
      const lifetime = code.slice(i).match(/^'[a-zA-Z_][a-zA-Z0-9_]*/);
      if (lifetime) {
        pushToken(tokens, "type", lifetime[0]);
        recordNonWs(lifetime[0]);
        i += lifetime[0].length;
        continue;
      }
    }

    if (/[0-9]/.test(ch)) {
      const m = code.slice(i).match(
        /^(?:(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.[\d_]+)?(?:[eE][+-]?\d+)?)(?:[a-zA-Z][a-zA-Z0-9_]*)?)/,
      );
      const val = m ? m[0] : ch;
      pushToken(tokens, "num", val);
      recordNonWs(val);
      i += val.length;
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let j = i + 1;
      while (j < code.length && /[a-zA-Z0-9_]/.test(code[j])) j++;
      const word = code.slice(i, j);
      const nextCh = nextNonSpaceChar(code, j);
      let kind: SnippetTokenKind = "plain";

      if (RUST_KEYWORDS.has(word)) {
        kind = "kw";
      } else if (word === "true" || word === "false") {
        kind = "const";
      } else if (/^[A-Z][A-Z0-9_]{2,}$/.test(word)) {
        kind = "const";
      } else if (RUST_BUILTIN_TYPES.has(word)) {
        kind = "type";
      } else if (nextCh === "(" || (code[j] === "!" && code[j + 1] !== "=")) {
        kind = "fn";
      } else if (/^[A-Z]/.test(word)) {
        kind = "type";
      } else if (prev1 === ".") {
        kind = "prop";
      }

      pushToken(tokens, kind, word);
      recordNonWs(word);
      i = j;
      continue;
    }

    const opMatch = code.slice(i).match(
      /^(?:::|->|=>|\.\.=|\.\.\.|<<=|>>=|<=|>=|==|!=|&&|\|\||<<|>>|\+=|-=|\*=|\/=|%=|&=|\|=|\^=|\.\.|[+\-*/%&|^!<>=.:,;()[\]{}#?@$~'])/,
    );
    if (opMatch) {
      const val = opMatch[0];
      pushToken(tokens, "op", val);
      recordNonWs(val);
      i += val.length;
      continue;
    }

    pushToken(tokens, "plain", ch);
    recordNonWs(ch);
    i++;
  }

  return tokens;
}

function tokenizeShell(code: string): SnippetToken[] {
  const tokens: SnippetToken[] = [];
  let i = 0;
  let atCmdStart = true;

  while (i < code.length) {
    const ch = code[i];

    if (ch === "\n" || ch === "\r") {
      pushToken(tokens, "plain", ch);
      atCmdStart = true;
      i++;
      continue;
    }

    if (/\s/.test(ch)) {
      pushToken(tokens, "plain", ch);
      i++;
      continue;
    }

    if (ch === "#" && (i === 0 || /\s/.test(code[i - 1]))) {
      const nl = code.indexOf("\n", i + 1);
      const end = nl === -1 ? code.length : nl;
      pushToken(tokens, "com", code.slice(i, end));
      i = end;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const end = scanQuoted(code, i, ch, false);
      pushToken(tokens, "str", code.slice(i, end));
      atCmdStart = false;
      i = end;
      continue;
    }

    if (ch === "$") {
      const m = code.slice(i).match(/^\$(?:\{[a-zA-Z_][a-zA-Z0-9_]*\}|[a-zA-Z_][a-zA-Z0-9_]*)/);
      if (m) {
        pushToken(tokens, "const", m[0]);
        atCmdStart = false;
        i += m[0].length;
        continue;
      }
      pushToken(tokens, "plain", ch);
      atCmdStart = false;
      i++;
      continue;
    }

    if (ch === "|" || ch === "&" || ch === ";" || ch === "=") {
      const m = code.slice(i).match(/^(?:\|\||&&|[|&=;])/);
      const val = m ? m[0] : ch;
      pushToken(tokens, "op", val);
      atCmdStart = val !== "=";
      i += val.length;
      continue;
    }

    let j = i;
    while (j < code.length && !/[\s"'$|&=;]/.test(code[j])) j++;
    const word = code.slice(i, j);
    if (atCmdStart && SH_COMMANDS.has(word)) {
      pushToken(tokens, "kw", word);
    } else if (word.startsWith("-")) {
      pushToken(tokens, "prop", word);
    } else if (/^[A-Z_][A-Z0-9_]*$/.test(word) && code[j] === "=") {
      pushToken(tokens, "prop", word);
    } else {
      pushToken(tokens, "plain", word);
    }
    atCmdStart = false;
    i = j;
  }

  return tokens;
}

function tokenizeJson(code: string): SnippetToken[] {
  const tokens: SnippetToken[] = [];
  let i = 0;

  while (i < code.length) {
    const ch = code[i];
    if (/\s/.test(ch)) {
      pushToken(tokens, "plain", ch);
      i++;
      continue;
    }
    if (ch === "/" && code[i + 1] === "/") {
      const nl = code.indexOf("\n", i + 2);
      const end = nl === -1 ? code.length : nl;
      pushToken(tokens, "com", code.slice(i, end));
      i = end;
      continue;
    }
    if (ch === '"') {
      const end = scanQuoted(code, i, '"', false);
      const isKey = nextNonSpaceChar(code, end) === ":";
      pushToken(tokens, isKey ? "prop" : "str", code.slice(i, end));
      i = end;
      continue;
    }
    if (ch === "-" || /[0-9]/.test(ch)) {
      const m = code.slice(i).match(/^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/);
      if (m) {
        pushToken(tokens, "num", m[0]);
        i += m[0].length;
        continue;
      }
    }
    const kw = code.slice(i).match(/^(?:true|false|null)\b/);
    if (kw) {
      pushToken(tokens, "const", kw[0]);
      i += kw[0].length;
      continue;
    }
    if (/[{}[\]:,]/.test(ch)) {
      pushToken(tokens, "op", ch);
      i++;
      continue;
    }
    pushToken(tokens, "plain", ch);
    i++;
  }

  return tokens;
}

function tokenizeToml(code: string): SnippetToken[] {
  const tokens: SnippetToken[] = [];
  let i = 0;
  let atLineStart = true;

  while (i < code.length) {
    const ch = code[i];

    if (ch === "\n" || ch === "\r") {
      pushToken(tokens, "plain", ch);
      atLineStart = true;
      i++;
      continue;
    }

    if (ch === " " || ch === "\t") {
      let j = i + 1;
      while (j < code.length && (code[j] === " " || code[j] === "\t")) j++;
      pushToken(tokens, "plain", code.slice(i, j));
      i = j;
      continue;
    }

    if (ch === "#") {
      const nl = code.indexOf("\n", i + 1);
      const end = nl === -1 ? code.length : nl;
      pushToken(tokens, "com", code.slice(i, end));
      atLineStart = false;
      i = end;
      continue;
    }

    if (atLineStart && ch === "[") {
      const isArrayTable = code[i + 1] === "[";
      const openLen = isArrayTable ? 2 : 1;
      const closeMarker = isArrayTable ? "]]" : "]";
      const nl = code.indexOf("\n", i + openLen);
      const lineEnd = nl === -1 ? code.length : nl;
      const closeIdx = code.indexOf(closeMarker, i + openLen);

      if (closeIdx !== -1 && closeIdx < lineEnd) {
        const inner = code.slice(i + openLen, closeIdx);
        pushToken(tokens, "op", code.slice(i, i + openLen));
        pushToken(tokens, "type", inner);
        pushToken(tokens, "op", closeMarker);
        atLineStart = false;
        i = closeIdx + openLen;
        continue;
      }

      pushToken(tokens, "op", ch);
      atLineStart = false;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const end = scanQuoted(code, i, ch, false);
      const isKey = nextNonSpaceChar(code, end) === "=";
      pushToken(tokens, isKey ? "prop" : "str", code.slice(i, end));
      atLineStart = false;
      i = end;
      continue;
    }

    if (/[a-zA-Z_]/.test(ch)) {
      let j = i + 1;
      while (j < code.length && /[a-zA-Z0-9_-]/.test(code[j])) j++;
      const word = code.slice(i, j);
      const nextCh = nextNonSpaceChar(code, j);

      if (nextCh === "=" || nextCh === ".") {
        pushToken(tokens, "prop", word);
      } else if (word === "true" || word === "false") {
        pushToken(tokens, "const", word);
      } else {
        pushToken(tokens, "plain", word);
      }
      atLineStart = false;
      i = j;
      continue;
    }

    if (ch === "-" || ch === "+" || /[0-9]/.test(ch)) {
      const numMatch = code
        .slice(i)
        .match(
          /^[+-]?(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?)/,
        );
      if (numMatch) {
        pushToken(tokens, "num", numMatch[0]);
        atLineStart = false;
        i += numMatch[0].length;
        continue;
      }
    }

    if (/[=,.[\]{}]/.test(ch)) {
      pushToken(tokens, "op", ch);
      atLineStart = false;
      i++;
      continue;
    }

    pushToken(tokens, "plain", ch);
    atLineStart = false;
    i++;
  }

  return tokens;
}

const HTTP_REQUEST_LINE =
  /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|TRACE|CONNECT)(\s+)(\S+)(?:(\s+)(HTTP\/\d(?:\.\d+)?))?$/;
const HTTP_STATUS_LINE =
  /^(?:(HTTP\/\d(?:\.\d+)?)(\s+))?(\d{3})(?:(\s+)(.*))?$/;
const HTTP_HEADER_LINE = /^([A-Za-z0-9-]+)(:)(\s*)(.*)$/;

function tokenizeHttp(code: string): SnippetToken[] {
  const tokens: SnippetToken[] = [];
  let lineStart = 0;
  let inBody = false;

  while (lineStart < code.length) {
    const nl = code.indexOf("\n", lineStart);
    const lineEnd = nl === -1 ? code.length : nl;
    const hasCr = lineEnd > lineStart && code[lineEnd - 1] === "\r";
    const contentEnd = hasCr ? lineEnd - 1 : lineEnd;
    const content = code.slice(lineStart, contentEnd);
    const eol = nl === -1 ? "" : hasCr ? "\r\n" : "\n";

    if (content.trim() === "") {
      pushToken(tokens, "plain", content);
      inBody = false;
    } else if (!inBody && /^\s*#/.test(content)) {
      pushToken(tokens, "com", content);
    } else {
      const reqMatch = HTTP_REQUEST_LINE.exec(content);
      const statusMatch = reqMatch ? null : HTTP_STATUS_LINE.exec(content);

      if (reqMatch) {
        pushToken(tokens, "kw", reqMatch[1]);
        pushToken(tokens, "plain", reqMatch[2]);
        pushToken(tokens, "str", reqMatch[3]);
        if (reqMatch[4] !== undefined && reqMatch[5] !== undefined) {
          pushToken(tokens, "plain", reqMatch[4]);
          pushToken(tokens, "type", reqMatch[5]);
        }
        inBody = false;
      } else if (statusMatch && (!inBody || statusMatch[1] !== undefined)) {
        if (statusMatch[1] !== undefined && statusMatch[2] !== undefined) {
          pushToken(tokens, "type", statusMatch[1]);
          pushToken(tokens, "plain", statusMatch[2]);
        }
        pushToken(tokens, "num", statusMatch[3]);
        if (statusMatch[4] !== undefined && statusMatch[5] !== undefined) {
          pushToken(tokens, "plain", statusMatch[4]);
          pushToken(tokens, "const", statusMatch[5]);
        }
        inBody = false;
      } else if (inBody || /^\s*[{[]/.test(content)) {
        inBody = true;
        for (const tok of tokenizeJson(content)) {
          pushToken(tokens, tok.kind, tok.value);
        }
      } else {
        const headerMatch = HTTP_HEADER_LINE.exec(content);
        if (headerMatch) {
          pushToken(tokens, "prop", headerMatch[1]);
          pushToken(tokens, "op", headerMatch[2]);
          pushToken(tokens, "plain", headerMatch[3]);
          pushToken(tokens, "str", headerMatch[4]);
        } else {
          pushToken(tokens, "plain", content);
        }
      }
    }

    if (eol !== "") pushToken(tokens, "plain", eol);
    lineStart = nl === -1 ? code.length : nl + 1;
  }

  return tokens;
}

// Dependency-free syntax tokenizer for Code blocks; preserves exact input text.
export function tokenizeSnippet(code: string, lang: string): SnippetToken[] {
  if (code === "") return [];
  const norm = lang.trim().toLowerCase();
  if (norm === "go" || norm === "golang") return tokenizeGoLike(code, true);
  if (
    norm === "js" ||
    norm === "ts" ||
    norm === "jsx" ||
    norm === "tsx" ||
    norm === "javascript" ||
    norm === "typescript"
  ) {
    return tokenizeGoLike(code, false);
  }
  if (norm === "sh" || norm === "bash" || norm === "shell" || norm === "zsh" || norm === "env") {
    return tokenizeShell(code);
  }
  if (norm === "json") return tokenizeJson(code);
  if (norm === "rust" || norm === "rs") return tokenizeRust(code);
  if (norm === "toml") return tokenizeToml(code);
  if (norm === "http") return tokenizeHttp(code);
  return [{ kind: "plain", value: code }];
}

const MAX_HIGHLIGHT_LINE = 10_000;

// Parses "1, 3-5" or number[] into 1-based line numbers; ignores invalid/reversed ranges.
export function parseHighlightLines(
  spec: string | readonly number[] | undefined,
): ReadonlySet<number> {
  const lines = new Set<number>();
  if (spec === undefined) return lines;

  if (typeof spec !== "string") {
    for (const n of spec) {
      if (Number.isInteger(n) && n >= 1 && n <= MAX_HIGHLIGHT_LINE) {
        lines.add(n);
      }
    }
    return lines;
  }

  if (spec.trim() === "") return lines;

  for (const rawPart of spec.split(",")) {
    const part = rawPart.trim();
    if (part === "") continue;

    const dashIdx = part.indexOf("-");
    if (dashIdx === -1) {
      if (!/^\d+$/.test(part)) continue;
      const n = Number(part);
      if (n >= 1 && n <= MAX_HIGHLIGHT_LINE) lines.add(n);
      continue;
    }

    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (!rangeMatch) continue;
    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);
    if (start < 1 || end < start) continue;
    const cappedEnd = Math.min(end, MAX_HIGHLIGHT_LINE);
    for (let n = start; n <= cappedEnd; n++) {
      lines.add(n);
    }
  }

  return lines;
}

// Splits tokens across `\n` boundaries so each output element is one line of tokens.
export function splitTokensByLine(
  tokens: readonly SnippetToken[],
): SnippetToken[][] {
  if (tokens.length === 0) return [];

  const lines: SnippetToken[][] = [[]];
  for (const token of tokens) {
    if (!token.value.includes("\n")) {
      if (token.value !== "") {
        lines[lines.length - 1].push(token);
      }
      continue;
    }

    const parts = token.value.split("\n");
    for (let i = 0; i < parts.length; i++) {
      if (i > 0) lines.push([]);
      const part = parts[i];
      if (part !== "") {
        lines[lines.length - 1].push({ kind: token.kind, value: part });
      }
    }
  }

  return lines;
}

const SYNC_STORAGE_PREFIX = "metal-auth-docs:code-tab:";

// Returns namespaced localStorage key for synced Code tabs, or undefined if blank.
export function snippetSyncStorageKey(syncKey: string | undefined): string | undefined {
  if (syncKey === undefined) return undefined;
  const trimmed = syncKey.trim();
  if (trimmed === "") return undefined;
  return `${SYNC_STORAGE_PREFIX}${trimmed}`;
}

// Resolves a stored tab label back to a valid tab index, falling back safely.
export function resolveSyncedTabIndex<T extends SnippetTabInput>(
  tabs: readonly T[],
  storedLabel: string | null | undefined,
  fallbackIndex = 0,
): number {
  if (tabs.length === 0) return 0;
  if (storedLabel !== undefined && storedLabel !== null && storedLabel !== "") {
    const matched = tabs.findIndex((t) => t.label === storedLabel);
    if (matched !== -1) return matched;
  }
  if (!Number.isFinite(fallbackIndex) || fallbackIndex < 0) return 0;
  const idx = Math.trunc(fallbackIndex);
  if (idx >= tabs.length) return tabs.length - 1;
  return idx;
}
