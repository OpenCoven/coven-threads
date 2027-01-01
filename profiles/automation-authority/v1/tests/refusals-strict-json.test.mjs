import assert from "node:assert/strict";
import { test } from "node:test";

import { strictParseJson } from "../validator.mjs";
import { refuses } from "./support/signing.mjs";

test("strict parsing refuses text that is not JSON", () => {
  assert.deepEqual(strictParseJson(' {"a": [1, "b", true, null]} '), { a: [1, "b", true, null] });
  const invalid = [
    ["input that is not text", 42],
    ["empty input", ""],
    ["a second value", "{} {}"],
    ["an unquoted key", "{a:1}"],
    ["a missing colon", '{"a";1}'],
    ["a missing object comma", '{"a":1;"b":2}'],
    ["a missing array comma", "[1;2]"],
    ["an unknown escape", '"\\x"'],
    ["a raw control character", '"a\nb"'],
    ["an unterminated string", '"abc'],
    ["a sign with no digits", "-"],
    ["a leading zero", "01"],
  ];
  for (const [label, text] of invalid) refuses("json_invalid", () => strictParseJson(text), label);
});

test("strict parsing refuses a byte-order mark and numbers that are not finite", () => {
  assert.deepEqual(strictParseJson("{}"), {});
  refuses("json_non_ijson", () => strictParseJson("\ufeff{}"));
  assert.equal(strictParseJson("1.5e3"), 1500);
  refuses("json_non_ijson", () => strictParseJson("1e309"));
  refuses("json_non_ijson", () => strictParseJson("-1e309"));
});
