# @mdol/mdol

Fast zero-dependency MDOL parsing for TypeScript and JavaScript.

## Install

```bash
# npm install @mdol/mdol
# not yet published
```
```bash
npm install github:mdol-format/mdol-typescript
```

## Usage

```ts
import { MDOL } from "@mdol/mdol";

const mdoContents = `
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

const mdo = MDOL.parse(mdoContents, MDOL.camelCase);

console.log(mdo.id);
console.log(mdo.hash);
console.log(mdo.properties.length);
```

## API

```ts
MDOL.parse(source, options?)
MDOL.parseDocument(source)
MDOL.toObject(document, options?)
```

`MDOL.parse()` returns plain JavaScript objects by default:

- duplicate sibling keys become arrays
- numbers, booleans, and `null` are auto-coerced
- a single root heading unwraps to its contained value
- multiple root headings unwrap to an array of values

You can pass a key transformer directly:

```ts
const value = MDOL.parse(source, MDOL.camelCase);
```

Or use options:

```ts
const value = MDOL.parse(source, {
  keyTransform: MDOL.camelCase,
  unwrapRootHeadings: true
});
```

Available key helpers:

- `MDOL.identity`
- `MDOL.camelCase`
- `MDOL.pascalCase`
- `MDOL.snakeCase`
- `MDOL.kebabCase`
