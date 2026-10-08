import { Router } from "express";
import { z } from "zod";

import { buildUpcomingOccurrenceDates } from "../lib/planOccurrences.js";
import { createSupabaseClient } from "../lib/supabase.js";
import { storeShortLivedConversation } from "./agentMessages.js";
import {
  type AuthenticatedRequest,
  requireAuthenticatedUser,
} from "../middleware/requireAuthenticatedUser.js";

const agentDateTimeSchema = z
  .string()
  .trim()
  .transform((value) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00+08:00` : value))
  .pipe(z.string().datetime({ offset: true }));

export const recurringPlanConfirmationSchema = z
  .object({
    confirmed: z.literal(true),
    draft: z.object({
      title: z.string().trim().min(1).max(120),
      description: z.string().trim().max(2_000).nullable().default(null),
      planType: z.enum(["payment", "activity"]),
      amount: z.number().positive().nullable(),
      currency: z.string().trim().length(3).toUpperCase().nullable(),
      frequency: z.enum(["daily", "weekly", "monthly", "yearly", "custom"]),
      startsAt: agentDateTimeSchema,
      endsAt: agentDateTimeSchema.nullable(),
      dueDay: z.number().int().min(1).max(31).nullable().default(null),
      reminderOffsets: z.array(z.number().int().nonnegative()).max(10).default([7, 1]),
      calendarSyncEnabled: z.boolean().nullable().default(false).transform((value) => value ?? false),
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

export const deferOccurrenceConfirmationSchema = z.object({
  confirmed: z.literal(true),
  occurrenceId: z.string().uuid(),
  deferDays: z.number().int().min(1).max(31),
});

export const oneTimeItemConfirmationSchema = z.object({
  confirmed: z.literal(true),
  draft: z.object({
    title: z.string().trim().min(1).max(120),
    itemType: z.enum(["task", "appointment", "payment"]),
    scheduledAt: agentDateTimeSchema,
    notes: z.string().trim().max(2_000).nullable().default(null),
    reminderOffsets: z.array(z.number().int().nonnegative()).max(10).default([0]),
  }),
});

export const savingsGoalConfirmationSchema = z.object({
  confirmed: z.literal(true),
  draft: z.object({
    title: z.string().trim().min(1).max(120),
    targetAmount: z.number().positive(),
    savedAmount: z.number().nonnegative().nullable().default(0).transform((value) => value ?? 0),
    currency: z.string().trim().length(3).toUpperCase(),
    monthlyContribution: z.number().positive().nullable().default(null),
    targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().default(null),
    description: z.string().trim().max(2_000).nullable().default(null),
    referenceUrl: z.string().trim().url().max(2_048).nullable().default(null),
  }),
});

agentConfirmationsRouter.post("/one-time-item", requireAuthenticatedUser, async (request, response) => {
  const parsed = oneTimeItemConfirmationSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ message: "The proposed one-time reminder is incomplete or invalid." });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  const { draft } = parsed.data;
  const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("one_time_items")
    .insert({
      user_id: authenticatedRequest.auth.userId,
      title: draft.title,
      item_type: draft.itemType,
      scheduled_at: draft.scheduledAt,
      notes: draft.notes,
      reminder_offsets: draft.reminderOffsets,
      calendar_sync_enabled: true,
    })
    .select()
    .single();

  if (error) {
    response.status(500).json({ message: "The one-time reminder could not be saved." });
    return;
  }

  try {
    await storeShortLivedConversation(authenticatedRequest.auth.accessToken, authenticatedRequest.auth.userId, [
      { role: "agent", content: `Saved your reminder for ${draft.title}.` },
    ]);
  } catch {
    // The saved item is the source of truth; history is only a convenience.
  }

  response.status(201).json({ item: data });
});

agentConfirmationsRouter.post("/savings-goal", requireAuthenticatedUser, async (request, response) => {
  const parsed = savingsGoalConfirmationSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ message: "The proposed savings goal is incomplete or invalid." });
    return;
  }

  const authenticatedRequest = request as AuthenticatedRequest;
  const { draft } = parsed.data;
  const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
    .from("savings_goals")
    .insert({
      user_id: authenticatedRequest.auth.userId,
      title: draft.title,
      target_amount: draft.targetAmount,
      saved_amount: draft.savedAmount,
      currency: draft.currency,
      monthly_contribution: draft.monthlyContribution,
      target_date: draft.targetDate,
      description: draft.description,
      reference_url: draft.referenceUrl,
      status: "active",
    })
    .select()
    .single();
  if (error) {
    response.status(500).json({ message: "The savings goal could not be saved." });
    return;
  }

  try {
    await storeShortLivedConversation(authenticatedRequest.auth.accessToken, authenticatedRequest.auth.userId, [
      { role: "agent", content: `Saved your savings goal for ${draft.title}.` },
    ]);
  } catch {
    // The goal itself is the source of truth; conversation history is optional.
  }

  response.status(201).json({ goal: data });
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
    deferredTo.setUTCDate(deferredTo.getUTCDate() + parsed.data.deferDays);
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

    try {
      const dayLabel = parsed.data.deferDays === 1 ? "tomorrow" : `in ${parsed.data.deferDays} days`;
      await storeShortLivedConversation(
        authenticatedRequest.auth.accessToken,
        authenticatedRequest.auth.userId,
        [{ role: "agent", content: `Done. I moved this occurrence to ${dayLabel}.` }],
      );
    } catch {
      // The occurrence has already been safely updated; conversation history
      // is helpful context but must not turn that successful action into an error.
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
    // startsAt is the recurring reminder/calendar day. dueDay is a payment
    // deadline reference and must not move the recurring schedule.
    const firstOccurrenceAt = draft.startsAt;
    const { data, error } = await createSupabaseClient(authenticatedRequest.auth.accessToken)
      .from("recurring_plans")
      .insert({
        user_id: authenticatedRequest.auth.userId,
        title: draft.title,
        description: draft.description,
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
        calendar_sync_enabled: true,
      })
      .select()
      .single();

    if (error) {
      console.error("Supabase could not save confirmed recurring plan.", {
        code: error.code,
        details: error.details,
        hint: error.hint,
        message: error.message,
      });
      const diagnostic = process.env.NODE_ENV === "production"
        ? ""
        : ` Database: ${error.message}`;
      response.status(500).json({
        message: `The confirmed recurring plan could not be saved.${diagnostic}`,
      });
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

    try {
      await storeShortLivedConversation(
        authenticatedRequest.auth.accessToken,
        authenticatedRequest.auth.userId,
        [{ role: "agent", content: "Your recurring plan has been saved." }],
      );
    } catch {
      // A saved plan must remain successful even if optional conversation
      // history is temporarily unavailable.
    }

    response.status(201).json({ plan: data, occurrenceCount: occurrenceDates.length });
  },
);
