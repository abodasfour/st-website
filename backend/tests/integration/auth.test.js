process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

const { app } = require("../../src/server");
const { pool } = require("../../src/db");
const initDb = require("../../src/initDb");

const runId = crypto.randomUUID().slice(0, 8);
const studentEmail = "student-" + runId + "@example.com";
const password = "password123";

let server;
let baseUrl;
let token;

async function post(path, body) {
    const response = await fetch(baseUrl + path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
    });
    return { status: response.status, data: await response.json() };
}

test.before(async () => {
    await initDb();
    await new Promise(resolve => {
        server = app.listen(0, resolve);
    });
    baseUrl = "http://127.0.0.1:" + server.address().port;
});

test.after(async () => {
    await pool.query("DELETE FROM users WHERE email LIKE $1", ["%-" + runId + "@example.com"]);
    await new Promise(resolve => server.close(resolve));
    await pool.end();
});

test("POST /api/auth/register creates a user and returns a token", async () => {
    const { status, data } = await post("/api/auth/register", {
        full_name: "Test Student",
        email: studentEmail,
        password,
        role: "student"
    });
    assert.equal(status, 201);
    assert.ok(data.token);
    assert.equal(data.user.email, studentEmail);
    assert.equal(data.user.role, "student");
    assert.equal(data.user.password_hash, undefined);
});

test("POST /api/auth/register rejects a duplicate email with 409", async () => {
    const { status } = await post("/api/auth/register", {
        full_name: "Test Student",
        email: studentEmail,
        password,
        role: "student"
    });
    assert.equal(status, 409);
});

test("POST /api/auth/register rejects an invalid role with 400", async () => {
    const { status, data } = await post("/api/auth/register", {
        full_name: "Bad Role",
        email: "badrole-" + runId + "@example.com",
        password,
        role: "admin"
    });
    assert.equal(status, 400);
    assert.equal(data.error, "role must be student or tutor.");
});

test("POST /api/auth/register rejects a short password with 400", async () => {
    const { status } = await post("/api/auth/register", {
        full_name: "Short Pass",
        email: "short-" + runId + "@example.com",
        password: "123",
        role: "student"
    });
    assert.equal(status, 400);
});

test("POST /api/auth/login succeeds with correct credentials", async () => {
    const { status, data } = await post("/api/auth/login", {
        email: studentEmail,
        password
    });
    assert.equal(status, 200);
    assert.ok(data.token);
    token = data.token;
});

test("POST /api/auth/login fails with a wrong password (401)", async () => {
    const { status, data } = await post("/api/auth/login", {
        email: studentEmail,
        password: "wrong-password"
    });
    assert.equal(status, 401);
    assert.equal(data.error, "Email or password is incorrect.");
});

test("GET /api/auth/me returns the current user with a valid token", async () => {
    const response = await fetch(baseUrl + "/api/auth/me", {
        headers: { Authorization: "Bearer " + token }
    });
    const data = await response.json();
    assert.equal(response.status, 200);
    assert.equal(data.email, studentEmail);
});

test("GET /api/auth/me is rejected without a token (401)", async () => {
    const response = await fetch(baseUrl + "/api/auth/me");
    assert.equal(response.status, 401);
});

test("unknown API route returns 404 JSON", async () => {
    const response = await fetch(baseUrl + "/api/does-not-exist");
    const data = await response.json();
    assert.equal(response.status, 404);
    assert.equal(data.error, "API endpoint not found.");
});
