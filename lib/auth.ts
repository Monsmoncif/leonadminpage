import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import connectDB from "@/lib/db";
import { User } from "@/models/User";

export const authOptions: NextAuthOptions = {
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const normalizedEmail = credentials.email.trim().toLowerCase();
        const rawHeaders: any = (req as any)?.headers;
        const reqHost = String(
          typeof rawHeaders?.get === "function"
            ? rawHeaders.get("host") || ""
            : rawHeaders?.host || ""
        ).toLowerCase();
        const nextAuthUrl = String(process.env.NEXTAUTH_URL || "").toLowerCase();
        const isStrictlyLocal =
          process.env.NODE_ENV !== "production" &&
          (reqHost.startsWith("localhost") ||
            reqHost.startsWith("127.0.0.1") ||
            nextAuthUrl.includes("localhost") ||
            nextAuthUrl.includes("127.0.0.1"));

        // Local-only Admin shortcut (never modifies DB passwords and strictly disabled in production)
        if (isStrictlyLocal && normalizedEmail === "admin@gmail.com" && credentials.password === "admin123") {
          try {
            await connectDB();
            const existingAdmin =
              (await User.findOne({ email: "admin@gmail.com" }).select("_id name email").lean()) ||
              (await User.findOne({ role: "admin" }).select("_id name email").lean());
            if (existingAdmin) {
              return {
                id: String((existingAdmin as any)._id),
                name: (existingAdmin as any).name || "Local Admin",
                email: "admin@gmail.com",
                role: "admin",
              };
            }
          } catch {
            // Allow local offline dev login when DB is unreachable
          }
          return {
            id: "000000000000000000000001",
            name: "Local Admin",
            email: "admin@gmail.com",
            role: "admin",
          };
        }

        try {
          await connectDB();
          let user = await User.findOne({ email: credentials.email }).select("+password");

          // --- AUTO-CREATE DEMO ACCOUNTS IF THEY DON'T EXIST ---
          if (!user && credentials.email === "admin@gmail.com" && credentials.password === "admin123") {
            const hashedPassword = await bcrypt.hash("admin123", 10);
            user = await User.create({
              name: "Admin User",
              email: "admin@gmail.com",
              password: hashedPassword,
              role: "admin",
              status: "active",
            });
          }

          if (!user && credentials.email === "driver@gmail.com" && credentials.password === "driver123") {
            const hashedPassword = await bcrypt.hash("driver123", 10);
            user = await User.create({
              name: "Driver User",
              email: "driver@gmail.com",
              password: hashedPassword,
              role: "driver",
              status: "active",
            });
          }
          // -----------------------------------------------------

          if (!user) {
            return null;
          }

          const isMatch = await bcrypt.compare(credentials.password, user.password as string);

          if (!isMatch) {
            return null;
          }

          if (user.status !== "active") {
            return null;
          }

          return {
            id: user._id.toString(),
            name: user.name,
            email: user.email,
            role: user.role,
          };
        } catch (error) {
          console.error("Auth Error:", error);
          return null;
        }
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = (user as any).role;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as any).id = token.id;
        (session.user as any).role = token.role;
      }
      return session;
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
  },
  session: {
    strategy: "jwt",
  },
  secret: process.env.NEXTAUTH_SECRET || "fallback_secret_for_demo_purposes_only",
};

