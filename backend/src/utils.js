const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const isoTimestampPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function asyncHandler(handler) {
    return (req, res, next) => {
        Promise.resolve(handler(req, res, next)).catch(next);
    };
}

function requireObject(value, label = "Request body") {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new HttpError(400, `${label} must be an object.`);
    }
    return value;
}

function requireString(value, field, { maxLength = 5000, allowEmpty = false } = {}) {
    if (typeof value !== "string") {
        throw new HttpError(400, `${field} must be a string.`);
    }
    const normalized = value.trim();
    if ((!allowEmpty && !normalized) || normalized.length > maxLength) {
        throw new HttpError(400, `${field} is required and must be at most ${maxLength} characters.`);
    }
    return normalized;
}

function requireEmail(value) {
    const email = requireString(value, "email", { maxLength: 254 }).toLowerCase();
    if (!emailPattern.test(email)) {
        throw new HttpError(400, "A valid email address is required.");
    }
    return email;
}

function requirePassword(value) {
    if (typeof value !== "string" || value.length < 8 || Buffer.byteLength(value, "utf8") > 72) {
        throw new HttpError(400, "Password must be at least 8 characters and no more than 72 bytes.");
    }
    return value;
}

function requireUuid(value, field) {
    if (typeof value !== "string" || !uuidPattern.test(value)) {
        throw new HttpError(400, `${field} must be a valid ID.`);
    }
    return value;
}

function requireTime(value, field) {
    const time = requireString(value, field, { maxLength: 5 });
    if (!timePattern.test(time)) {
        throw new HttpError(400, `${field} must be a valid 24-hour time (HH:MM).`);
    }
    return time;
}

function requireIsoTimestamp(value, field) {
    if (typeof value !== "string") {
        throw new HttpError(400, `${field} must be an ISO timestamp.`);
    }

    const match = value.match(isoTimestampPattern);
    if (!match) {
        throw new HttpError(400, `${field} must be an ISO timestamp.`);
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = Number(match[6] || 0);
    const daysInMonth = [
        31,
        year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28,
        31, 30, 31, 30, 31, 31, 30, 31, 30, 31
    ];
    if (
        year < 1 ||
        month < 1 ||
        month > 12 ||
        day < 1 ||
        day > daysInMonth[month - 1] ||
        hour > 23 ||
        minute > 59 ||
        second > 59
    ) {
        throw new HttpError(400, `${field} must be a valid ISO timestamp.`);
    }

    const timestamp = Date.parse(value);
    if (!Number.isFinite(timestamp)) {
        throw new HttpError(400, `${field} must be a valid ISO timestamp.`);
    }
    return new Date(timestamp).toISOString();
}

function publicUser(user) {
    return {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
        role: user.role
    };
}

function requireRole(role) {
    return (req, res, next) => {
        if (req.user.role !== role) {
            return next(new HttpError(403, "You are not allowed to perform this action."));
        }
        return next();
    };
}

module.exports = {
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
};
