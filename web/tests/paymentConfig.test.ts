import test from "node:test";
import assert from "node:assert/strict";
import {
  parsePaymentMethods,
  validatePaymentMethods,
  validate,
  emptyValues,
  type FormValues,
} from "../src/lib/tournamentValidation.ts";

const row = (over: Partial<Record<string, string>> = {}) => ({
  method: "bkash",
  number: "01711-223344",
  account_type: "personal",
  instructions: "",
  ...over,
});

test("parsePaymentMethods round-trips and survives garbage", () => {
  assert.deepEqual(parsePaymentMethods(""), []);
  assert.deepEqual(parsePaymentMethods("not json"), []);
  assert.deepEqual(parsePaymentMethods("{}"), []);
  const rows = [row(), row({ method: "nagad", number: "018" })];
  assert.deepEqual(parsePaymentMethods(JSON.stringify(rows)), rows);
});

test("validatePaymentMethods enforces the configured shape", () => {
  assert.equal(validatePaymentMethods(""), undefined);
  assert.equal(validatePaymentMethods(JSON.stringify([row()])), undefined);
  assert.equal(
    validatePaymentMethods(JSON.stringify([row(), row({ method: "", number: "", instructions: "" })])),
    undefined,
    "a fully empty row is ignored"
  );
  assert.match(validatePaymentMethods(JSON.stringify([row({ number: "" })])) ?? "", /number/i);
  assert.match(validatePaymentMethods(JSON.stringify([row({ method: "paypal" })])) ?? "", /method/i);
  assert.match(
    validatePaymentMethods(JSON.stringify(Array.from({ length: 6 }, () => row()))) ?? "",
    /at most 5/
  );
  assert.match(validatePaymentMethods("[]]") ?? "", /could not be read/);
});

test("paid tournaments need a fee; free tournaments store none", () => {
  const paid: FormValues = {
    ...emptyValues,
    paymentRequired: "paid",
    entryFee: "",
  };
  assert.ok(validate(paid).entryFee);
  const paidOk: FormValues = { ...emptyValues, paymentRequired: "paid", entryFee: "1000" };
  assert.equal(validate(paidOk).entryFee, undefined);
  const free: FormValues = { ...emptyValues, paymentRequired: "free", entryFee: "500" };
  // Free + stray fee is accepted by validation but cleared by the actions.
  assert.equal(validate(free).entryFee, undefined);
});

test("payment methods JSON is validated inside the full form", () => {
  const v: FormValues = {
    ...emptyValues,
    paymentRequired: "paid",
    entryFee: "500",
    paymentMethods: JSON.stringify([row({ number: "" })]),
  };
  assert.ok(validate(v).paymentMethods);
});
