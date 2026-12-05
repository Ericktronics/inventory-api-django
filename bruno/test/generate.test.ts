import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { buildCollection, diffTrees, readTree, writeTree } from "../generate.ts";
import type { OpenApiDocument } from "../generate.ts";

const schema: OpenApiDocument = {
  paths: {
    "/api/v1/items/{id}/": {
      get: { operationId: "v1_items_retrieve", parameters: [{ in: "path", name: "id" }] },
      delete: { operationId: "v1_items_destroy", parameters: [{ in: "path", name: "id" }] },
    },
    "/api/v1/items/": {
      post: {
        operationId: "v1_items_create",
        requestBody: {
          content: { "application/json": { schema: { $ref: "#/components/schemas/Item" } } },
        },
      },
      get: { operationId: "v1_items_list" },
    },
    "/api/v1/auth/token/": {
      post: {
        operationId: "v1_auth_token_create",
        requestBody: {
          content: { "application/json": { schema: { $ref: "#/components/schemas/AuthToken" } } },
        },
      },
    },
  },
  components: {
    schemas: {
      Item: {
        type: "object",
        properties: {
          id: { type: "integer", readOnly: true },
          name: { type: "string" },
          category: { type: "integer" },
          is_active: { type: "boolean" },
          kind: { $ref: "#/components/schemas/Kind" },
          note: { type: "string", nullable: true },
        },
      },
      Kind: { type: "string", enum: ["receive", "issue"] },
      AuthToken: {
        type: "object",
        properties: {
          username: { type: "string" },
          password: { type: "string" },
          token: { type: "string", readOnly: true },
        },
      },
    },
  },
};

const files = buildCollection(schema);

function file(name: string): string {
  const content = files.get(name);
  assert.notEqual(content, undefined, `missing ${name}`);
  return content ?? "";
}

test("bruno.json and environment are written", () => {
  assert.equal(
    file("bruno.json"),
    '{\n  "version": "1",\n  "name": "Inventory API",\n  "type": "collection"\n}\n',
  );
  assert.equal(
    file("environments/local.bru"),
    "vars {\n  baseUrl: http://127.0.0.1:8000\n  username:\n  password:\n}\n\nvars:secret [\n  token\n]\n",
  );
});

test("one folder per resource with one file per operation", () => {
  assert.deepEqual([...files.keys()].sort(), [
    "auth/token_create.bru",
    "bruno.json",
    "environments/local.bru",
    "items/create.bru",
    "items/destroy.bru",
    "items/list.bru",
    "items/retrieve.bru",
  ]);
});

test("path parameters use :name with a params:path block", () => {
  const retrieve = file("items/retrieve.bru");
  assert.match(retrieve, /url: \{\{baseUrl\}\}\/api\/v1\/items\/:id\/\n/);
  assert.match(retrieve, /params:path \{\n {2}id:\n\}/);
  assert.match(retrieve, /name: GET \/api\/v1\/items\/:id\/\n {2}type: http\n {2}seq: 4\n/);
});

test("requests send the token header except the login request", () => {
  assert.match(file("items/list.bru"), /headers \{\n {2}Authorization: Token \{\{token\}\}\n\}/);
  assert.doesNotMatch(file("auth/token_create.bru"), /headers/);
});

test("sequence numbers follow sorted path then method order within a folder", () => {
  // Paths sort as "/api/v1/items/" before "/api/v1/items/{id}/"; methods sort alphabetically.
  const seqs = ["list", "create", "destroy", "retrieve"].map(
    (name) => /seq: (\d+)/.exec(file(`items/${name}.bru`))?.[1],
  );
  assert.deepEqual(seqs, ["1", "2", "3", "4"]);
});

test("request body examples come from the schema, skipping read-only fields", () => {
  const create = file("items/create.bru");
  assert.match(create, /body: json\n/);
  assert.match(
    create,
    /body:json \{\n {2}\{\n {4}"category": 0,\n {4}"is_active": false,\n {4}"kind": "receive",\n {4}"name": "",\n {4}"note": null\n {2}\}\n\}/,
  );
  assert.match(file("items/list.bru"), /body: none\n/);
});

test("login sends the environment credentials and stores the token", () => {
  const login = file("auth/token_create.bru");
  assert.match(login, /"username": "\{\{username\}\}"/);
  assert.match(login, /"password": "\{\{password\}\}"/);
  assert.match(
    login,
    /script:post-response \{\n {2}bru\.setEnvVar\('token', res\.body\.token\);\n\}/,
  );
  assert.doesNotMatch(file("items/create.bru"), /script:/);
});

test("output does not depend on key order in the schema", () => {
  const reversed = {
    components: schema.components,
    paths: Object.fromEntries(Object.entries(schema.paths).reverse()),
  };
  assert.deepEqual(buildCollection(reversed), files);
});

test("diffTrees reports missing, unexpected and changed files", () => {
  const actual = new Map(files);
  actual.delete("items/list.bru");
  actual.set("items/extra.bru", "x");
  actual.set("items/create.bru", "edited");
  assert.deepEqual(diffTrees(files, actual), [
    { name: "items/create.bru", reason: "changed" },
    { name: "items/extra.bru", reason: "unexpected" },
    { name: "items/list.bru", reason: "missing" },
  ]);
  assert.deepEqual(diffTrees(files, files), []);
});

test("writeTree and readTree round-trip the collection", () => {
  const dir = mkdtempSync(join(tmpdir(), "bruno-test-"));
  try {
    writeTree(dir, files);
    assert.deepEqual(readTree(dir), files);
    assert.deepEqual(diffTrees(files, readTree(dir)), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
