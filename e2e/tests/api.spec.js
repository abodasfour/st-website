const { test, expect } = require("@playwright/test");

const runId = Date.now() + "-" + Math.floor(Math.random() * 100000);
const email = "api-" + runId + "@example.com";
const password = "password123";
let token;

test.describe.configure({ mode: "serial" });

test("POST /api/auth/register creates a user (201)", async ({ request }) => {
    const response = await request.post("/api/auth/register", {
        data: { full_name: "API Student", email: email, password: password, role: "student" }
    });
    expect(response.status()).toBe(201);
    const body = await response.json();
    expect(body.token).toBeTruthy();
    expect(body.user.email).toBe(email);
    expect(body.user.role).toBe("student");
    expect(body.user.password_hash).toBeUndefined();
});

test("POST /api/auth/register rejects a duplicate email (409)", async ({ request }) => {
    const response = await request.post("/api/auth/register", {
        data: { full_name: "API Student", email: email, password: password, role: "student" }
    });
    expect(response.status()).toBe(409);
});

test("POST /api/auth/register rejects an invalid role (400)", async ({ request }) => {
    const response = await request.post("/api/auth/register", {
        data: { full_name: "Bad Role", email: "bad-" + runId + "@example.com", password: password, role: "admin" }
    });
    expect(response.status()).toBe(400);
    const body = await response.json();
    expect(body.error).toBe("role must be student or tutor.");
});

test("POST /api/auth/login succeeds with correct credentials (200)", async ({ request }) => {
    const response = await request.post("/api/auth/login", {
        data: { email: email, password: password }
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.token).toBeTruthy();
    token = body.token;
});

test("POST /api/auth/login fails with a wrong password (401)", async ({ request }) => {
    const response = await request.post("/api/auth/login", {
        data: { email: email, password: "wrong-password" }
    });
    expect(response.status()).toBe(401);
});

test("GET /api/auth/me returns the user with a valid token (200)", async ({ request }) => {
    const response = await request.get("/api/auth/me", {
        headers: { Authorization: "Bearer " + token }
    });
    expect(response.status()).toBe(200);
    const body = await response.json();
    expect(body.email).toBe(email);
});

test("GET /api/auth/me is rejected without a token (401)", async ({ request }) => {
    const response = await request.get("/api/auth/me");
    expect(response.status()).toBe(401);
});

test("unknown API route returns 404 JSON", async ({ request }) => {
    const response = await request.get("/api/does-not-exist");
    expect(response.status()).toBe(404);
    const body = await response.json();
    expect(body.error).toBe("API endpoint not found.");
});
