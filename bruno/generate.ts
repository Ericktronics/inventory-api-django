#!/usr/bin/env node
// Generates the Bruno collection in ./collection from the Django OpenAPI schema.
// Usage: node generate.ts generate | check
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..");
const backendDir = join(repoRoot, "backend");
const collectionDir = join(here, "collection");

/** The parts of a JSON Schema node that the generator reads. */
export interface SchemaNode {
  $ref?: string;
  nullable?: boolean;
  readOnly?: boolean;
  enum?: unknown[];
  type?: string;
  properties?: Record<string, SchemaNode>;
}

export interface Parameter {
  in: string;
  name: string;
}

export interface Operation {
  operationId: string;
  parameters?: Parameter[];
  requestBody?: { content?: Record<string, { schema: SchemaNode }> };
}

/** The parts of the OpenAPI document that the generator reads. */
export interface OpenApiDocument {
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, SchemaNode> };
}

interface Entry {
  path: string;
  method: string;
  operation: Operation;
}

export interface Difference {
  name: string;
  reason: "missing" | "unexpected" | "changed";
}

const API_PREFIX = "/api/v1/";
const HTTP_METHODS = ["delete", "get", "patch", "post", "put"];
const TOKEN_OPERATION = "v1_auth_token_create";
const AUTH_HEADER = "Authorization: Token {{token}}";

