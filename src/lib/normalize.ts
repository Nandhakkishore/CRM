const FREE_EMAIL_DOMAINS = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "yahoo.in",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "icloud.com",
  "proton.me",
  "protonmail.com",
  "rediffmail.com",
  "zoho.com",
  "aol.com",
]);

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 0) return "";
  // Normalize Indian numbers entered with +91 / 91 or leading 0 to 10-digit canonical form
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith("0")) {
    return digits.slice(1);
  }
  return digits;
}

export function normalizeCompanyName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

export function computeFullName(firstName: string, lastName?: string | null): string {
  const first = firstName.trim();
  const last = (lastName ?? "").trim();
  return last ? `${first} ${last}` : first;
}

export function extractBusinessDomain(input?: string | null): string | null {
  if (!input) return null;
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return null;

  let host: string | null = null;
  if (trimmed.includes("@")) {
    const parts = trimmed.split("@");
    host = parts.length === 2 ? (parts[1] ?? null) : null;
  } else {
    try {
      const url = trimmed.startsWith("http://") || trimmed.startsWith("https://")
        ? new URL(trimmed)
        : new URL(`https://${trimmed}`);
      host = url.hostname.toLowerCase();
    } catch {
      return null;
    }
  }

  if (!host) return null;
  if (host.startsWith("www.")) host = host.slice(4);
  if (!host.includes(".") || FREE_EMAIL_DOMAINS.has(host)) return null;
  return host;
}
