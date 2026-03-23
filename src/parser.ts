import type {
  MDOLDocumentNode,
  MDOLEntryNode,
  MDOLObjectNode,
  MDOLScalarNode,
  MDOLSyntaxKind,
  MDOLValueNode
} from "./types.js";

interface BlockContext {
  indentBoundary: number;
  headingBoundary: number;
}

interface LineInfo {
  raw: string;
  content: string;
  indent: number;
  line: number;
}

interface HeadingLine {
  key: string;
  level: number;
}

interface ListLine {
  content: string;
}

interface ParsedKeyLine {
  segments: string[];
  inlineValue?: string;
}

interface FenceLine {
  marker: string;
  length: number;
}

type ObjectEntry = MDOLEntryNode & { value: MDOLObjectNode };

const HEADING_RE = /^(#{1,6})\s+(.*)$/;
const LIST_RE = /^(?:[-+*]|\d+\.)\s+(.*)$/;
function createObject(entries: MDOLEntryNode[] = []): MDOLObjectNode {
  return { kind: "object", entries };
}

function createScalar(value: string): MDOLScalarNode {
  return { kind: "scalar", value };
}

function computeIndentWidth(indentText: string): number {
  let width = 0;

  for (const character of indentText) {
    width += character === "\t" ? 4 : 1;
  }

  return width;
}

function isLineComment(trimmed: string): boolean {
  return trimmed.startsWith("//");
}

function isBlockCommentStart(trimmed: string): boolean {
  return trimmed.startsWith("/*");
}

function isBlockCommentEnd(raw: string): boolean {
  return raw.includes("*/");
}

function stripLeadingWhitespace(raw: string): [string, string] {
  let index = 0;

  while (index < raw.length) {
    const character = raw[index];

    if (character !== " " && character !== "\t") {
      break;
    }

    index += 1;
  }

  return [raw.slice(0, index), raw.slice(index)];
}

function findUnescapedColon(content: string): number {
  let escaped = false;

  for (let index = 0; index < content.length; index += 1) {
    const character = content[index];

    if (escaped) {
      escaped = false;
      continue;
    }

    if (character === "\\") {
      escaped = true;
      continue;
    }

    if (character === ":") {
      return index;
    }
  }

  return -1;
}

function splitPathSegments(key: string): string[] {
  return key
    .split(".")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function parseKeyLine(content: string): ParsedKeyLine {
  const colonIndex = findUnescapedColon(content);

  if (colonIndex === -1) {
    return { segments: splitPathSegments(content.trim()) };
  }

  const key = content.slice(0, colonIndex).trim();
  const rest = content.slice(colonIndex + 1).trim();
  const segments = splitPathSegments(key);

  if (rest.length === 0) {
    return { segments };
  }

  return {
    segments,
    inlineValue: rest
  };
}

function looksLikeText(line: string): boolean {
  return /[.!?;]$/.test(line.trim());
}

function parseFence(content: string): FenceLine | null {
  const trimmed = content.trim();
  const marker = trimmed.match(/^(`{3,}|~{3,})/);

  if (!marker) {
    return null;
  }

  const token = marker[1]!;
  return {
    marker: token.charAt(0),
    length: token.length
  };
}

function isFenceClose(content: string, fence: FenceLine): boolean {
  const trimmed = content.trim();
  const match = trimmed.match(/^(`{3,}|~{3,})/);

  if (!match) {
    return false;
  }

  const token = match[1]!;
  return token.charAt(0) === fence.marker && token.length >= fence.length;
}

function unescapeTextLine(value: string): string {
  return value.replace(/\\([\\`*_{}\[\]()#+\-.!:])/g, "$1");
}

function trimTrailingBlankLines(lines: string[]): string[] {
  let end = lines.length;

  while (end > 0 && lines[end - 1]!.length === 0) {
    end -= 1;
  }

  return end === lines.length ? lines : lines.slice(0, end);
}

function stripCommonIndent(lines: string[]): string[] {
  let minimum: number | null = null;

  for (const line of lines) {
    if (line.trim().length === 0) {
      continue;
    }

    const [indentText] = stripLeadingWhitespace(line);
    const width = computeIndentWidth(indentText);

    minimum = minimum === null ? width : Math.min(minimum, width);
  }

  if (minimum === null || minimum === 0) {
    return lines;
  }

  return lines.map((line) => {
    let remaining = minimum;
    let index = 0;

    while (remaining > 0 && index < line.length) {
      const character = line[index];

      if (character === " ") {
        remaining -= 1;
        index += 1;
        continue;
      }

      if (character === "\t") {
        remaining -= 4;
        index += 1;
        continue;
      }

      break;
    }

    return line.slice(index);
  });
}

function copyEntries(entries: readonly MDOLEntryNode[]): MDOLEntryNode[] {
  return entries.map((entry) => ({
    ...entry,
    value:
      entry.value.kind === "object"
        ? createObject(copyEntries(entry.value.entries))
        : createScalar(entry.value.value)
  }));
}

function mergeObjectEntries(target: ObjectEntry, source: MDOLObjectNode): void {
  target.value.entries.push(...copyEntries(source.entries));
}

export class Parser {
  private readonly lines: string[];
  private readonly rootHeadingDepth: number | null;

  /**
   * Creates a fast single-pass parser over pre-split input lines.
   *
   * Parsing is line-oriented to keep allocations low and avoid backtracking.
   */
  constructor(source: string) {
    this.lines = source.replace(/\r\n?/g, "\n").split("\n");
    this.rootHeadingDepth = this.detectRootHeadingDepth();
  }

  /** Parses source text into the ordered MDOL AST. */
  parse(): MDOLDocumentNode {
    const [entries] = this.parseEntries(0, { indentBoundary: -1, headingBoundary: 0 });
    return { kind: "document", entries };
  }

  private detectRootHeadingDepth(): number | null {
    let index = 0;

    while (index < this.lines.length) {
      const next = this.skipIgnorable(index);

      if (next >= this.lines.length) {
        return null;
      }

      const info = this.lineInfo(next);
      // Root heading normalization must use the literal markdown depth, not the
      // later normalized depth returned by `parseHeadingLine()`.
      const headingMatch = info.content.startsWith("\\") ? null : info.content.match(HEADING_RE);

      if (headingMatch) {
        return headingMatch[1]!.length;
      }

      index = next + 1;
    }

    return null;
  }

  private parseEntries(index: number, context: BlockContext): [MDOLEntryNode[], number] {
    const entries: MDOLEntryNode[] = [];
    let cursor = index;

    while (true) {
      const next = this.skipIgnorable(cursor);

      if (next >= this.lines.length) {
        return [entries, next];
      }

      const info = this.lineInfo(next);

      if (info.indent <= context.indentBoundary) {
        return [entries, next];
      }

      const heading = this.parseHeadingLine(info.content);

      if (heading && heading.level <= context.headingBoundary) {
        return [entries, next];
      }

      cursor = this.parseEntryInto(entries, next, context);
    }
  }

  private parseEntryInto(entries: MDOLEntryNode[], index: number, context: BlockContext): number {
    const info = this.lineInfo(index);
    const heading = this.parseHeadingLine(info.content);

    if (heading) {
      const [value, next] = this.parseHeadingValue(index + 1, {
        indentBoundary: context.indentBoundary,
        headingBoundary: heading.level
      });

      entries.push({
        key: heading.key,
        value,
        syntax: "heading",
        line: info.line,
        headingLevel: heading.level
      });

      return next;
    }

    const list = this.parseListLine(info.content);
    const syntax: MDOLSyntaxKind = list ? "list" : "plain";
    const entryContent = list ? list.content : info.content;
    const keyLine = parseKeyLine(entryContent);
    const [value, next] = keyLine.inlineValue === undefined
      ? this.parsePlainValue(index + 1, info.indent, context)
      : [createScalar(keyLine.inlineValue), index + 1];

    this.insertEntry(entries, keyLine.segments, value, syntax, info.line);
    return next;
  }

  private parseHeadingValue(index: number, context: BlockContext): [MDOLValueNode, number] {
    const next = this.skipIgnorable(index);

    if (!this.belongsToContext(next, context)) {
      return [createObject(), next];
    }

    return this.shouldParseObjectBody(next, context)
      ? this.parseObjectValue(next, context)
      : this.parseTextValue(next, context, "heading");
  }

  private parsePlainValue(index: number, indentBoundary: number, context: BlockContext): [MDOLValueNode, number] {
    const bodyContext: BlockContext = {
      indentBoundary,
      headingBoundary: context.headingBoundary
    };
    const next = this.skipIgnorable(index);

    if (!this.belongsToContext(next, bodyContext)) {
      return [createObject(), next];
    }

    return this.shouldParseObjectBody(next, bodyContext)
      ? this.parseObjectValue(next, bodyContext)
      : this.parseTextValue(next, bodyContext, "plain");
  }

  private parseObjectValue(index: number, context: BlockContext): [MDOLValueNode, number] {
    const [entries, next] = this.parseEntries(index, context);
    return [createObject(entries), next];
  }

  private parseTextValue(
    index: number,
    context: BlockContext,
    mode: "heading" | "plain"
  ): [MDOLValueNode, number] {
    const info = this.lineInfo(index);
    const fence = parseFence(info.content);

    if (fence) {
      return this.parseFencedText(index + 1, fence);
    }

    const lines: string[] = [];
    let cursor = index;

    while (cursor < this.lines.length) {
      const raw = this.lines[cursor];
      const trimmed = raw!.trim();

      if (trimmed.length === 0) {
        lines.push("");
        cursor += 1;
        continue;
      }

      if (isLineComment(trimmed)) {
        cursor += 1;
        continue;
      }

      if (isBlockCommentStart(trimmed)) {
        cursor = this.skipBlockComment(cursor);
        continue;
      }

      const line = this.lineInfo(cursor);

      if (mode === "plain" && line.indent <= context.indentBoundary) {
        break;
      }

      const heading = this.parseHeadingLine(line.content);

      if (heading && heading.level <= context.headingBoundary) {
        break;
      }

      if (mode === "heading" && line.indent <= context.indentBoundary) {
        break;
      }

      lines.push(raw!);
      cursor += 1;
    }

    const normalized = trimTrailingBlankLines(stripCommonIndent(lines)).map(unescapeTextLine).join("\n");
    return [createScalar(normalized), cursor];
  }

  private parseFencedText(index: number, fence: FenceLine): [MDOLValueNode, number] {
    const lines: string[] = [];
    let cursor = index;

    while (cursor < this.lines.length) {
      const info = this.lineInfo(cursor);

      if (isFenceClose(info.content, fence)) {
        return [createScalar(stripCommonIndent(lines).join("\n")), cursor + 1];
      }

      lines.push(info.raw);
      cursor += 1;
    }

    return [createScalar(stripCommonIndent(lines).join("\n")), cursor];
  }

  private shouldParseObjectBody(index: number, context: BlockContext): boolean {
    const info = this.lineInfo(index);
    const heading = this.parseHeadingLine(info.content);

    if (heading) {
      return heading.level > context.headingBoundary;
    }

    if (parseFence(info.content)) {
      return false;
    }

    const list = this.parseListLine(info.content);

    if (list) {
      return true;
    }

    const colonIndex = findUnescapedColon(info.content);

    if (colonIndex !== -1) {
      return true;
    }

    // Bare key-only entries are ambiguous. Prefer text when the first line
    // looks like prose, otherwise fall back to indentation-based structure.
    if (looksLikeText(info.content)) {
      return false;
    }

    const next = this.skipIgnorable(index + 1);

    if (!this.belongsToContext(next, context)) {
      return false;
    }

    return this.lineInfo(next).indent > info.indent;
  }

  private belongsToContext(index: number, context: BlockContext): boolean {
    if (index >= this.lines.length) {
      return false;
    }

    const info = this.lineInfo(index);

    if (info.indent <= context.indentBoundary) {
      return false;
    }

    const heading = this.parseHeadingLine(info.content);
    return !heading || heading.level > context.headingBoundary;
  }

  private lineInfo(index: number): LineInfo {
    const raw = this.lines[index] ?? "";
    const [indentText, content] = stripLeadingWhitespace(raw);

    return {
      raw,
      content,
      indent: computeIndentWidth(indentText),
      line: index + 1
    };
  }

  private parseHeadingLine(content: string): HeadingLine | null {
    if (content.startsWith("\\")) {
      return null;
    }

    const match = content.match(HEADING_RE);

    if (!match) {
      return null;
    }

    const hashes = match[1]!;
    const rootDepth = this.rootHeadingDepth ?? hashes.length;

    return {
      key: match[2]!.trim(),
      level: hashes.length - rootDepth + 1
    };
  }

  private parseListLine(content: string): ListLine | null {
    if (content.startsWith("\\")) {
      return null;
    }

    const match = content.match(LIST_RE);

    if (!match) {
      return null;
    }

    return { content: match[1]!.trim() };
  }

  private insertEntry(
    entries: MDOLEntryNode[],
    segments: string[],
    value: MDOLValueNode,
    syntax: MDOLSyntaxKind,
    line: number
  ): void {
    if (segments.length === 0) {
      return;
    }

    if (segments.length === 1) {
      entries.push({
        key: segments[0]!,
        value,
        syntax,
        line
      });
      return;
    }

    let currentEntries = entries;

    for (let index = 0; index < segments.length; index += 1) {
      const key = segments[index]!;
      const isLeaf = index === segments.length - 1;

      if (isLeaf) {
        if (value.kind === "object") {
          // Dotted paths that land on the same object key are merged so
          // `A.B.C: 1` and `A.B.D: 2` produce a single `A.B` object.
          const existing = this.findReusableObjectEntry(currentEntries, key);

          if (existing) {
            mergeObjectEntries(existing, value);
            return;
          }
        }

        currentEntries.push({
          key,
          value,
          syntax: "dotted",
          line
        });
        return;
      }

      const existing = this.findReusableObjectEntry(currentEntries, key);

      if (existing) {
        currentEntries = existing.value.entries;
        continue;
      }

      const created: ObjectEntry = {
        key,
        value: createObject(),
        syntax: "dotted",
        line
      };

      currentEntries.push(created);
      currentEntries = created.value.entries;
    }
  }

  private findReusableObjectEntry(entries: MDOLEntryNode[], key: string): ObjectEntry | null {
    for (let index = entries.length - 1; index >= 0; index -= 1) {
      const entry = entries[index];

      if (entry && entry.key === key && entry.value.kind === "object") {
        return entry as ObjectEntry;
      }
    }

    return null;
  }

  private skipIgnorable(index: number): number {
    let cursor = index;

    while (cursor < this.lines.length) {
      const raw = this.lines[cursor]!;
      const trimmed = raw.trim();

      if (trimmed.length === 0 || isLineComment(trimmed)) {
        cursor += 1;
        continue;
      }

      if (isBlockCommentStart(trimmed)) {
        cursor = this.skipBlockComment(cursor);
        continue;
      }

      break;
    }

    return cursor;
  }

  private skipBlockComment(index: number): number {
    let cursor = index;

    while (cursor < this.lines.length) {
      if (isBlockCommentEnd(this.lines[cursor]!)) {
        return cursor + 1;
      }

      cursor += 1;
    }

    return cursor;
  }
}

export function parseDocument(source: string): MDOLDocumentNode {
  return new Parser(source).parse();
}
