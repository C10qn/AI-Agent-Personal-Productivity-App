# AI-Assisted Personal Management Application

Short project name: `ai-personal-management`

This project is a chat-first mobile application that helps users manage personal expenses, schedules, reminders, and goals through an AI-assisted personal management agent.

## Project structure

- `mobile/`: React Native and Expo mobile application
- `backend/`: Node.js and Express API
- `shared/`: Shared TypeScript types and validation schemas
- `supabase/migrations/`: Database schema, access policies, and database functions
- `docs/`: Database, architecture, and testing documentation
- `memory/`: Development notes about previous fixes

## Development principles

- Keep mobile interface code separate from backend business logic.
- Keep database and external service access inside backend services.
- Use shared TypeScript types for communication between the mobile app and backend.
- Store local secrets in `.env` files that are excluded from version control.
- Keep report drafts, document extracts, and exported diagrams outside the application repository.

## Initial setup

1. Install Node.js LTS and Git.
2. Copy `backend/.env.example` to `backend/.env`.
3. Copy `mobile/.env.example` to `mobile/.env`.
4. Install dependencies with `npm install`.

## Run and verify

Start the backend with `npm run dev` from `backend/`, and Expo with `npx expo start` from `mobile/`. For phone testing, set the mobile API address to a reachable backend address; `localhost` on a phone refers to the phone itself.

Run `npm run typecheck` at the project root and `npm test` from `backend/`.

## Database migrations

Keep `supabase/migrations/` in version control. These ordered SQL files define tables, access policies, and functions called by the backend. Apply them in filename order when setting up a new database. Removing the local files does not delete an existing hosted database, but prevents reproducing its schema and makes future updates harder to manage. Do not delete or rewrite applied migrations; add a new migration for subsequent schema changes.
