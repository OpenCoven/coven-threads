import { test } from "node:test";

import { validateProposal } from "../validator.mjs";
import { edit, keyring, refuses, sign, vector } from "./support/signing.mjs";

const { proposal } = vector("09-proposal-has-no-protected-effect");
const validate = (fields) =>
  validateProposal(sign("proposal", edit(proposal, (p) => Object.assign(p, fields))), { keyring });

test("a proposal signed by Threads still cannot claim it ran, succeeded or needs no adoption", () => {
  validate({});
  refuses("proposal_status_forged", () => validate({ status: "executed" }));
  refuses("proposal_success_forged", () => validate({ result_claim: "success" }));
  refuses("proposal_adoption_required", () => validate({ requires_new_adoption: false }));
});
