"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createAccount, endSession, findUserByEmail, startSession, verifyPassword } from "@/lib/auth";
import { DEMO_EMAIL, demoLoginEnabled } from "@/lib/demo";

export type FormState = { error?: string } | undefined;

const SignupSchema = z.object({
  name: z.string().trim().min(1, "Enter your name"),
  businessName: z.string().trim().min(1, "Enter your business name"),
  email: z.email("Enter a valid email").transform((e) => e.toLowerCase()),
  password: z.string().min(10, "Use at least 10 characters for your password"),
  currency: z.enum(["AED", "SAR", "USD", "EUR", "GBP"]),
});

export async function signup(_prev: FormState, form: FormData): Promise<FormState> {
  const parsed = SignupSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  if (await findUserByEmail(parsed.data.email))
    return { error: "An account with this email already exists. Log in instead." };
  const userId = await createAccount(parsed.data);
  await startSession(userId);
  redirect("/welcome");
}

export async function login(_prev: FormState, form: FormData): Promise<FormState> {
  const email = String(form.get("email") ?? "")
    .trim()
    .toLowerCase();
  const password = String(form.get("password") ?? "");
  const user = email ? await findUserByEmail(email) : null;
  // Same message either way so the form doesn't reveal which emails have accounts.
  if (!user || !(await verifyPassword(password, user.passwordHash))) return { error: "Email or password is wrong." };
  await startSession(user.id);
  redirect("/overview");
}

/** Logs straight into the shared demo account. Development only, see demoLoginEnabled. */
export async function openDemo(): Promise<FormState> {
  if (!demoLoginEnabled()) return { error: "The demo isn't available here." };
  const user = await findUserByEmail(DEMO_EMAIL);
  if (!user) return { error: "No demo account yet. Run npm run seed:demo, then try again." };
  await startSession(user.id);
  redirect("/overview");
}

export async function logout(): Promise<void> {
  await endSession();
  redirect("/login");
}
