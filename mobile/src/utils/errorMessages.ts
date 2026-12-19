/** Translate transport and legacy API errors without hiding useful validation. */
export function userErrorMessage(error: unknown, fallback = "We couldn’t complete that action. Please try again."): string {
  const recoveryFallback = /try|check|open|contact|sign in/i.test(fallback) ? fallback : `${fallback} Please try again. If it keeps happening, contact support.`;
  const message = typeof error === "string" ? error : error instanceof Error ? error.message : fallback;
  if (/(access|refresh) token|bearer|\bjwt\b/i.test(message)) return "Your sign-in session has ended. Please sign in again to continue.";
  if (/calendar permission/i.test(message)) return "Calendar access is turned off. Allow calendar access for Expo Go or this app in your phone’s Settings, then sync again.";
  if (/no writable.*calendar/i.test(message)) return "We couldn’t find a calendar you can add events to. Set up an editable calendar on your phone, then sync again.";
  if (/FetchRequestCanceledException|fetch request has been canceled|AbortError/i.test(message)) return "The connection was interrupted. Check whether your change was saved before trying again.";
  if (/failed to fetch|fetch failed|network request failed|networkerror/i.test(message)) return "We couldn’t connect to the server. Check your internet connection and try again.";
  if (/unexpected token|JSON|NativeResponse|stack trace|database|SQL|backend\/\.env|API.key|undefined is not|is not a function|cannot read propert|\btool .+not available/i.test(message)) return recoveryFallback;
  if (/\bID\b.*invalid|invalid.*\bID\b|not found|no longer available/i.test(message)) return "This item is no longer available. Reopen the page and select an existing item.";
  if (/incomplete or invalid|contains invalid data|update is invalid|input for .+ is invalid/i.test(message)) return "Some details are missing or incorrect. Check the fields and try again.";
  if (/filters are invalid/i.test(message)) return "These filters couldn’t be applied. Clear the filters and choose them again.";
  if (/could not be (loaded|found)|retrieval.*could not be completed/i.test(message)) return "We couldn’t load this information. Reopen the page to try again. If it keeps happening, contact support.";
  if (/could not be|couldn’t|cannot|failed|unavailable|not supported|must|require|invalid/i.test(message)
    && !/try|check|choose|enter|select|open|allow|sign in|contact|wait|use |before|after|instead|sync|review/i.test(message)) {
    return `${message.replace(/\.$/, "")}. Please try again. If it keeps happening, contact support.`;
  }
  return message || recoveryFallback;
}
