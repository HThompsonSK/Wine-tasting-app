import { cookies } from "next/headers";

const COOKIE_NAME = "maddie_host";

function expectedToken(): string {
  const password = process.env.HOST_PASSWORD ?? "maddie30";
  const secret = process.env.HOST_SECRET ?? password;
  return `host:${secret}:${password}`;
}

export async function isHostAuthenticated(): Promise<boolean> {
  const jar = await cookies();
  const value = jar.get(COOKIE_NAME)?.value;
  return Boolean(value && value === expectedToken());
}

export async function setHostSession(): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_NAME, expectedToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearHostSession(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE_NAME);
}

export function verifyHostPassword(password: string): boolean {
  const expected = process.env.HOST_PASSWORD ?? "maddie30";
  return password === expected;
}
