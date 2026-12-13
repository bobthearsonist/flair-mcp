import type { FlairApiClient } from "./flairApi.js";
import type { JsonApiResource } from "./flairTypes.js";

// Flair stores schedule-event days as a bitmask with Monday in bit 0 through Sunday in bit 6:
// weekdays are 31, weekends 96 and every day 127.
export const DAY_NAMES = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;
export type DayName = (typeof DAY_NAMES)[number];

export const daysToMask = (days: DayName[]) => {
  if (days.length === 0) throw new Error("days must name at least one day");
  return days.reduce((mask, day) => mask | (1 << DAY_NAMES.indexOf(day)), 0);
};

export const maskToDays = (mask: number): DayName[] => DAY_NAMES.filter((_, i) => (mask & (1 << i)) !== 0);

// Flair returns times as HH:MM:SS; accept HH:MM too.
export const normalizeTime = (value: string) => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/.exec(value.trim());
  if (!match) throw new Error(`Invalid time "${value}": use HH:MM or HH:MM:SS (24-hour)`);
  return `${match[1]}:${match[2]}:${match[3] ?? "00"}`;
};

const round2 = (value: number) => Math.round(value * 100) / 100;
export const fahrenheitToCelsius = (f: number) => round2(((f - 32) * 5) / 9);
const celsiusToFahrenheit = (c: number) => round2((c * 9) / 5 + 32);

export type ScheduleEventFields = {
  name?: string;
  start_time?: string;
  end_time?: string;
  days?: DayName[];
  set_point_c?: number;
  set_point_f?: number;
  mode?: string;
  priority?: number;
};

// Maps tool fields to Flair schedule-event attributes. Only these attributes can be written
// through the schedule tools.
export const toScheduleEventAttributes = (fields: ScheduleEventFields) => {
  if (typeof fields.set_point_c === "number" && typeof fields.set_point_f === "number") {
    throw new Error("Provide set_point_c or set_point_f, not both");
  }

  const attributes: Record<string, unknown> = {};
  if (typeof fields.name === "string") attributes.name = fields.name;
  if (typeof fields.start_time === "string") attributes["start-time"] = normalizeTime(fields.start_time);
  if (typeof fields.end_time === "string") attributes["end-time"] = normalizeTime(fields.end_time);
  if (fields.days) attributes["days-of-week"] = daysToMask(fields.days);
  if (typeof fields.set_point_c === "number") attributes["set-point-c"] = round2(fields.set_point_c);
  if (typeof fields.set_point_f === "number") attributes["set-point-c"] = fahrenheitToCelsius(fields.set_point_f);
  if (typeof fields.mode === "string") attributes["schedule-event-mode"] = fields.mode;
  if (typeof fields.priority === "number") attributes.priority = fields.priority;
  return attributes;
};

export const roomsRelationship = (roomIds: string[]) => ({
  rooms: { data: roomIds.map((id) => ({ type: "rooms", id })) }
});

export const summarizeScheduleEvent = (resource: JsonApiResource, roomNames?: string[]) => {
  const attrs = resource.attributes ?? {};
  const mask = typeof attrs["days-of-week"] === "number" ? (attrs["days-of-week"] as number) : undefined;
  const setPointC = typeof attrs["set-point-c"] === "number" ? (attrs["set-point-c"] as number) : undefined;
  return {
    id: resource.id,
    name: attrs.name,
    start_time: attrs["start-time"],
    end_time: attrs["end-time"],
    days: typeof mask === "number" ? maskToDays(mask) : undefined,
    days_of_week_mask: mask,
    set_point_c: setPointC,
    set_point_f: typeof setPointC === "number" ? celsiusToFahrenheit(setPointC) : undefined,
    mode: attrs["schedule-event-mode"],
    priority: attrs.priority,
    ...(roomNames ? { rooms: roomNames } : {})
  };
};

const summarizeSchedule = (resource: JsonApiResource, activeScheduleId?: string | null) => ({
  id: resource.id,
  name: resource.attributes?.name,
  heat_cool_mode: resource.attributes?.["schedule-heat-cool-mode"],
  active: typeof activeScheduleId === "string" ? resource.id === activeScheduleId : undefined
});

export async function listSchedules(api: FlairApiClient, structureId: string) {
  const structure = await api.getResource("structures", structureId);
  const activeId = (structure.data as JsonApiResource | undefined)?.attributes?.["active-schedule-id"] as
    | string
    | null
    | undefined;
  const schedules = await api.getRelatedResources("structures", structureId, "schedules");
  return {
    structure_id: structureId,
    active_schedule_id: activeId ?? null,
    schedules: schedules.data.map((s) => summarizeSchedule(s, activeId ?? null))
  };
}

export async function listScheduleEvents(api: FlairApiClient, scheduleId: string, includeRooms: boolean) {
  const events = await api.getRelatedResources("schedules", scheduleId, "schedule-events");
  const summaries = [];
  for (const event of events.data) {
    let roomNames: string[] | undefined;
    if (includeRooms) {
      const rooms = await api.getRelatedResources("schedule-events", event.id, "rooms");
      roomNames = rooms.data.map((r) => String(r.attributes?.name ?? r.id));
    }
    summaries.push(summarizeScheduleEvent(event, roomNames));
  }
  return { schedule_id: scheduleId, events: summaries };
}
