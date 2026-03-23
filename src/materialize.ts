import type { MDOLDocumentNode, MDOLKeyTransform, MDOLScalarContext, MDOLScalarParser, MDOLValueNode, ParseOptions } from "./types.js";
import { identity } from "./case.js";

/**
 * Default scalar coercion used by `MDOL.parse()`.
 *
 * Numbers, booleans, and `null` are converted; everything else stays as text.
 */
export function autoScalar(value: string): unknown {
  const trimmed = value.trim();

  if (trimmed.length === 0) {
    return "";
  }

  if (trimmed === "true") {
    return true;
  }

  if (trimmed === "false") {
    return false;
  }

  if (trimmed === "null") {
    return null;
  }

  if (/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(trimmed)) {
    const numeric = Number(trimmed);

    if (Number.isFinite(numeric)) {
      return numeric;
    }
  }

  return value;
}

interface MaterializeState {
  keyTransform: MDOLKeyTransform;
  scalarParser: MDOLScalarParser;
}

function createPlainObject(): Record<string, unknown> {
  return {};
}

function materializeValue(
  value: MDOLValueNode,
  path: string[],
  line: number,
  state: MaterializeState
): unknown {
  if (value.kind === "scalar") {
    const key = path.length === 0 ? "" : path[path.length - 1]!;
    const context: MDOLScalarContext = { key, path, line };
    return state.scalarParser(value.value, context);
  }

  const output = createPlainObject();

  for (const entry of value.entries) {
    const targetKey = state.keyTransform(entry.key, path);
    const nextPath = path.concat(targetKey);
    const nextValue = materializeValue(entry.value, nextPath, entry.line, state);
    const existing = output[targetKey];

    if (existing === undefined) {
      output[targetKey] = nextValue;
      continue;
    }

    if (Array.isArray(existing)) {
      existing.push(nextValue);
      continue;
    }

    output[targetKey] = [existing, nextValue];
  }

  return output;
}

function shouldUnwrapRootHeadings(document: MDOLDocumentNode, unwrapRootHeadings: boolean): boolean {
  return unwrapRootHeadings && document.entries.length > 0 && document.entries.every((entry) => entry.syntax === "heading");
}

/** Materializes an ordered MDOL AST into plain JavaScript values. */
export function materializeDocument<T = unknown>(
  document: MDOLDocumentNode,
  options: ParseOptions = {}
): T {
  const state: MaterializeState = {
    keyTransform: options.keyTransform ?? identity,
    scalarParser: options.scalarParser ?? autoScalar
  };
  const unwrapRootHeadings = options.unwrapRootHeadings ?? true;

  if (shouldUnwrapRootHeadings(document, unwrapRootHeadings)) {
    if (document.entries.length === 1) {
      const entry = document.entries[0]!;
      return materializeValue(entry.value, [], entry.line, state) as T;
    }

    return document.entries.map((entry) => materializeValue(entry.value, [], entry.line, state)) as T;
  }

  const rootEntries: MDOLValueNode = { kind: "object", entries: document.entries };
  return materializeValue(rootEntries, [], 1, state) as T;
}
