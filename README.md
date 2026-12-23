# AI Agent Personal Productivity

A personal productivity app for managing daily activities, repeating routines, income, expenses, and savings goals. Manage records through forms or ask the AI Agent for help. The client runs in a browser and on Android/iPhone through Expo.

## Features

| Section | What it does |
| --- | --- |
| **Today** | Daily checklist, overdue tasks, routine progress, upcoming payment, and financial overview. Complete tasks or move overdue tasks to today. |
| **Plan** | Timed and all-day activities, repeating routines, pause/resume, and cancellation of one occurrence or a whole routine. |
| **Money** | Income and expenses, transaction filters, recurring payments, savings goals, and goal contributions. |
| **Agent** | Questions about saved data, supported record creation/updates, and current web research with source links. Deletions require confirmation. |
| **Coach** | Temporary advice chats from Today and Money. Coach cannot save changes; use Agent or a form for saved actions. |
| **Profile** | Separate Username and About me fields, plus currency, salary/payday, spending target, planning defaults, and calendar settings. |

About me lets users share studies, work, location, interests, and preferences. The Agent uses relevant context and asks for missing details. A home city does not establish the user's current location for nearby searches.

Scheduling and monthly finance calculations currently use Malaysia time. Currency is configurable, but the app does not automatically convert currencies. Configured monthly salary is recorded when its payday is reached; manually entered income is separate. Avoid recording the same salary twice.


## Requirements

- **Node.js 24 and npm.** Development has been verified with Node.js 24.16.0. The backend launcher uses Node's system certificate support.
- **Git** to obtain and maintain the source.
- A **Supabase project** for email/password authentication and database storage.
- An **OpenAI API key** for the main Agent and Coach.
- A **Firecrawl API key** for the default web-search flow. Firecrawl retrieves sources and OpenAI summarizes them.
- A browser for web testing, or a compatible **Expo Go** installation for phone testing.

An internet connection is required for authentication, saved records, and AI features. Provider API usage may incur charges. Older intake code also supports OpenRouter, but changing `AI_PROVIDER` alone does not switch the main Agent away from OpenAI.

## 1. Install dependencies

Open PowerShell in the project folder and install at the repository root. npm sets up the backend, mobile, and shared workspaces together.

```powershell
cd "C:\path\to\New project"
npm.cmd ci
```

Replace the example path with the folder where you downloaded or cloned the repository. The current project folder is named `New project`; the app's name is AI Agent Personal Productivity. On macOS/Linux, use `npm` and `npx` instead of `npm.cmd` and `npx.cmd`, and adapt PowerShell-specific commands and paths to your shell.

## 2. Set up Supabase

Enable email/password sign-in in your Supabase project. For a **new database**, run the SQL files in [supabase/migrations](supabase/migrations) in filename order, oldest first, using Supabase's SQL Editor or your migration tooling. These files define the tables, access policies, and database functions required by the app.

For an **existing database**, apply only migrations that have not been applied. The current Profile setup requires:

- `202612220001_add_profile_about_me.sql`: adds About me and copies existing personal details into it.
- `202612220002_retire_legacy_profile_context.sql`: archives the old values, preserves edited/cleared About me text, and drops the seven legacy columns.

The cleanup migration requires the About me migration first. Do not rerun the first migration after the old columns have been dropped. Follow the upgrade order in [Database schema](docs/database-schema.md) when updating an existing installation, including updating the backend and clients.

Keep migration history in version control. Do not replace it with manual column deletions.

## 3. Configure the environment

From the project root, create local configuration files **only if they do not already exist**. Otherwise edit the existing files to preserve your settings.

```powershell
if (-not (Test-Path backend/.env)) { Copy-Item backend/.env.example backend/.env }
if (-not (Test-Path mobile/.env)) { Copy-Item mobile/.env.example mobile/.env }
```

### Backend: backend/.env

```dotenv
PORT=3000
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
AI_PROVIDER=openai
AI_AGENT_DEMO_MODE=false
OPENAI_API_KEY=YOUR_OPENAI_API_KEY
OPENAI_MODEL=YOUR_RESPONSES_API_MODEL
OPENAI_WEB_SUMMARY_MODEL=YOUR_RESPONSES_API_MODEL
WEB_SEARCH_PROVIDER=firecrawl
FIRECRAWL_API_KEY=YOUR_FIRECRAWL_API_KEY
CALENDAR_SYNC_WINDOW_DAYS=30
```

Replace every `YOUR_...` placeholder with your own project or provider value. Set `OPENAI_MODEL` to a model available to your API account that supports the Responses API and function calling; `OPENAI_WEB_SUMMARY_MODEL` can use the same model. The model values in `.env.example` are editable examples, not a guarantee of access for every account.

