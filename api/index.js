let app;
let loadError = null;

try {
    app = require("../server/src/app");
}
catch (err) {
    loadError = err;
    console.error("Failed to initialize Express app:", err);
}

module.exports = (req, res) => {
    if (loadError || !app) {
        res.statusCode = 500;
        res.setHeader("Content-Type", "application/json");
        res.end(JSON.stringify({
            error: "Server initialization failed",
            details: loadError ? loadError.message : "Unknown error",
        }));
        return;
    }

    if (req.url) {
        try {
            const urlObj = new URL(req.url, "http://localhost");
            const p = urlObj.searchParams.get("__path");
            if (p !== null) {
                urlObj.searchParams.delete("__path");
                const qs = urlObj.searchParams.toString();
                const cleanPath = p.replace(/^\/+/, "");
                req.url = `/api/${cleanPath}${qs ? `?${qs}` : ""}`;
            }
        }
        catch {
            // keep original req.url
        }
    }

    return app(req, res);
};
