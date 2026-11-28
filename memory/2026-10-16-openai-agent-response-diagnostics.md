# OpenAI agent response diagnostics — 2026-10-16

## Symptom

The web Agent screen showed “The request could not be completed” after a user asked for today’s agenda. The composer also cleared the submitted text after failure.

## Confirmed causes

1. Node did not trust the Windows-installed HTTPS interception certificate and failed outbound OpenAI requests with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`.
2. The backend used raw `fetch` for the OpenAI Responses API but only read the SDK convenience field `output_text`; raw assistant text is contained in `output[].content` items of type `output_text`.
3. The function-call loop used `store: false` together with `previous_response_id`. OpenAI correctly rejected the continuation with `previous_response_not_found`, because a non-stored response cannot be resumed by ID.

## Fixes

- The backend launcher now starts Node with `--use-system-ca`.
- The orchestrator extracts raw Responses message text.
- The orchestrator carries prior function-call items and validated function-call outputs into the next request, while retaining `store: false`.
- Development-only error middleware logs the root error and returns its message to the local client; production remains generic.
- The mobile composer restores the submitted text when an agent request fails.

## Verification

- Backend launcher reached OpenAI over TLS (HTTP 401 without credentials is expected for the no-key connectivity check).
- `npm.cmd run typecheck` passed.
- A live minimal function-call continuation returned HTTP 200 using the stateless transcript approach.
- Full backend suite passed: 27 test files, 98 tests.

## Follow-up

Restart the backend after this change. If a new error occurs, the development terminal now provides the exact cause and request ID.
