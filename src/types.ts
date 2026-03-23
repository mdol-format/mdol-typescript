/**
 * Transforms a parsed key before it is assigned onto the output object.
 *
 * The `path` contains the already-transformed parent keys.
 */
export type MDOLKeyTransform = (key: string, path: readonly string[]) => string;

/** Context passed to custom scalar parsers. */
export interface MDOLScalarContext {
  /** The transformed key for the current scalar value. */
  key: string;
  /** The transformed object path leading to this scalar. */
  path: readonly string[];
  /** One-based source line where the entry starts. */
  line: number;
}

/** Converts scalar MDOL text into an application-specific runtime value. */
export type MDOLScalarParser = (value: string, context: MDOLScalarContext) => unknown;

/** Describes which MDOL surface syntax produced a given entry. */
export type MDOLSyntaxKind = "heading" | "plain" | "list" | "dotted";

/** Scalar node in the ordered MDOL AST. */
export interface MDOLScalarNode {
  kind: "scalar";
  value: string;
}

/** Object node in the ordered MDOL AST. */
export interface MDOLObjectNode {
  kind: "object";
  entries: MDOLEntryNode[];
}

/** Value node in the ordered MDOL AST. */
export type MDOLValueNode = MDOLScalarNode | MDOLObjectNode;

/** Single ordered entry in the MDOL AST. */
export interface MDOLEntryNode {
  key: string;
  value: MDOLValueNode;
  syntax: MDOLSyntaxKind;
  line: number;
  /** Normalized heading depth when `syntax === "heading"`. */
  headingLevel?: number;
}

/** Top-level ordered MDOL document node. */
export interface MDOLDocumentNode {
  kind: "document";
  entries: MDOLEntryNode[];
}

/** Options shared by the high-level object materialization helpers. */
export interface ParseOptions {
  /** Rewrites keys before assigning them onto the output object. */
  keyTransform?: MDOLKeyTransform;
  /** Rewrites scalar text into application values. Defaults to `MDOL.autoScalar`. */
  scalarParser?: MDOLScalarParser;
  /** When true, heading-only roots unwrap to their contained value or values. */
  unwrapRootHeadings?: boolean;
}
