export interface AppUser {
  id: string;
  name: string;
}

const USER_KEY = "nexa_user";

function fallbackUser(): AppUser {
  return {
    id: process.env.NEXT_PUBLIC_USER_ID || "demo-user",
    name: "Demo User",
  };
}

export function loadUserFromStorage(): AppUser {
  if (typeof window === "undefined") {
    return fallbackUser();
  }

  const raw = window.localStorage.getItem(USER_KEY);
  if (!raw) {
    return fallbackUser();
  }

  try {
    const parsed = JSON.parse(raw) as Partial<AppUser>;
    if (!parsed.id || !parsed.name) return fallbackUser();
    return { id: parsed.id, name: parsed.name };
  } catch {
    return fallbackUser();
  }
}

export function saveUserToStorage(user: AppUser): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}