/** Runs the Django schema export and returns the parsed OpenAPI document. */
export function fetchSchema(): OpenApiDocument {
  const dir = mkdtempSync(join(tmpdir(), "inventory-openapi-"));
  try {
    const file = join(dir, "schema.json");
    const env = { ...process.env };
    const envFile = join(backendDir, ".env");
    if (!env.UV_ENV_FILE && existsSync(envFile)) env.UV_ENV_FILE = envFile;
    execFileSync(
      "uv",
      ["run", "python", "manage.py", "spectacular", "--format", "openapi-json", "--file", file],
      {
        cwd: backendDir,
        env,
        stdio: ["ignore", "ignore", "pipe"],
      },
    );
    return JSON.parse(readFileSync(file, "utf8")) as OpenApiDocument;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** Builds every collection file as a Map of relative path to content. Output is deterministic. */
export function buildCollection(schema: OpenApiDocument): Map<string, string> {
  const files = new Map<string, string>();
  files.set("bruno.json", json({ version: "1", name: "Inventory API", type: "collection" }));
  files.set("environments/local.bru", ENVIRONMENT);

  const folders = new Map<string, Entry[]>();
  for (const path of Object.keys(schema.paths).sort()) {
    const methods = schema.paths[path];
    for (const method of Object.keys(methods).sort()) {
      if (!HTTP_METHODS.includes(method)) continue;
      const folder = resourceOf(path);
      const entries = folders.get(folder) ?? [];
      folders.set(folder, entries);
      entries.push({ path, method, operation: methods[method] });
    }
  }

  for (const [folder, entries] of [...folders.entries()].sort(([a], [b]) =>
    a < b ? -1 : a > b ? 1 : 0,
  )) {
    entries.forEach((entry, index) => {
      const { operation } = entry;
      const file = `${folder}/${fileStem(operation.operationId, folder)}.bru`;
      files.set(file, renderRequest({ ...entry, seq: index + 1, schema }));
    });
  }
  return files;
}

/** Writes a Map of files below dir. */
export function writeTree(dir: string, files: Map<string, string>): void {
  for (const [name, content] of files) {
    const target = join(dir, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

/** Reads every file below dir into a Map of relative path (with "/") to content. */
export function readTree(dir: string): Map<string, string> {
  const files = new Map<string, string>();
  if (!existsSync(dir)) return files;
  const walk = (current: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else files.set(relative(dir, full).split(sep).join("/"), readFileSync(full, "utf8"));
    }
  };
  walk(dir);
  return files;
}

/** Lists the files that differ between expected and actual, with the reason. */
export function diffTrees(
  expected: Map<string, string>,
  actual: Map<string, string>,
): Difference[] {
  const names = [...new Set([...expected.keys(), ...actual.keys()])].sort();
  const differences: Difference[] = [];
  for (const name of names) {
    if (!actual.has(name)) differences.push({ name, reason: "missing" });
    else if (!expected.has(name)) differences.push({ name, reason: "unexpected" });
    else if (expected.get(name) !== actual.get(name)) differences.push({ name, reason: "changed" });
  }
  return differences;
}

const ENVIRONMENT = `vars {
  baseUrl: http://127.0.0.1:8000
  username:
  password:
}

vars:secret [
  token
]
`;

function resourceOf(path: string): string {
  if (!path.startsWith(API_PREFIX))
    throw new Error(`Unexpected path outside ${API_PREFIX}: ${path}`);
  return path.slice(API_PREFIX.length).split("/")[0];
}

/** "v1_auth_token_create" in folder "auth" becomes "token_create". */
function fileStem(operationId: string, folder: string): string {
  const prefix = `v1_${folder}_`;
  if (!operationId.startsWith(prefix))
    throw new Error(`Unexpected operationId ${operationId} in ${folder}`);
  return operationId.slice(prefix.length);
}

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function renderRequest({
  path,
  method,
  operation,
  seq,
  schema,
}: Entry & { seq: number; schema: OpenApiDocument }): string {
  const url = path.replace(/\{(\w+)\}/g, ":$1");
  const pathParams = (operation.parameters ?? []).filter((param) => param.in === "path");
  const body = requestBodyJson(operation, schema);
  const blocks = [
    `meta {\n  name: ${method.toUpperCase()} ${url}\n  type: http\n  seq: ${seq}\n}`,
    `${method} {\n  url: {{baseUrl}}${url}\n  body: ${body === null ? "none" : "json"}\n  auth: none\n}`,
  ];
  if (pathParams.length) {
    blocks.push(`params:path {\n${pathParams.map((param) => `  ${param.name}:`).join("\n")}\n}`);
  }
  if (operation.operationId !== TOKEN_OPERATION) {
    blocks.push(`headers {\n  ${AUTH_HEADER}\n}`);
  }
  if (body !== null) {
    blocks.push(`body:json {\n${indent(body)}\n}`);
  }
  if (operation.operationId === TOKEN_OPERATION) {
    blocks.push(`script:post-response {\n  bru.setEnvVar('token', res.body.token);\n}`);
  }
  return `${blocks.join("\n\n")}\n`;
}

/** Returns the JSON body text for an operation, or null when it has no request body. */
function requestBodyJson(operation: Operation, schema: OpenApiDocument): string | null {
  if (operation.operationId === TOKEN_OPERATION) {
    return JSON.stringify({ username: "{{username}}", password: "{{password}}" }, null, 2);
  }
  const content = operation.requestBody?.content;
  if (!content) return null;
  const media = content["application/json"] ?? Object.values(content)[0];
  if (!media) return null;
  return JSON.stringify(exampleFor(media.schema, schema), null, 2);
}

/** Builds a placeholder value for a schema, skipping read-only properties. */
function exampleFor(node: SchemaNode, schema: OpenApiDocument): unknown {
  if (node.$ref)
    return exampleFor(schema.components.schemas[node.$ref.split("/").pop() ?? ""], schema);
  if (node.nullable) return null;
  if (node.enum) return node.enum[0];
  switch (node.type) {
    case "object":
      return Object.fromEntries(
        Object.entries(node.properties ?? {})
          .filter(([, prop]) => !prop.readOnly)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([name, prop]) => [name, exampleFor(prop, schema)]),
      );
    case "array":
      return [];
    case "boolean":
      return false;
    case "integer":
    case "number":
      return 0;
    case "string":
      return "";
    default:
      return null;
  }
}

function indent(text: string): string {
  return text
    .split("\n")
    .map((line) => `  ${line}`)
    .join("\n");
}

function main(command: string | undefined): number {
  if (command === "generate") {
    const files = buildCollection(fetchSchema());
    rmSync(collectionDir, { recursive: true, force: true });
    writeTree(collectionDir, files);
    console.log(`Wrote ${files.size} files to ${relative(process.cwd(), collectionDir)}`);
    return 0;
  }
  if (command === "check") {
    const tmp = mkdtempSync(join(tmpdir(), "inventory-bruno-"));
    try {
      writeTree(tmp, buildCollection(fetchSchema()));
      const differences = diffTrees(readTree(tmp), readTree(collectionDir));
      if (differences.length === 0) {
        console.log("Bruno collection is up to date.");
        return 0;
      }
      for (const { name, reason } of differences)
        console.error(`${reason}: bruno/collection/${name}`);
      console.error('Bruno collection is out of date. Run "npm run generate" in bruno/.');
      return 1;
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  }
  console.error("Usage: node generate.ts generate | check");
  return 2;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv[2]);
}
