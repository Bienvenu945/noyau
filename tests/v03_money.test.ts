import assert from "node:assert/strict";
import { test } from "node:test";
import { Money, ValidationError, deviseDecimales } from "../src/noyau/index.js";

test("Money : construction exacte selon les décimales ISO 4217", () => {
  const usd = Money.from("10.50", "usd");
  assert.equal(usd.devise, "USD");
  assert.equal(usd.decimales, 2);
  assert.equal(usd.minorUnits, 1050n);
  assert.equal(usd.montantString(), "10.50");
  assert.equal(usd.toString(), "10.50 USD");

  const xaf = Money.from("500", "XAF");
  assert.equal(xaf.decimales, 0);
  assert.equal(xaf.minorUnits, 500n);
  assert.equal(xaf.toString(), "500 XAF");

  const kwd = Money.from("1.250", "KWD");
  assert.equal(kwd.decimales, 3);
  assert.equal(kwd.minorUnits, 1250n);
  assert.equal(kwd.toString(), "1.250 KWD");

  const entier = Money.from(25, "EUR");
  assert.equal(entier.toString(), "25.00 EUR");

  const big = Money.from(100n, "CDF");
  assert.equal(big.toString(), "100.00 CDF");

  assert.equal(deviseDecimales("JPY"), 0);
  assert.equal(deviseDecimales("KWD"), 3);
  assert.equal(deviseDecimales("USD"), 2);
});

test("Money : refuse float, bool, NaN, Infinity et précision excessive", () => {
  assert.throws(() => Money.from(10.5, "USD"), ValidationError);
  assert.throws(() => Money.from(Number.NaN, "USD"), ValidationError);
  assert.throws(() => Money.from(Number.POSITIVE_INFINITY, "USD"), ValidationError);
  assert.throws(() => Money.from(Number.NEGATIVE_INFINITY, "USD"), ValidationError);
  assert.throws(() => Money.from(true as unknown as string, "USD"), ValidationError);
  assert.throws(() => Money.from("10.5", "XAF"), ValidationError);
  assert.throws(() => Money.from("10.123", "USD"), ValidationError);
  assert.throws(() => Money.from("10.1234", "KWD"), ValidationError);
  assert.throws(() => Money.from("abc", "USD"), ValidationError);
  assert.throws(() => Money.from("10", "US"), ValidationError);
});

test("Money : arithmétique, comparaison, immuabilité et erreur inter-devises", () => {
  const a = Money.from("100.25", "USD");
  const b = Money.from("49.75", "USD");
  const xof = Money.from("500", "XOF");

  assert.equal(a.plus(b).toString(), "150.00 USD");
  assert.equal(a.moins(b).toString(), "50.50 USD");
  assert.equal(b.moins(a).toString(), "-50.50 USD");
  assert.equal(b.moins(a).estNegatif(), true);
  assert.equal(b.moins(a).abs().toString(), "50.50 USD");
  assert.equal(Money.zero("USD").estZero(), true);
  assert.equal(a.comparer(b), 1);
  assert.equal(b.comparer(a), -1);
  assert.equal(a.equals(Money.from("100.25", "USD")), true);

  assert.throws(() => a.plus(xof), ValidationError);
  assert.throws(() => a.moins(xof), ValidationError);
  assert.throws(() => a.comparer(xof), ValidationError);
  assert.throws(() => a.equals(xof), ValidationError);

  assert.equal(Object.isFrozen(a), true);
});

test("Money : répartition exacte sans perte de centime", () => {
  const total = Money.from("10.00", "USD");
  const parts = total.repartir(3);
  assert.equal(parts.length, 3);
  assert.deepEqual(
    parts.map((p) => p.montantString()),
    ["3.34", "3.33", "3.33"],
  );
  const somme = parts.reduce((acc, p) => acc.plus(p), Money.zero("USD"));
  assert.equal(somme.equals(total), true);

  const pondere = Money.from("100", "XAF").repartir([1, 2]);
  assert.deepEqual(
    pondere.map((p) => p.montantString()),
    ["34", "66"],
  );
  assert.equal(pondere[0].plus(pondere[1]).toString(), "100 XAF");
});
