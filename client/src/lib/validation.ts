const MAX_INPUT_LENGTH = 24;
const SUBJECT_CODE_REGEX = /^[A-Z0-9]{2,15}$/;
const UNSAFE_PATTERN_REGEX = /[\u0000-\u001F\u007F.*+?^${}()|[\]\\/<>;'"`~!]/;

/**
 * Validates subject code client-side using bounded length checks and an O(n) flat regex.
 */
export function validateSubjectCodeClient(
  rawInput: string
): { valid: true; value: string } | { valid: false; error: string } {
  if (rawInput.length > MAX_INPUT_LENGTH) {
    return {
      valid: false,
      error: `Subject code must be ${MAX_INPUT_LENGTH} characters or fewer.`,
    };
  }

  const trimmed = rawInput.trim();
  if (!trimmed) {
    return {
      valid: false,
      error: "Please enter a subject code (e.g. UCS303).",
    };
  }

  if (UNSAFE_PATTERN_REGEX.test(trimmed)) {
    return {
      valid: false,
      error: "Special characters are not allowed in subject codes.",
    };
  }

  const normalized = trimmed.toUpperCase();
  if (!SUBJECT_CODE_REGEX.test(normalized)) {
    return {
      valid: false,
      error: "Use 2–15 letters or numbers only (e.g. UCS303, UTA018, UMA010).",
    };
  }

  return { valid: true, value: normalized };
}

/**
 * Returns the configured backend base URL.
 */
export function getApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  return "http://localhost:4000";
}
