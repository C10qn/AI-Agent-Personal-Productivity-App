# Firecrawl web summary response parser — 2026-10-16

## Symptom

The Agent could not return live GitHub trend results after a web-search choice was selected. It offered a fallback instead of sources and a briefing.

## Root cause

Firecrawl retrieval was successful. The failure occurred while summarizing its results with the OpenAI Responses REST API: `webSearch.ts` read only `output_text`, but some raw Responses payloads place assistant text in `output[].content[]` items of type `output_text`.

## Fix

- Added `extractOpenAiResponseText` in `backend/src/lib/webSearch.ts`.
- Applied it to both OpenAI web-search and Firecrawl-summary response handling.
- Added a regression test covering the raw message-content response shape.

## Evidence

An unrestricted live Firecrawl-to-OpenAI check returned six sources, six normalized results, and a non-empty 1,108-character summary for a GitHub trends query.

## Status

DONE
