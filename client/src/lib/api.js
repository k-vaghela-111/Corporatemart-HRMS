export async function parseJsonSafe(res) {
    try {
        return await res.json();
    }
    catch {
        return {};
    }
}

export async function apiJson(url, options = {}) {
    const res = await fetch(url, {
        credentials: "include",
        ...options,
    });
    const data = await parseJsonSafe(res);
    if (!res.ok) {
        const err = new Error(data?.error || data?.message || `Request failed (HTTP ${res.status})`);
        err.status = res.status;
        err.data = data;
        throw err;
    }
    return data;
}
