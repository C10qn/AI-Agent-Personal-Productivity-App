# AI-Assisted Personal Management Application

Short project name: `ai-personal-management`

This project is a chat-first mobile application that helps users manage personal expenses, schedules, reminders, and goals through an AI-assisted personal management agent.

## Project structure

- `mobile/`: React Native and Expo mobile application
- `backend/`: Node.js and Express API
- `shared/`: Shared TypeScript types and validation schemas
- `docs/`: Project proposal and architecture documentation

## Development principles

- Keep mobile interface code separate from backend business logic.
- Keep database and external service access inside backend services.
- Use shared TypeScript types for communication between the mobile app and backend.
- Store local secrets in `.env` files that are excluded from version control.
- The OpenAI API will be configured only in the later AI agent module.

## Initial setup

1. Install Node.js LTS and Git.
2. Copy `backend/.env.example` to `backend/.env`.
3. Copy `mobile/.env.example` to `mobile/.env`.
4. Install dependencies with `npm install` after the application modules are added.

The application features will be added module by module after their specifications are reviewed and approved.
