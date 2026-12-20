import assert from "node:assert/strict";
import { test } from "node:test";
import { noyau } from "../src/noyau/index.js";

test("import paquet noyau", () => {
  assert.equal(noyau.name, "noyau");
});
