import { hash, verify, type Algorithm } from "@node-rs/argon2";

// 2 === Algorithm.Argon2id (numeric literal avoids TS isolatedModules const-enum error)
const ARGON2ID_ALGORITHM = 2 as Algorithm;

const ARGON2_OPTIONS = {
  algorithm: ARGON2ID_ALGORITHM,
  memoryCost: 19456, // 19 MiB (OWASP minimum recommendation for Argon2id)
  timeCost: 2,
  parallelism: 1,
} as const;

let cachedDummyHash: string | null = null;

export async function hashPassword(plainPassword: string): Promise<string> {
  return hash(plainPassword, ARGON2_OPTIONS);
}

export async function verifyPassword(
  storedHash: string,
  plainPassword: string,
): Promise<boolean> {
  try {
    return await verify(storedHash, plainPassword, ARGON2_OPTIONS);
  } catch {
    return false;
  }
}

/**
 * Runs a real Argon2id verification against a dummy hash when an email does not exist,
 * minimizing timing differences between existing and non-existing accounts.
 */
export async function verifyDummyPassword(plainPassword: string): Promise<void> {
  if (!cachedDummyHash) {
    cachedDummyHash = await hash("dummy-timing-equalizer-value-do-not-use", ARGON2_OPTIONS);
  }
  await verifyPassword(cachedDummyHash, plainPassword);
}
