const crypto = require("node:crypto");
const express = require("express");
const { pool } = require("../db");
const authenticate = require("../middleware/auth");
const {
    asyncHandler,
    HttpError,
    requireIsoTimestamp,
    requireObject,
    requireRole,
    requireString,
    requireUuid
} = require("../utils");

const router = express.Router();

router.post("/", authenticate, requireRole("student"), asyncHandler(async (req, res) => {
    const body = requireObject(req.body);
    const tutorId = requireUuid(body.tutor_id, "tutor_id");
    const courseName = requireString(body.course_name, "course_name", { maxLength: 200 });
    const proposedStart = requireIsoTimestamp(body.proposed_start, "proposed_start");
    const proposedEnd = requireIsoTimestamp(body.proposed_end, "proposed_end");
    const description = requireString(body.description, "description", { maxLength: 5000 });
    if (Date.parse(proposedEnd) <= Date.parse(proposedStart)) {
        throw new HttpError(400, "proposed_end must be after proposed_start.");
    }

    const tutorResult = await pool.query("SELECT id FROM tutor_profiles WHERE id = $1", [tutorId]);
    if (tutorResult.rowCount === 0) {
        throw new HttpError(404, "Tutor not found.");
    }
    const courseResult = await pool.query(
        `SELECT 1 FROM tutor_courses
         WHERE tutor_id = $1 AND lower(course_name) = lower($2)`,
        [tutorId, courseName]
    );
    if (courseResult.rowCount === 0) {
        throw new HttpError(400, "The tutor does not offer this course.");
    }

    const result = await pool.query(
        `INSERT INTO requests
            (id, student_id, tutor_id, course_name, proposed_start, proposed_end, description, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
         RETURNING id, student_id, tutor_id, course_name, proposed_start, proposed_end,
                   description, status, created_at, updated_at`,
        [crypto.randomUUID(), req.user.id, tutorId, courseName, proposedStart, proposedEnd, description]
    );
    res.status(201).json(result.rows[0]);
}));

router.get("/mine", authenticate, requireRole("student"), asyncHandler(async (req, res) => {
    const result = await pool.query(
        `SELECT r.id, r.tutor_id, u.full_name AS tutor_name, r.course_name,
                r.proposed_start, r.proposed_end, r.description, r.status,
                r.created_at, r.updated_at
         FROM requests r
         JOIN users u ON u.id = r.tutor_id
         WHERE r.student_id = $1
         ORDER BY r.created_at DESC`,
        [req.user.id]
    );
    res.json(result.rows);
}));

router.get("/incoming", authenticate, requireRole("tutor"), asyncHandler(async (req, res) => {
    const result = await pool.query(
        `SELECT r.id, r.student_id, u.full_name AS student_name, r.course_name,
                r.proposed_start, r.proposed_end, r.description, r.status,
                r.created_at, r.updated_at
         FROM requests r
         JOIN users u ON u.id = r.student_id
         WHERE r.tutor_id = $1
         ORDER BY r.created_at DESC`,
        [req.user.id]
    );
    res.json(result.rows);
}));

router.patch("/:id/status", authenticate, requireRole("tutor"), asyncHandler(async (req, res) => {
    const requestId = requireUuid(req.params.id, "id");
    const body = requireObject(req.body);
    if (body.status !== "accepted" && body.status !== "rejected") {
        throw new HttpError(400, "status must be accepted or rejected.");
    }

    const client = await pool.connect();
    try {
        await client.query("BEGIN");

        const requestResult = await client.query(
            "SELECT id, tutor_id, status, proposed_start, proposed_end FROM requests WHERE id = $1 FOR UPDATE",
            [requestId]
        );
        const request = requestResult.rows[0];
        if (!request) {
            throw new HttpError(404, "Request not found.");
        }
        if (request.tutor_id !== req.user.id) {
            throw new HttpError(403, "Only the tutor who received this request can change it.");
        }
        if (request.status !== "pending") {
            throw new HttpError(409, "Only pending requests can be changed.");
        }

        if (body.status === "accepted") {
            const tutorLock = await client.query(
                "SELECT id FROM tutor_profiles WHERE id = $1 FOR UPDATE",
                [req.user.id]
            );
            if (tutorLock.rowCount === 0) {
                throw new HttpError(404, "Tutor profile not found.");
            }

            const conflict = await client.query(
                `SELECT 1 FROM requests
                 WHERE tutor_id = $1
                   AND status = 'accepted'
                   AND id <> $2
                   AND proposed_start < $3
                   AND proposed_end > $4
                 LIMIT 1`,
                [req.user.id, requestId, request.proposed_end, request.proposed_start]
            );
            if (conflict.rowCount > 0) {
                throw new HttpError(409, "This time conflicts with another accepted session.");
            }
        }

        const result = await client.query(
            `UPDATE requests
             SET status = $1, updated_at = NOW()
             WHERE id = $2
             RETURNING id, student_id, tutor_id, course_name, proposed_start,
                       proposed_end, description, status, created_at, updated_at`,
            [body.status, requestId]
        );
        await client.query("COMMIT");
        res.json(result.rows[0]);
    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Database rollback failed.", rollbackError);
        }
        throw error;
    } finally {
        client.release();
    }
}));

module.exports = router;
