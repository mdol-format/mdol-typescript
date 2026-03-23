import { camelCase, identity, kebabCase, pascalCase, snakeCase } from "./case.js";
import { autoScalar, materializeDocument } from "./materialize.js";
import { parseDocument } from "./parser.js";
import type { MDOLDocumentNode, MDOLKeyTransform, ParseOptions } from "./types.js";

function normalizeOptions(options?: MDOLKeyTransform | ParseOptions): ParseOptions {
  if (typeof options === "function") {
    return { keyTransform: options };
  }

  return options ?? {};
}

/**
 * Parses MDOL source text into plain JavaScript values.
 *
 * By default this uses `MDOL.autoScalar`, folds duplicate keys into arrays,
 * and unwraps heading-only roots.
 */
export function parse<T = unknown>(source: string, options?: MDOLKeyTransform | ParseOptions): T {
  return materializeDocument<T>(parseDocument(source), normalizeOptions(options));
}

/** Converts a previously parsed MDOL document node into plain JavaScript values. */
export function toObject<T = unknown>(document: MDOLDocumentNode, options?: MDOLKeyTransform | ParseOptions): T {
  return materializeDocument<T>(document, normalizeOptions(options));
}

export type {
  MDOLDocumentNode,
  MDOLEntryNode,
  MDOLKeyTransform,
  MDOLObjectNode,
  MDOLScalarContext,
  MDOLScalarNode,
  MDOLScalarParser,
  MDOLSyntaxKind,
  MDOLValueNode,
  ParseOptions
} from "./types.js";

export { autoScalar, camelCase, identity, kebabCase, parseDocument, pascalCase, snakeCase };

/** Convenience namespace-style export for the full public API. */
export const MDOL = {
  parse,
  parseDocument,
  toObject,
  autoScalar,
  identity,
  camelCase,
  pascalCase,
  snakeCase,
  kebabCase
} as const;

export default MDOL;
