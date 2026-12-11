const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const express = require("express");
const jwt = require("jsonwebtoken");
const { pool } = require("../db");
const authenticate = require("../middleware/auth");
const {
    asyncHandler,
    HttpError,
    publicUser,
    requireEmail,
    requireObject,
    requirePassword,
    requireString
} = require("../utils");

const router = express.Router();

function createToken(user) {
    return jwt.sign(
        { id: user.id, role: user.role },
        process.env.JWT_SECRET,
        { subject: user.id, expiresIn: "7d" }
    );
}

router.post("/register", asyncHandler(async (req, res) => {
    const body = requireObject(req.body);
    const fullName = requireString(body.full_name, "full_name", { maxLength: 200 });
    const email = requireEmail(body.email);
    const password = requirePassword(body.password);
    if (body.role !== "student" && body.role !== "tutor") {
        throw new HttpError(400, "role must be student or tutor.");
    }

    const user = {
        id: crypto.randomUUID(),
        full_name: fullName,
        email,
        role: body.role
    };
    const passwordHash = await bcrypt.hash(password, 12);

    try {
        await pool.query(
            `INSERT INTO users (id, full_name, email, password_hash, role)
             VALUES ($1, $2, $3, $4, $5)`,
            [user.id, user.full_name, user.email, passwordHash, user.role]
        );
    } catch (error) {
        if (error.code === "23505") {
            throw new HttpError(409, "An account with this email already exists.");
        }
        throw error;
    }

    res.status(201).json({ token: createToken(user), user: publicUser(user) });
}));

router.post("/login", asyncHandler(async (req, res) => {
    const body = requireObject(req.body);
    const email = requireEmail(body.email);
    if (typeof body.password !== "string" || !body.password || Buffer.byteLength(body.password, "utf8") > 72) {
        throw new HttpError(400, "A valid password is required.");
    }

    const result = await pool.query(
        "SELECT id, full_name, email, role, password_hash FROM users WHERE email = $1",
        [email]
    );
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(body.password, user.password_hash))) {
        throw new HttpError(401, "Email or password is incorrect.");
    }

    res.json({ token: createToken(user), user: publicUser(user) });
}));

router.get("/me", authenticate, asyncHandler(async (req, res) => {
    const result = await pool.query(
        "SELECT id, full_name, email, role FROM users WHERE id = $1",
        [req.user.id]
    );
    if (result.rowCount === 0) {
        throw new HttpError(401, "Authentication token is invalid or expired.");
    }
    res.json(publicUser(result.rows[0]));
}));

module.exports = router;