The backend expects a Supabase anon key and forwards each signed-in user's access token so database access policies apply. Do not substitute a service-role key.

### Client: mobile/.env

For web testing on the same computer:

```dotenv
EXPO_PUBLIC_API_BASE_URL=http://localhost:3000
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
EXPO_PUBLIC_AGENT_DEMO_MODE=false
```

Both files must refer to the same Supabase project. Only public client configuration belongs in `mobile/.env`. Keep OpenAI, Firecrawl, and administrative credentials on the server and out of source control.

This guide uses port **3000**, matching the templates. If you use **3001** or another port, change the client URL and health-check URLs to match. Restart the backend and Expo after changing their environment settings.

## 4. Start the web app

Keep two terminals open, starting from the project root.

**Terminal 1 — backend:**

```powershell
cd backend
npm.cmd run dev
```

Check [API health](http://localhost:3000/api/v1/health), then [database health](http://localhost:3000/api/v1/health/database). The first endpoint alone does not verify database access.

**Terminal 2 — Expo web:**

```powershell
cd mobile
npx.cmd expo start --web --port 8081
```

Open [the app](http://localhost:8081). Create an account, confirm your email if your Supabase settings require it, then sign in. Fill in Profile and create an activity or transaction to verify that records save.

## 5. Start on a phone

Connect the phone and computer to the same Wi-Fi network. Run `ipconfig` and find the computer's active Wi-Fi IPv4 address. Update `mobile/.env`:

```dotenv
EXPO_PUBLIC_API_BASE_URL=http://192.168.1.20:3000
```

Replace the example address with your computer's actual address and match the backend port. **localhost on a phone refers to the phone itself.**

Keep the backend running. If Expo is already running from the web instructions, stop that Expo process with `Ctrl+C` first. From `mobile/`, start Expo and scan its QR code with Expo Go:

```powershell
npx.cmd expo start --lan
```

Allow Node.js/backend access through Windows Firewall on your private network if needed. A guest network may prevent devices from communicating. After changing Wi-Fi, check the computer's address and update the client configuration again.

For different networks, use a reachable hosted backend or an appropriately configured backend tunnel. An Expo tunnel exposes the Expo development server; it does not automatically expose this API. These instructions run a development setup, not a production deployment.

### Native calendar

Enable **Profile → Sync upcoming events** and grant calendar permission. Sync runs when the mobile app opens or returns to the foreground, or when you choose **Sync now**. It does not continuously run while the app is closed.

Eligible app activities can be written to an editable phone calendar. Imported external events are **read-only** in the app: change them in the original calendar, then sync again. The native import currently covers a 30-day window.

Calendar permissions, native event writes, and phone alarms need testing on a compatible physical device. The browser cannot access a native phone calendar.

## Troubleshooting

| Problem | What to do |
| --- | --- |
| Phone fails while web works | Check the computer's current Wi-Fi address, backend port, firewall, and network. Open the API health URL in the phone's browser to check access. |
| Old settings after changing .env | Stop Expo and run `npx.cmd expo start -c --lan` from `mobile/`. Reopen the app. Restart the backend for server configuration changes. |
| Sign-in session has ended | Sign in again if automatic recovery fails. Check that both configuration files use the same Supabase project. |
| Profile or other data cannot load | Check database health and required migrations. Restart the updated backend and reload clients. |
| Agent or search unavailable | Check backend keys, provider access/credits, internet connection, and terminal logs. After a timeout, check whether a requested change was saved before submitting it again. |
| Calendar access denied | Allow calendar access for Expo Go or the installed app in phone Settings, ensure an editable calendar exists, then choose Sync now. |
| Editor rejects Expo's module setting | In VS Code, choose **TypeScript: Select TypeScript Version → Use Workspace Version**. The repository setting points to the mobile workspace's installed compiler. |

## Development checks

From the project root:

```powershell
npm.cmd run typecheck
```

From `backend/`:

```powershell
npm.cmd test
npm.cmd run check:database
npm.cmd run build
```

The database check needs valid local configuration and network access. After building, `npm.cmd start` runs the compiled backend. Unit tests and typechecks do not replace phone calendar tests or live checks of OpenAI and Firecrawl.

## Project structure

- `mobile/` — React Native/Expo client, including web and native calendar implementations.
- `backend/` — Express API, authentication, Agent tools, and business logic.
- `shared/` — Shared TypeScript models.
- `supabase/migrations/` — Ordered database changes and access policies.
- `docs/` — [Agent architecture](docs/agent-architecture.md), [database documentation](docs/database-schema.md), and [recorded test results](docs/chapter4-test-results.md).
- `memory/` — Development notes about previous decisions and fixes.

Keep personal reports, document extracts, and generated diagrams outside the app repository. Local `.env` files are ignored by Git.
