require("dotenv").config({ path: require("node:path").resolve(__dirname, "..", ".env") });

const path = require("node:path");
const express = require("express");
const { pool } = require("./db");
const initDb = require("./initDb");
const authRoutes = require("./routes/auth");
const tutorRoutes = require("./routes/tutors");
const requestRoutes = require("./routes/requests");
const { HttpError } = require("./utils");

const app = express();
const port = Number(process.env.PORT) || 3000;
const frontendRoot = process.env.FRONTEND_DIR || path.resolve(__dirname, "../..");
const frontendAssets = new Set([
    "/index.html",
    "/login.html",
    "/register.html",
    "/style.css",
    "/script.js",
    "/auth.js",
    "/session.js",
    "/api.js"
]);

app.use(express.json({ limit: "1mb" }));

app.use("/api/auth", authRoutes);
app.use("/api/tutors", tutorRoutes);
app.use("/api/requests", requestRoutes);

app.use("/api", (req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
});

app.get("/", (req, res, next) => {
    res.sendFile(path.join(frontendRoot, "index.html"), error => {
        if (error) {
            next(error);
        }
    });
});

app.use((req, res, next) => {
    if (!frontendAssets.has(req.path)) {
        return next();
    }
    return express.static(frontendRoot, {
        dotfiles: "deny",
        index: false
    })(req, res, next);
});

app.use((req, res) => {
    res.status(404).json({ error: "Not found." });
});

app.use((error, req, res, next) => {
    if (res.headersSent) {
        return next(error);
    }

    if (error instanceof HttpError) {
        return res.status(error.status).json({ error: error.message });
    }
    if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
        return res.status(400).json({ error: "Request body must contain valid JSON." });
    }
    if (error.type === "entity.too.large") {
        return res.status(400).json({ error: "Request body is too large." });
    }

    console.error("Unhandled request error.", error);
    return res.status(500).json({ error: "An unexpected server error occurred." });
});

async function startServer() {
    if (!process.env.DATABASE_URL) {
        throw new Error("DATABASE_URL must be set.");
    }
    if (!process.env.JWT_SECRET) {
        throw new Error("JWT_SECRET must be set.");
    }

    await initDb();
    const server = app.listen(port, () => {
        console.log(`Backend listening on port ${port}.`);
    });

    const shutdown = () => {
        server.close(async error => {
            if (error) {
                console.error("Unable to close HTTP server cleanly.", error);
                process.exitCode = 1;
            }
            await pool.end();
        });
    };
    process.once("SIGTERM", shutdown);
    process.once("SIGINT", shutdown);
}

if (require.main === module) {
    startServer().catch(async error => {
        console.error("Unable to start backend.", error);
        await pool.end();
        process.exitCode = 1;
    });
}

module.exports = { app, startServer };
