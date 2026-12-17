const test = require("node:test");
const assert = require("node:assert/strict");
const {
    HttpError,
    asyncHandler,
    publicUser,
    requireEmail,
    requireIsoTimestamp,
    requireObject,
    requirePassword,
    requireRole,
    requireString,
    requireTime,
    requireUuid
} = require("../../src/utils");

function assertHttp400(fn, message) {
    assert.throws(fn, error => {
        assert.ok(error instanceof HttpError);
        assert.equal(error.status, 400);
        if (message) assert.equal(error.message, message);
        return true;
    });
}

test("requireEmail trims and lowercases a valid email", () => {
    assert.equal(requireEmail("  User@Example.COM "), "user@example.com");
});

test("requireEmail rejects an invalid email", () => {
    assertHttp400(() => requireEmail("not-an-email"), "A valid email address is required.");
});

test("requireEmail rejects a non-string value", () => {
    assertHttp400(() => requireEmail(123), "email must be a string.");
});

test("requirePassword accepts a valid password", () => {
    assert.equal(requirePassword("password123"), "password123");
});

test("requirePassword rejects a short password", () => {
    assertHttp400(() => requirePassword("short"));
});

test("requirePassword rejects a password over 72 bytes", () => {
    assertHttp400(() => requirePassword("a".repeat(73)));
});

test("requireUuid accepts a valid UUID", () => {
    const id = "123e4567-e89b-12d3-a456-426614174000";
    assert.equal(requireUuid(id, "id"), id);
});

test("requireUuid rejects an invalid UUID", () => {
    assertHttp400(() => requireUuid("123", "id"), "id must be a valid ID.");
});

test("requireTime accepts a valid HH:MM time", () => {
    assert.equal(requireTime("09:30", "start"), "09:30");
});

test("requireTime rejects an invalid time", () => {
    assertHttp400(() => requireTime("24:00", "start"));
    assertHttp400(() => requireTime("9:30", "start"));
});

test("requireIsoTimestamp normalizes a valid timestamp", () => {
    assert.equal(
        requireIsoTimestamp("2026-12-17T10:30:00Z", "when"),
        "2026-12-17T10:30:00.000Z"
    );
});

test("requireIsoTimestamp accepts a leap day", () => {
    assert.equal(
        requireIsoTimestamp("2024-02-29T00:00:00Z", "when"),
        "2024-02-29T00:00:00.000Z"
    );
});

test("requireIsoTimestamp rejects an impossible date", () => {
    assertHttp400(() => requireIsoTimestamp("2026-02-30T10:00:00Z", "when"));
});

test("requireIsoTimestamp rejects a non-timestamp string", () => {
    assertHttp400(() => requireIsoTimestamp("hello", "when"), "when must be an ISO timestamp.");
});

test("requireObject accepts a plain object", () => {
    const body = { a: 1 };
    assert.equal(requireObject(body), body);
});

test("requireObject rejects null, arrays and strings", () => {
    assertHttp400(() => requireObject(null), "Request body must be an object.");
    assertHttp400(() => requireObject([]));
    assertHttp400(() => requireObject("x"));
});

test("requireString trims the value", () => {
    assert.equal(requireString("  hello ", "name"), "hello");
});

test("requireString rejects empty and too long values", () => {
    assertHttp400(() => requireString("   ", "name"));
    assertHttp400(() => requireString("abcdef", "name", { maxLength: 5 }));
});

test("requireString allows empty when allowEmpty is true", () => {
    assert.equal(requireString("  ", "name", { allowEmpty: true }), "");
});

test("publicUser returns only the public fields", () => {
    const result = publicUser({
        id: "1",
        full_name: "Ali",
        email: "ali@example.com",
        role: "student",
        password_hash: "secret"
    });
    assert.deepEqual(result, {
        id: "1",
        full_name: "Ali",
        email: "ali@example.com",
        role: "student"
    });
});

test("requireRole calls next() when the role matches", () => {
    let received = "unset";
    requireRole("tutor")({ user: { role: "tutor" } }, {}, err => { received = err; });
    assert.equal(received, undefined);
});
test("requireRole passes a 403 HttpError when the role differs", () => {
    let received;
    requireRole("tutor")({ user: { role: "student" } }, {}, err => { received = err; });
    assert.ok(received instanceof HttpError);
    assert.equal(received.status, 403);
});

test("asyncHandler forwards rejected errors to next", async () => {
    const boom = new Error("boom");
    let received;
    asyncHandler(async () => { throw boom; })({}, {}, err => { received = err; });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(received, boom);
});
