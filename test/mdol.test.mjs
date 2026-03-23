import test from "node:test";
import assert from "node:assert/strict";

import { MDOL, parseDocument } from "../dist/index.js";

test("parses the example keyed object", () => {
  const source = `
# Example Keyed

- Id: 10
- Hash: 9b87da04349185080af34e04895d4d66
- Properties:
    - Length:
        - Type: number
        - Enabled: false
        - Value: -1
    - Description:
        - Type: string
        - Enabled: true
        - Value: example`;

  const value = MDOL.parse(source, MDOL.camelCase);

  assert.equal(value.id, 10);
  assert.equal(value.hash, "9b87da04349185080af34e04895d4d66");
  assert.deepEqual(value.properties.length, {
    type: "number",
    enabled: false,
    value: -1
  });
});

test("merges dotted paths into the same object tree", () => {
  const value = MDOL.parse(
    `
Properties.Length.Type: number
Properties.Length.Enabled: false
Properties.Description.Type: string
`,
    MDOL.camelCase
  );

  assert.deepEqual(value, {
    properties: {
      length: {
        type: "number",
        enabled: false
      },
      description: {
        type: "string"
      }
    }
  });
});

test("preserves duplicate keys as arrays in insertion order", () => {
  const value = MDOL.parse(
    `
Property:
    Name: length
Property:
    Name: description
`,
    MDOL.camelCase
  );

  assert.deepEqual(value.property, [
    { name: "length" },
    { name: "description" }
  ]);
});

test("supports heading text bodies, escaped text, comments, and fenced blocks", () => {
  const value = MDOL.parse(
    `
// ignored
# Notes

## Description

First paragraph.

Second paragraph.

## Escaped

\\# not a heading
Key\\: not a key-value entry

## Script

\`\`\`txt
# literal heading text
Name: literal text
- literal list text
\`\`\`
`,
    MDOL.camelCase
  );

  assert.equal(value.description, "First paragraph.\n\nSecond paragraph.");
  assert.equal(value.escaped, "# not a heading\nKey: not a key-value entry");
  assert.equal(value.script, "# literal heading text\nName: literal text\n- literal list text");
});

test("unwraps multiple root headings into an array", () => {
  const value = MDOL.parse(
    `
# First
Id: 10

# Second
Id: 11
`,
    MDOL.camelCase
  );

  assert.deepEqual(value, [{ id: 10 }, { id: 11 }]);
});

test("exposes an ordered AST", () => {
  const document = parseDocument(
    `
Name: example
Name: second
`
  );

  assert.equal(document.kind, "document");
  assert.equal(document.entries.length, 2);
  assert.equal(document.entries[0].key, "Name");
  assert.equal(document.entries[1].key, "Name");
});
