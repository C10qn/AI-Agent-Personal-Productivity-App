// TypeScript resolves this fallback while Metro selects DateTimeField.native
// or DateTimeField.web at runtime for the appropriate platform.
export { DateTimeField } from "./DateTimeField.native";
