import { test } from "node:test";

import { validateAuthorizationRequest } from "../validator.mjs";
import { edit, keyring, refuses, sign, vector } from "./support/signing.mjs";

const base = vector("02-r1-narrow-recurring-permit").request;
const validate = (change) =>
  validateAuthorizationRequest(sign("request", edit(base, change)), { keyring });
const withScope = (fields) => validate((r) => Object.assign(r.scopes[0], fields));

test("a scope of an unknown kind, or listed twice, is refused", () => {
  validate();
  refuses("scope_kind_unknown", () => withScope({ kind: "process" }));
  refuses("scope_duplicate", () => validate((r) => r.scopes.push({ ...r.scopes[0] })));
});

test("filesystem paths that leave or cover their root are refused", () => {
  withScope({ path: "reports/2026-09-03.md" });
  const broad = [
    "/etc/passwd",
    "../secrets",
    "reports/../../secrets",
    "reports\\..\\secrets",
    ".",
    "/",
    "C:/Users",
    "C:\\Users",
  ];
  for (const path of broad) refuses("scope_too_broad", () => withScope({ path }), path);
});

test("a recursive filesystem grant needs at least two path segments", () => {
  withScope({ path: "reports/2026", recursive: true });
  refuses("scope_too_broad", () => withScope({ path: "reports", recursive: true }));
  refuses("scope_too_broad", () => withScope({ path: "reports/", recursive: true }));
});

test("a filesystem scope names the project or workspace root", () => {
  withScope({ root: "project" });
  refuses("schema_enum", () => withScope({ root: "home" }));
});
