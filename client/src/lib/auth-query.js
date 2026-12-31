import { parseJsonSafe } from "./api";

export async function fetchAuthMe({ signal } = {}) {
    const r = await fetch("/api/auth/me", { credentials: "include", signal });
    if (r.status === 401) {
        const ref = await fetch("/api/auth/refresh", { method: "POST", credentials: "include", signal });
        if (ref.status === 401 || ref.status === 403)
            return null;
        if (!ref.ok)
            throw new Error(`Auth refresh failed (HTTP ${ref.status})`);
        return parseJsonSafe(ref);
    }
    if (r.status === 403)
        return null;
    if (!r.ok)
        throw new Error(`Session check failed (HTTP ${r.status})`);
    return parseJsonSafe(r);
}

export const AUTH_ME_QUERY_OPTIONS = {
    queryKey: ["auth-me"],
    queryFn: fetchAuthMe,
    retry: 2,
    retryDelay: 800,
    staleTime: 60_000,
};
