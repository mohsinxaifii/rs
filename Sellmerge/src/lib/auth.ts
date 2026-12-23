import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { cache } from "react";
import { and, asc, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { sessionKey } from "./secrets";

const SESSION_COOKIE = "sm_session";
const BUSINESS_COOKIE = "sm_business";
const SESSION_DAYS = 14;
export const TRIAL_DAYS = 14;

export type Role = "owner" | "admin" | "member" | "viewer";

export type Ctx = {
  user: { id: string; email: string; name: string };
  org: { id: string; name: string; plan: string; trialEndsAt: Date };
  role: Role;
  business: { id: string; name: string; currency: string; timezone: string };
  businesses: { id: string; name: string }[];
};

export const hashPassword = (password: string) => bcrypt.hash(password, 12);
export const verifyPassword = (password: string, hash: string) => bcrypt.compare(password, hash);

const cookieOpts = (maxAge: number) => ({
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge,
});

export async function startSession(userId: string): Promise<void> {
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_DAYS}d`)
    .sign(sessionKey());
  (await cookies()).set(SESSION_COOKIE, token, cookieOpts(SESSION_DAYS * 86400));
}

export async function endSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  jar.delete(BUSINESS_COOKIE);
}

export async function selectBusiness(businessId: string): Promise<void> {
  (await cookies()).set(BUSINESS_COOKIE, businessId, cookieOpts(365 * 86400));
}

async function sessionUserId(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, sessionKey());
    return typeof payload.uid === "string" ? payload.uid : null;
  } catch {
    return null;
  }
}

/**
 * The signed-in user, their organization and the business they are working in.
 * Null when signed out. Deduplicated per request.
 */
export const getCtx = cache(async (): Promise<Ctx | null> => {
  const userId = await sessionUserId();
  if (!userId) return null;

  const [row] = await db
    .select({ user: schema.users, membership: schema.memberships, org: schema.organizations })
    .from(schema.users)
    .innerJoin(schema.memberships, eq(schema.memberships.userId, schema.users.id))
    .innerJoin(schema.organizations, eq(schema.organizations.id, schema.memberships.orgId))
    .where(eq(schema.users.id, userId))
    .orderBy(asc(schema.memberships.createdAt))
    .limit(1);
  if (!row) return null;

  const businesses = await db
    .select()
    .from(schema.businesses)
    .where(eq(schema.businesses.orgId, row.org.id))
    .orderBy(asc(schema.businesses.createdAt));
  if (businesses.length === 0) return null;

  const wanted = (await cookies()).get(BUSINESS_COOKIE)?.value;
  const business = businesses.find((b) => b.id === wanted) ?? businesses[0];

  return {
    user: { id: row.user.id, email: row.user.email, name: row.user.name },
    org: { id: row.org.id, name: row.org.name, plan: row.org.plan, trialEndsAt: row.org.trialEndsAt },
    role: row.membership.role as Role,
    business: {
      id: business.id,
      name: business.name,
      currency: business.currency,
      timezone: business.timezone,
    },
    businesses: businesses.map((b) => ({ id: b.id, name: b.name })),
  };
});

/** For pages and server actions: the context, or a redirect to /login. */
export async function requireCtx(): Promise<Ctx> {
  const ctx = await getCtx();
  if (!ctx) redirect("/login");
  return ctx;
}

/** For route handlers: the context, or a 401 response to return. */
export async function ctxOr401(): Promise<Ctx | Response> {
  return (await getCtx()) ?? Response.json({ error: "Not signed in" }, { status: 401 });
}

export function canEdit(role: Role): boolean {
  return role !== "viewer";
}

/** Creates the user, their organization, first business and default rules. */
export async function createAccount(input: {
  name: string;
  email: string;
  password: string;
  businessName: string;
  currency: string;
}): Promise<string> {
  const passwordHash = await hashPassword(input.password);
  return db.transaction(async (tx) => {
    const [user] = await tx
      .insert(schema.users)
      .values({ name: input.name, email: input.email, passwordHash })
      .returning({ id: schema.users.id });
    const [org] = await tx
      .insert(schema.organizations)
      .values({
        name: input.businessName,
        plan: "trial",
        trialEndsAt: new Date(Date.now() + TRIAL_DAYS * 86400_000),
      })
      .returning({ id: schema.organizations.id });
    await tx.insert(schema.memberships).values({ orgId: org.id, userId: user.id, role: "owner" });
    const [business] = await tx
      .insert(schema.businesses)
      .values({ orgId: org.id, name: input.businessName, currency: input.currency })
      .returning({ id: schema.businesses.id });
    await tx.insert(schema.businessRules).values({ businessId: business.id });
    await tx.insert(schema.auditLog).values({
      orgId: org.id,
      businessId: business.id,
      actorType: "user",
      actorUserId: user.id,
      event: "account.created",
      detail: { email: input.email },
    });
    return user.id;
  });
}

export async function findUserByEmail(email: string) {
  const [u] = await db.select().from(schema.users).where(eq(schema.users.email, email)).limit(1);
  return u ?? null;
}

/** Throws unless the business belongs to the context's organization. */
export async function assertBusinessInOrg(ctx: Ctx, businessId: string): Promise<void> {
  const [b] = await db
    .select({ id: schema.businesses.id })
    .from(schema.businesses)
    .where(and(eq(schema.businesses.id, businessId), eq(schema.businesses.orgId, ctx.org.id)))
    .limit(1);
  if (!b) throw new Error("Business not found");
}
