import { describe, expect, it } from "vitest";

import { buildUpcomingOccurrenceDates } from "./planOccurrences.js";

describe("buildUpcomingOccurrenceDates", () => {
  it("builds monthly occurrences through a plan end date", () => {
    const dates = buildUpcomingOccurrenceDates(
      {
        startsAt: "2026-10-01T00:00:00.000Z",
        endsAt: "2026-12-01T00:00:00.000Z",
        frequency: "monthly",
        intervalCount: 1,
      },
      new Date("2026-09-30T00:00:00.000Z"),
    );

    expect(dates).toEqual([
      "2026-10-01T00:00:00.000Z",
      "2026-11-01T00:00:00.000Z",
      "2026-12-01T00:00:00.000Z",
    ]);
  });

  it("keeps a monthly plan on the final valid day when a month is shorter", () => {
    const dates = buildUpcomingOccurrenceDates(
      {
        startsAt: "2027-01-31T09:00:00.000Z",
        endsAt: "2027-03-31T09:00:00.000Z",
        frequency: "monthly",
        intervalCount: 1,
      },
      new Date("2027-01-01T00:00:00.000Z"),
    );

    expect(dates).toEqual([
      "2027-01-31T09:00:00.000Z",
      "2027-02-28T09:00:00.000Z",
      "2027-03-31T09:00:00.000Z",
    ]);
  });

  it("does not materialize custom schedules until a custom rule is defined", () => {
    expect(
      buildUpcomingOccurrenceDates(
        {
          startsAt: "2026-10-01T00:00:00.000Z",
          endsAt: null,
          frequency: "custom",
          intervalCount: 1,
        },
        new Date("2026-09-30T00:00:00.000Z"),
      ),
    ).toEqual([]);
  });
});
