export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

const COMMON_WEAK_PASSWORDS = new Set([
  "123456789012",
  "1234567890123",
  "password1234",
  "password12345",
  "password123456",
  "qwerty123456",
  "qwertyuiop12",
  "letmein12345",
  "welcome12345",
  "admin1234567",
  "changeme1234",
  "iloveyou1234",
  "aaaaaaaaaaaa",
  "000000000000",
]);

export interface PasswordValidationResult {
  valid: boolean;
  error?: string;
}

export function validatePasswordPolicy(
  password: string,
  context?: { email?: string; name?: string },
): PasswordValidationResult {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      error: `Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`,
    };
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return {
      valid: false,
      error: `Password must be at most ${PASSWORD_MAX_LENGTH} characters long.`,
    };
  }

  const lower = password.toLowerCase();
  if (COMMON_WEAK_PASSWORDS.has(lower)) {
    return {
      valid: false,
      error: "This password is too common. Choose a more unique passphrase.",
    };
  }

  // Reject single repeated character passwords
  if (/^(.)\1+$/.test(password)) {
    return {
      valid: false,
      error: "Password cannot consist of a single repeated character.",
    };
  }

  if (context?.email) {
    const localPart = context.email.split("@")[0]?.toLowerCase() ?? "";
    if (localPart.length >= 4 && lower.includes(localPart)) {
      return {
        valid: false,
        error: "Password must not contain your email address.",
      };
    }
  }

  return { valid: true };
}
