import { SignJWT } from "jose";
import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";

const nextAuthSecret = process.env.NEXTAUTH_SECRET;
const googleClientId = process.env.GOOGLE_CLIENT_ID;
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;

if (!nextAuthSecret) {
  throw new Error("Missing NEXTAUTH_SECRET environment variable");
}

if (!googleClientId || !googleClientSecret) {
  throw new Error("Missing Google OAuth environment variables");
}

const signingKey = new TextEncoder().encode(nextAuthSecret);

async function buildBackendToken(payload: {
  email: string;
  name?: string | null;
  picture?: string | null;
}): Promise<string> {
  return new SignJWT({
    email: payload.email,
    name: payload.name ?? null,
    picture: payload.picture ?? null,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(signingKey);
}

export const authOptions: NextAuthOptions = {
  secret: nextAuthSecret,
  session: {
    strategy: "jwt",
  },
  pages: {
    signIn: "/login",
  },
  providers: [
    GoogleProvider({
      clientId: googleClientId,
      clientSecret: googleClientSecret,
      allowDangerousEmailAccountLinking: true,
    }),
  ],
  callbacks: {
    async jwt({ token, profile }) {
      const profileEmail = typeof profile?.email === "string" ? profile.email : undefined;
      const profileName = typeof profile?.name === "string" ? profile.name : undefined;
      const profilePicture =
        typeof (profile as { picture?: unknown } | undefined)?.picture === "string"
          ? ((profile as { picture?: string }).picture ?? undefined)
          : undefined;

      if (profileEmail) {
        token.email = profileEmail;
      }
      if (profileName) {
        token.name = profileName;
      }
      if (profilePicture) {
        token.picture = profilePicture;
      }

      const tokenEmail = typeof token.email === "string" ? token.email : "";
      if (tokenEmail) {
        token.backendToken = await buildBackendToken({
          email: tokenEmail,
          name: typeof token.name === "string" ? token.name : null,
          picture: typeof token.picture === "string" ? token.picture : null,
        });
      }

      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        if (typeof token.name === "string") {
          session.user.name = token.name;
        }
        if (typeof token.email === "string") {
          session.user.email = token.email;
        }
        if (typeof token.picture === "string") {
          session.user.image = token.picture;
        }
      }

      session.backendToken =
        typeof token.backendToken === "string" ? token.backendToken : undefined;

      return session;
    },
  },
};
