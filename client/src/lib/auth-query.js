export async function fetchAuthMe() {
    const r = await fetch("/api/auth/me", { credentials: "include" });
    if (r.status === 401) {
        const ref = await fetch("/api/auth/refresh", { method: "POST", credentials: "include" });
        if (ref.status === 401 || ref.status === 403)
            return null;
        if (!ref.ok)
            throw new Error(`Auth refresh failed (HTTP ${ref.status})`);
        return ref.json();
    }
    if (r.status === 403)
        return null;
    if (!r.ok)
        throw new Error(`Session check failed (HTTP ${r.status})`);
    return r.json();
}

export const AUTH_ME_QUERY_OPTIONS = {
    queryKey: ["auth-me"],
    queryFn: fetchAuthMe,
    retry: 2,
    retryDelay: 800,
    staleTime: 60_000,
};
