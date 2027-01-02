import { test } from "node:test";

import { validateAuthorizationRequest } from "../validator.mjs";
import { edit, keyring, refuses, sign, vector } from "./support/signing.mjs";

const base = vector("02-r1-narrow-recurring-permit").request;
const withScope = (fields) =>
  validateAuthorizationRequest(
    sign(
      "request",
      edit(base, (r) => {
        r.scopes = [
          {
            kind: "network",
            scheme: "https",
            host: "api.example.invalid",
            port: 443,
            path_prefix: "/v1/releases",
            methods: ["GET"],
            ...fields,
          },
        ];
      }),
    ),
    { keyring },
  );

test("a network scope requires HTTPS", () => {
  withScope();
  refuses("scope_insecure_network", () => withScope({ scheme: "http" }));
});

test("a network scope names one port in range", () => {
  withScope({ port: 65535 });
  for (const port of [0, 65536]) refuses("schema_integer", () => withScope({ port }), `${port}`);
});

test("a network path prefix is absolute and narrower than the whole host", () => {
  withScope({ path_prefix: "/v1" });
  for (const prefix of ["/", "v1"]) {
    refuses("scope_too_broad", () => withScope({ path_prefix: prefix }), prefix);
  }
});

test("a network scope lists explicit GET, POST or PUT methods", () => {
  withScope({ methods: ["GET", "POST", "PUT"] });
  refuses("schema_enum", () => withScope({ methods: ["DELETE"] }));
  refuses("schema_min_items", () => withScope({ methods: [] }));
});
