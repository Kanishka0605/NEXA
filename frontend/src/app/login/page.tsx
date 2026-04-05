"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

import { loadUserFromStorage, saveUserToStorage } from "@/lib/user";

function buildUserId(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned ? `user-${cleaned}` : "demo-user";
}

export default function LoginPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  useEffect(() => {
    const user = loadUserFromStorage();
    setName(user.name === "Demo User" ? "" : user.name);
  }, []);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const finalName = name.trim() || "Demo User";
    saveUserToStorage({
      id: buildUserId(finalName),
      name: finalName,
    });

    if (email.trim()) {
      window.localStorage.setItem("nexa_email", email.trim());
    }

    router.push("/");
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-56px)] w-full max-w-7xl items-center justify-center px-4 py-6">
      <section className="nexa-card w-full max-w-md p-6">
        <h1 className="text-xl font-semibold text-navy">Welcome to Nexa</h1>
        <p className="mt-1 text-sm text-slate-500">
          Simple local login for hackathon demo mode.
        </p>

        <form className="mt-5 space-y-3" onSubmit={handleSubmit}>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="name">
              Full Name
            </label>
            <input
              id="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Dr. Sushil Chandaragi"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal"
            />
          </div>

          <button
            type="submit"
            className="w-full rounded-lg bg-navy px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#1b2a39]"
          >
            Continue to Console
          </button>
        </form>
      </section>
    </div>
  );
}
