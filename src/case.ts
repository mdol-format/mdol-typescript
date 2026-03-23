import type { MDOLKeyTransform } from "./types.js";

const WORD_BOUNDARY = /[\s_.-]+/g;
const LOWER_UPPER_BOUNDARY = /([a-z0-9])([A-Z])/g;
const UPPER_LOWER_BOUNDARY = /([A-Z]+)([A-Z][a-z])/g;

function splitWords(value: string): string[] {
  return value
    .replace(UPPER_LOWER_BOUNDARY, "$1 $2")
    .replace(LOWER_UPPER_BOUNDARY, "$1 $2")
    .replace(WORD_BOUNDARY, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.toLowerCase());
}

function capitalize(value: string): string {
  return value.length === 0 ? value : value.charAt(0).toUpperCase() + value.slice(1);
}

/** Leaves keys unchanged. */
export const identity: MDOLKeyTransform = (key) => key;

/** Converts keys such as `Properties Length` into `propertiesLength`. */
export const camelCase: MDOLKeyTransform = (key) => {
  const parts = splitWords(key);

  if (parts.length === 0) {
    return "";
  }

  return parts[0] + parts.slice(1).map(capitalize).join("");
};

/** Converts keys such as `properties length` into `PropertiesLength`. */
export const pascalCase: MDOLKeyTransform = (key) => splitWords(key).map(capitalize).join("");

/** Converts keys such as `Properties Length` into `properties_length`. */
export const snakeCase: MDOLKeyTransform = (key) => splitWords(key).join("_");

/** Converts keys such as `Properties Length` into `properties-length`. */
export const kebabCase: MDOLKeyTransform = (key) => splitWords(key).join("-");
