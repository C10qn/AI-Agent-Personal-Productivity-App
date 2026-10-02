import { Router } from "express";
import { z } from "zod";

import { buildUpcomingOccurrenceDates } from "../lib/planOccurrences.js";
import { createSupabaseClient } from "../lib/supabase.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";

const agentDateTimeSchema = z
  .string()
  .trim()
  .transform((value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00+08:00` : value))
  .pipe(z.string().datetime({ offset: true }));

export function firstOccurrenceForDueDay(
  startsAt: string,
  frequency: "daily" | "weekly" | "monthly" | "yearly" | "custom",
  dueDay: number | null,
) {
  if (!dueDay || (frequency !== "monthly" && frequency !== "yearly")) {
    return startsAt;
  }

  const dateParts = startsAt.match(/^(\d{4})-(\d{2})-\d{2}T(\d{2}:\d{2}:\d{2})([+-]\d{2}:\d{2}|Z)$/);
  if (!dateParts) return startsAt;

  const [, year, month, time, offset] = dateParts;
  const buildCandidate = (candidateYear: number, candidateMonth: number) => {
    const lastDay = new Date(Date.UTC(candidateYear, candidateMonth, 0)).getUTCDate();
    const day = String(Math.min(dueDay, lastDay)).padStart(2, "0");
    return new Date(`${candidateYear}-${String(candidateMonth).padStart(2, "0")}-${day}T${time}${offset}`);
  };

  const source = new Date(startsAt);
  let candidateYear = Number(year);
  let candidateMonth = Number(month);
  let candidate = buildCandidate(candidateYear, candidateMonth);

  if (candidate < source) {
    if (frequency === "yearly") {
      candidateYear += 1;
    } else {
      candidateMonth += 1;
      if (candidateMonth === 13) {
        candidateMonth = 1;
        candidateYear += 1;
      }
    }
    candidate = buildCandidate(candidateYear, candidateMonth);
  }

  return candidate.toISOString();
}

export const recurringPlanConfirmationSchema = z
  .object({
    confirmed: z.literal(true),
    draft: z.object({
      title: z.string().trim().min(1).max(120),
      planType: z.enum(["payment", "activity"]),
      amount: z.number().positive().nullable(),
      currency: z.string().trim().length(3).toUpperCase().nullable(),
      frequency: z.enum(["daily", "weekly", "monthly", "yearly", "custom"]),
      startsAt: agentDateTimeSchema,
      endsAt: agentDateTimeSchema.nullable(),
      dueDay: z.number().int().min(1).max(31).nullable().default(null),
      reminderOffsets: z.array(z.number().int().nonnegative()).max(10).default([7, 1]),
      calendarSyncEnabled: z.boolean().nullable().default(false),
    }),
  })
  .superRefine(({ draft }, context) => {
    if (draft.planType === "payment" && (!draft.amount || !draft.currency)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "A payment requires both an amount and a three-letter currency.",
        path: ["draft", "amount"],
      });
    }

    if (draft.endsAt && new Date(draft.endsAt) < new Date(draft.startsAt)) {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "The end date must be on or after the start date.",
        path: ["draft", "endsAt"],
      });
    }
  });

export const agentConfirmationsRouter = Router();

const deferOccurrenceConfirmationSchema = z.object({
  confirmed: z.literal(true),
  occurrenceId: z.string().uuid(),
});

agentConfirmationsRouter.post(
  "/defer-occurrence",
  requireAuthenticatedUser,
  async (request, response) => {
    const parsed = deferOccurrenceConfirmationSchema.safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({ message: "The occurrence deferral confirmation is invalid." });
      return;
    }

    const authenticatedRequest = request as AuthenticatedRequest;
    const { data: occurrence, error: occurrenceError } = await createSupabaseClient(
      authenticatedRequest.auth.accessToken,
    )
      .from("plan_occurrences")
      .select("id, effective_for, status")
      .eq("id", parsed.data.occurrenceId)
      .eq("user_id", authenticatedRequest.auth.userId)
      .in("status", ["scheduled", "due"])
      .maybeSingle();

    if (occurrenceError) {
      response.status(500).json({ message: "The occurrence could not be loaded." });
      return;
    }
    if (!occurrence) {
      response.status(404).json({ message: "The occurrence is no longer available to defer." });
      return;
    }

    const deferredTo = new Date(occurrence.effective_for);
    deferredTo.setUTCDate(deferredTo.getUTCDate() + 1);
    const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
      .from("plan_occurrences")
      .update({ status: "deferred", effective_for: deferredTo.toISOString() })
      .eq("id", occurrence.id)
      .eq("user_id", authenticatedRequest.auth.userId)
      .select()
      .single();

    if (error) {
      response.status(500).json({ message: "The occurrence could not be deferred." });
      return;
    }

    response.json({ occurrence: data });
  },
);

agentConfirmationsRouter.post(
  "/recurring-plan",
  requireAuthenticatedUser,
  async (request, response) => {
    const parsed = recurringPlanConfirmationSchema.safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({
        message: "The proposed recurring plan is incomplete or invalid.",
        issues: parsed.error.flatten(),
      });
      return;
    }

    const authenticatedRequest = request as AuthenticatedRequest;
    const { draft } = parsed.data;
    const firstOccurrenceAt = firstOccurrenceForDueDay(
      draft.startsAt,
      draft.frequency,
      draft.dueDay,
    );
    const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
      .from("recurring_plans")
      .insert({
        user_id: authenticatedRequest.auth.userId,
        title: draft.title,
        plan_type: draft.planType,
        amount: draft.amount,
        currency: draft.currency,
        frequency: draft.frequency,
        interval_count: 1,
        starts_at: firstOccurrenceAt,
        ends_at: draft.endsAt,
        due_day: draft.dueDay,
        timezone: "Asia/Kuala_Lumpur",
        reminder_offsets: draft.reminderOffsets,
        calendar_sync_enabled: draft.calendarSyncEnabled,
      })
      .select()
      .single();

    if (error) {
      response.status(500).json({ message: "The confirmed recurring plan could not be saved." });
      return;
    }

    const occurrenceDates = buildUpcomingOccurrenceDates({
      startsAt: firstOccurrenceAt,
      endsAt: draft.endsAt,
      frequency: draft.frequency,
      intervalCount: 1,
    });

    if (occurrenceDates.length > 0) {
      const { error: occurrencesError } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
        .from("plan_occurrences")
        .insert(
          occurrenceDates.map((scheduledFor) => ({
            plan_id: data.id,
            user_id: authenticatedRequest.auth.userId,
            scheduled_for: scheduledFor,
            effective_for: scheduledFor,
            status: "scheduled",
          })),
        );

      if (occurrencesError) {
        response.status(500).json({
          message: "The recurring plan was saved, but its upcoming occurrences could not be created.",
        });
        return;
      }
    }

    response.status(201).json({ plan: data, occurrenceCount: occurrenceDates.length });
  },
);
