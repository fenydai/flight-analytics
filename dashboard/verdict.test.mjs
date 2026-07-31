// Run: node --test dashboard/verdict.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { computeVerdict, shortName } from "./verdict.js";

const hubs = { UA: ["ORD"], B6: ["JFK"] };
const atOwnHub = (code, ap) => (hubs[code] || []).includes(ap);
const c = (code, name, ot, avg, n) => ({ code, name, ot, avg, n });

test("only operator states the facts, no comparison", () => {
  const v = computeVerdict([c("HA","Hawaiian Airlines",97.3,-2.1,945)], "HNL", atOwnHub);
  assert.equal(v.lead, "Book Hawaiian.");
  assert.match(v.why, /only nonstop operator/);
});

test("under 1.5 points is called a tie", () => {
  const v = computeVerdict([c("DL","Delta",88.0,-3,600), c("AA","American",86.9,-1,500)], "LAX", atOwnHub);
  assert.match(v.why, /statistically a tie/);
});

test("punctual but thin flags the depth trade-off", () => {
  const v = computeVerdict([c("AS","Alaska",92.0,-5,60), c("WN","Southwest",85.0,1,400)], "SAN", atOwnHub);
  assert.match(v.why, /rebooking flexibility/);
});

test("clear winner cites rate, arrival, and depth", () => {
  const v = computeVerdict([c("DL","Delta",90.0,-4,500), c("F9","Frontier",80.0,6,300)], "MSP", atOwnHub);
  assert.match(v.why, /best on-time rate/);
});

test("visitor beating the home team gets the hub note", () => {
  const v = computeVerdict([c("NK","Spirit",84.0,0,300), c("UA","United",81.0,3,900)], "ORD", atOwnHub);
  assert.match(v.hubNote, /departing its own ORD hub/);
});

test("winning at your own hub is called out", () => {
  const v = computeVerdict([c("B6","JetBlue",86.0,-2,700), c("DL","Delta",83.0,1,650)], "JFK", atOwnHub);
  assert.match(v.hubNote, /despite departing its own JFK hub/);
});

test("shortName strips corporate suffixes", () => {
  assert.equal(shortName("Spirit Air Lines"), "Spirit");
});
