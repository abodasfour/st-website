const jwt = require("jsonwebtoken");
const { pool } = require("../db");
const { HttpError } = require("../utils");

function authenticate(req, res, next) {
    const authorization = req.get("authorization") || "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) {
        return next(new HttpError(401, "Authentication is required."));
    }

    let payload;
    try {
        payload = jwt.verify(match[1], process.env.JWT_SECRET);
    } catch (error) {
        return next(new HttpError(401, "Authentication token is invalid or expired."));
    }

    if (
        !payload ||
        typeof payload.id !== "string" ||
        (payload.role !== "student" && payload.role !== "tutor")
    ) {
        return next(new HttpError(401, "Authentication token is invalid or expired."));
    }

    pool.query("SELECT id, role FROM users WHERE id = $1", [payload.id])
        .then(result => {
            const user = result.rows[0];
            if (!user || user.role !== payload.role) {
                return next(new HttpError(401, "Authentication token is invalid or expired."));
            }
            req.user = { id: user.id, role: user.role };
            return next();
        })
        .catch(next);
}

module.exports = authenticate;
