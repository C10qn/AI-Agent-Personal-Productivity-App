# AI Agent Productivity client

This React Native/Expo workspace runs Today, Plan, Money, Agent, Profile, and temporary Coach advice chats on the web and compatible Android/iPhone devices.

Follow the root [installation and usage guide](../README.md) to configure Supabase, apply migrations, install workspace dependencies, and start the backend.

From this folder, run:

```powershell
npx.cmd expo start --web --port 8081
```

For Expo Go on a phone, use `npx.cmd expo start --lan`. Set `EXPO_PUBLIC_API_BASE_URL` in `.env` to the backend's reachable address: for example, `http://localhost:3000` for web on the same computer or `http://192.168.1.20:3000` on a phone. Replace the example Wi-Fi address and match the backend's configured port.

Device calendar features require a compatible phone and permission. Imported events are read-only in this app. Coach provides advice; Agent and manual forms perform supported saved actions.

Only public client configuration belongs here. OpenAI and Firecrawl secrets belong in `backend/.env`.
