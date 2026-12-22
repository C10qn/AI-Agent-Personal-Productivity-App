# Database Schema

This project uses Supabase PostgreSQL as the main cloud database. Supabase Auth manages user accounts, while the application tables store user-owned data for finance, schedule, goals, chat history, and AI action proposals.

## Design Principles

- Every user-owned table stores a `user_id`.
- Row Level Security is enabled so users can only access their own records.
- Supabase Auth stores passwords, so the application database does not store password data.
- A profile row is automatically created when a new Supabase Auth user is created.
- Goals are flexible enough for financial goals, habits, recurring payments, and long-term activities.
- AI-generated create, update, and delete actions are stored as proposals first and require user confirmation before being applied.

## Tables

### profiles

Stores extra user information connected to the Supabase Auth account.

| Attribute | Usage |
| --- | --- |
| `id` | Matches the Supabase Auth user ID. |
| `username` | Display name used inside the app. |
| `email` | User email copied from the auth account for easier display. |
| `about_me` | User-edited personal background (up to 4,000 characters); an empty string intentionally clears it. |
| `created_at` | Time when the profile was created. |
| `updated_at` | Time when the profile was last updated. |

### Profile personal context cleanup

If not already applied, apply `202612220001_add_profile_about_me.sql` first. Deploy the new backend and reload clients while the legacy columns still exist, then apply `202612220002_retire_legacy_profile_context.sql`. Old clients still sending legacy fields must update. Do not rerun the first migration after dropping the legacy columns.

The second migration archives the seven legacy study/location/occupation/age columns in `profile_context_archive`, fills About me only if it is null, and drops the columns in one transaction. Edited and intentionally empty About me text is preserved. Archived JSON can be read only by its owning authenticated user under row-level security; the app does not use the archive as Agent context. Keep it for recovery until the migration has been verified. If an unexpected database dependency exists, the migration fails without using `CASCADE`.

To verify in Supabase, confirm that the old columns are absent, every migrated profile has an archive row, and saved About me text is unchanged. Test profile editing, a finance setting, and an Agent personal-context question after deployment. Old migrations remain in version control for database setup history.

### expenses

Stores spending records for the finance module.

| Attribute | Usage |
| --- | --- |
| `id` | Unique expense record ID. |
| `user_id` | Owner of the expense record. |
| `title` | Short spending title. |
| `amount` | Money value spent. |
| `category` | Spending category such as food, transport, bills, or shopping. |
| `spent_at` | Date and time when the spending happened. |
| `notes` | Optional extra spending details. |
| `created_at` | Time when the record was created. |
| `updated_at` | Time when the record was last updated. |

### goals

Stores financial goals, schedule goals, habits, recurring payment targets, and other long-term activities.

| Attribute | Usage |
| --- | --- |
| `id` | Unique goal record ID. |
| `user_id` | Owner of the goal. |
| `title` | Goal name. |
| `description` | Optional details about the goal. |
| `goal_type` | Type of goal, such as finance, schedule, habit, payment, health, or general. |
| `target_value` | Target number, such as amount saved, sessions completed, or books read. |
| `current_value` | Current progress value. |
| `unit` | Meaning of the value, such as RM, sessions, books, or payments. |
| `target_date` | Optional deadline for the goal. |
| `frequency` | How often the activity happens: one time, daily, weekly, monthly, yearly, or custom. |
| `status` | Current goal state: active, paused, completed, or cancelled. |
| `created_at` | Time when the goal was created. |
| `updated_at` | Time when the goal was last updated. |

### schedule_items

Stores calendar events, tasks, and reminders. A schedule item can optionally link to a goal.

| Attribute | Usage |
| --- | --- |
| `id` | Unique schedule item ID. |
| `user_id` | Owner of the schedule item. |
| `goal_id` | Optional link to a related goal. |
| `title` | Event, task, or reminder title. |
| `description` | Optional details. |
| `start_at` | Start date and time. |
| `end_at` | Optional end date and time. |
| `reminder_at` | Optional reminder date and time. |
| `status` | Current schedule state: scheduled, completed, or cancelled. |
| `created_at` | Time when the item was created. |
| `updated_at` | Time when the item was last updated. |

### chat_messages

Stores conversation history between the user and the AI assistant.

| Attribute | Usage |
| --- | --- |
| `id` | Unique chat message ID. |
| `user_id` | Owner of the chat message. |
| `role` | Sender of the message: user, assistant, or system. |
| `content` | Text content of the chat message. |
| `created_at` | Time when the message was created. |

### ai_action_proposals

Stores AI-suggested data changes before they are confirmed by the user.

| Attribute | Usage |
| --- | --- |
| `id` | Unique proposal ID. |
| `user_id` | Owner of the proposal. |
| `action_type` | Proposed action: create, update, or delete. |
| `entity_type` | Target feature: expense, schedule item, goal, or profile. |
| `payload` | JSON data containing the proposed change. |
| `status` | Proposal state: pending, confirmed, cancelled, or expired. |
| `created_at` | Time when the AI created the proposal. |
| `confirmed_at` | Time when the user confirmed the proposal, if applicable. |

## Security

All application tables use Row Level Security. The main policy pattern is:

```sql
auth.uid() = user_id
```

For the `profiles` table, the profile ID matches the authentication user ID, so the policy uses:

```sql
auth.uid() = id
```

This prevents one user from reading or changing another user's records.

The `schedule_items.goal_id` relationship also checks the matching `user_id`, so a schedule item can only link to a goal owned by the same user.
