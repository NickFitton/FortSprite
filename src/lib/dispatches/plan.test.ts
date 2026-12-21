import assert from "node:assert/strict";
import test from "node:test";
import { catalog, plan } from "./plan";

test("each mission can be funded from a starter food supply", () => {
  for (const mission of catalog) {
    const result = plan([mission], [0, 0, 0, 210, 0]);
    assert.equal(result.blocked, false, mission.location);
    assert.equal(result.steps.at(-1)?.mission, mission);
    assert.ok(result.points.every((p) => p.stock.every((n) => n >= 0)));
    assert.equal(
      result.hour,
      result.steps.reduce((sum, s) => sum + s.mission.hours, 0),
    );
  }
});
test("empty stock blocks dispatches without inventing gains", () => {
  const result = plan([catalog[0]], [0, 0, 0, 0, 0]);
  assert.ok(result.blocked);
  assert.equal(result.steps.length, 0);
});
test("stock covers a goal without support and rewards arrive on return", () => {
  const mission = catalog.find((m) => m.reward[4] > 0);
  assert.ok(mission);
  const result = plan([mission], mission.cost);
  assert.equal(result.steps.length, 1);
  assert.deepEqual(result.points[1].stock, [0, 0, 0, 0, 0]);
  assert.deepEqual(result.points[2].gained, mission.reward);
});
