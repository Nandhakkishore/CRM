"use server";

import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { loginSchema } from "@/lib/validators/auth";

export interface LoginActionState {
  error?: string;
  email?: string;
}

export async function loginAction(
  _prevState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const emailRaw = String(formData.get("email") ?? "");
  const passwordRaw = String(formData.get("password") ?? "");

  const parsed = loginSchema.safeParse({
    email: emailRaw,
    password: passwordRaw,
  });

  if (!parsed.success) {
    return {
      email: emailRaw,
      error: "Invalid email or password.",
    };
  }

  try {
    await signIn("credentials", {
      email: parsed.data.email,
      password: parsed.data.password,
      redirectTo: "/dashboard",
    });
    return {};
  } catch (err) {
    if (err instanceof AuthError) {
      const code = (err as { code?: string }).code;
      if (code === "rate_limited") {
        return {
          email: emailRaw,
          error: "Too many failed login attempts. Please wait 15 minutes and try again.",
        };
      }
      return {
        email: emailRaw,
        error: "Invalid email or password.",
      };
    }
    // Re-throw Next.js redirect errors so successful login navigates to /dashboard
    throw err;
  }
}

export async function logoutAction(): Promise<void> {
  await signOut({ redirectTo: "/login" });
}
