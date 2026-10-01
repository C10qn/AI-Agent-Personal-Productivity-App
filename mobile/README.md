# Mobile test application

This Expo app tests the real agent flow: Supabase email/password sign-in, guided
agent questions with options, then explicit recurring-plan confirmation.

## Local configuration

Copy `.env.example` to `.env` and supply the Supabase URL, publishable key, and
the backend URL. On a physical phone, the backend URL must use your computer's
local network address, for example `http://192.168.1.20:3000`; `localhost` would
refer to the phone itself.

Do not add the OpenAI API key to this folder. It belongs only in `backend/.env`.
