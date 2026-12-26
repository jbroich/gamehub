import { expect, test } from "vitest";
import { Orbit } from "./orbit";

test("the gaze eases back when the pointer leaves, regardless of frame rate", () => {
  const slow = new Orbit();
  const fast = new Orbit();
  for (const orbit of [slow, fast]) {
    orbit.look(1, -1);
    orbit.advance(0.5);
    orbit.look(0, 0);
    expect(orbit.gazeX).toBeGreaterThan(0.9);
  }
  slow.advance(0.08);
  for (let frame = 0; frame < 4; frame++) fast.advance(0.02);
  expect(slow.gazeX).toBeCloseTo(fast.gazeX);
  expect(slow.gazeY).toBeCloseTo(fast.gazeY);
  expect(slow.gazeX).toBeGreaterThan(0);
});

test("a full turn starts at the dragged orientation and returns to the front", () => {
  const orbit = new Orbit();
  orbit.rotate(0.8, 0.3);
  orbit.turnAround();
  orbit.advance(0);
  expect(orbit.yaw).toBeCloseTo(0.8);
  expect(orbit.pitch).toBeCloseTo(0.3);
  orbit.advance(0.66);
  expect(orbit.charge).toBeCloseTo(1);
  orbit.advance(0.7);
  expect(orbit.yaw).toBe(0);
  expect(orbit.pitch).toBe(0);
  expect(orbit.charge).toBe(0);
});

test("grabbing the robot cancels a turn and limits vertical tilt", () => {
  const orbit = new Orbit();
  orbit.turnAround();
  orbit.advance(0.4);
  orbit.rotate(-0.8, 2);
  orbit.advance(2);
  expect(orbit.yaw).toBeCloseTo(-0.8);
  expect(orbit.pitch).toBeLessThan(Math.PI / 4);
  expect(orbit.charge).toBe(0);
});

test("the gaze covers most of the distance during the first 100 ms", () => {
  const orbit = new Orbit();
  orbit.look(1, 0);
  orbit.advance(0.05);
  orbit.advance(0.05);
  expect(orbit.gazeX).toBeGreaterThan(0.8);
  expect(orbit.gazeX).toBeLessThan(1);
});
