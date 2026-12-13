import assert from "node:assert/strict";
import { test } from "node:test";
import {
  daysToMask,
  fahrenheitToCelsius,
  maskToDays,
  normalizeTime,
  roomsRelationship,
  summarizeScheduleEvent,
  toScheduleEventAttributes
} from "../src/schedules.js";

test("day bitmask matches Flair's encoding (Monday is bit 0)", () => {
  assert.equal(daysToMask(["mon", "tue", "wed", "thu", "fri"]), 31);
  assert.equal(daysToMask(["sat", "sun"]), 96);
  assert.equal(daysToMask(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]), 127);
  assert.deepEqual(maskToDays(96), ["sat", "sun"]);
  assert.deepEqual(maskToDays(daysToMask(["wed", "mon"])), ["mon", "wed"]);
  assert.throws(() => daysToMask([]));
});

test("times are normalized to HH:MM:SS and validated", () => {
  assert.equal(normalizeTime("07:30"), "07:30:00");
  assert.equal(normalizeTime("21:00:15"), "21:00:15");
  assert.throws(() => normalizeTime("24:00"));
  assert.throws(() => normalizeTime("9am"));
});

test("event fields map to Flair attributes, converting Fahrenheit", () => {
  assert.deepEqual(
    toScheduleEventAttributes({ start_time: "06:00", end_time: "18:00", days: ["sat", "sun"], set_point_f: 72 }),
    { "start-time": "06:00:00", "end-time": "18:00:00", "days-of-week": 96, "set-point-c": 22.22 }
  );
  assert.equal(fahrenheitToCelsius(70), 21.11);
  assert.deepEqual(toScheduleEventAttributes({ mode: "inactive", priority: 2 }), {
    "schedule-event-mode": "inactive",
    priority: 2
  });
  assert.throws(() => toScheduleEventAttributes({ set_point_c: 21, set_point_f: 70 }));
});

test("rooms relationship is a JSON:API to-many linkage", () => {
  assert.deepEqual(roomsRelationship(["a", "b"]), {
    rooms: { data: [{ type: "rooms", id: "a" }, { type: "rooms", id: "b" }] }
  });
});

test("event summaries expose day names and both temperature scales", () => {
  const summary = summarizeScheduleEvent(
    {
      id: "e1",
      type: "schedule-events",
      attributes: { "days-of-week": 31, "set-point-c": 21.12, "start-time": "09:00:00", "schedule-event-mode": "active" }
    },
    ["Main"]
  );
  assert.deepEqual(summary.days, ["mon", "tue", "wed", "thu", "fri"]);
  assert.equal(summary.set_point_f, 70.02);
  assert.deepEqual(summary.rooms, ["Main"]);
});
