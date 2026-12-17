import { getServerSession } from "next-auth/next";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth";

export async function requireAdminSession() {
  const session = await getServerSession(authOptions);
  if (!session || !(session.user as any)) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }
  const role = String((session.user as any).role || "user");
  if (role === "driver") {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Forbidden: Drivers cannot access admin finance or toll records" },
        { status: 403 }
      ),
    };
  }
  return {
    ok: true as const,
    session,
    user: session.user as { id?: string; name?: string; email?: string; role?: string },
  };
}
