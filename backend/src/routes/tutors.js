const crypto = require("node:crypto");
const express = require("express");
const { pool } = require("../db");
const authenticate = require("../middleware/auth");
const {
    asyncHandler,
    HttpError,
    requireObject,
    requireRole,
    requireString,
    requireTime,
    requireUuid
} = require("../utils");

const router = express.Router();
const tutorDetailsSelect = `
    SELECT
        tp.id,
        u.full_name AS name,
        tp.bio,
        tp.experience_level,
        COALESCE((
            SELECT json_agg(
                json_build_object('course_name', tc.course_name, 'help_level', tc.help_level)
                ORDER BY tc.course_name
            )
            FROM tutor_courses tc
            WHERE tc.tutor_id = tp.id
        ), '[]'::json) AS courses,
        COALESCE((
            SELECT json_agg(
                json_build_object(
                    'day_of_week', ta.day_of_week,
                    'start_time', to_char(ta.start_time, 'HH24:MI'),
                    'end_time', to_char(ta.end_time, 'HH24:MI')
                )
                ORDER BY ta.day_of_week, ta.start_time
            )
            FROM tutor_availability ta
            WHERE ta.tutor_id = tp.id
        ), '[]'::json) AS availability
    FROM tutor_profiles tp
    JOIN users u ON u.id = tp.id
`;

function getQueryValue(query, key, maxLength) {
    if (query[key] === undefined) {
        return null;
    }
    return requireString(query[key], key, { maxLength });
}

async function getTutorDetails(queryable, tutorId) {
    const result = await queryable.query(`${tutorDetailsSelect} WHERE tp.id = $1`, [tutorId]);
    return result.rows[0] || null;
}

router.post("/profile", authenticate, requireRole("tutor"), asyncHandler(async (req, res) => {
    const body = requireObject(req.body);
    const bio = requireString(body.bio, "bio", { maxLength: 5000, allowEmpty: true });
    const experienceLevel = requireString(body.experience_level, "experience_level", { maxLength: 100 });
    if (!Array.isArray(body.courses) || !Array.isArray(body.availability)) {
        throw new HttpError(400, "courses and availability must be arrays.");
    }

    const courses = body.courses.map((course, index) => {
        requireObject(course, `courses[${index}]`);
        return {
            course_name: requireString(course.course_name, `courses[${index}].course_name`, { maxLength: 200 }),
            help_level: requireString(course.help_level, `courses[${index}].help_level`, { maxLength: 100 })
        };
    });
    const uniqueCourseNames = new Set(courses.map(course => course.course_name.toLowerCase()));
    if (uniqueCourseNames.size !== courses.length) {
        throw new HttpError(400, "Each course may only be listed once.");
    }

    const availability = body.availability.map((slot, index) => {
        requireObject(slot, `availability[${index}]`);
        const startTime = requireTime(slot.start_time, `availability[${index}].start_time`);
        const endTime = requireTime(slot.end_time, `availability[${index}].end_time`);
        if (startTime >= endTime) {
            throw new HttpError(400, `availability[${index}] must end after it starts.`);
        }
        return {
            day_of_week: requireString(slot.day_of_week, `availability[${index}].day_of_week`, { maxLength: 30 }),
            start_time: startTime,
            end_time: endTime
        };
    });

    const client = await pool.connect();
    try {
        await client.query("BEGIN");
        await client.query(
            `INSERT INTO tutor_profiles (id, bio, experience_level)
             VALUES ($1, $2, $3)
             ON CONFLICT (id) DO UPDATE
             SET bio = EXCLUDED.bio,
                 experience_level = EXCLUDED.experience_level,
                 updated_at = NOW()`,
            [req.user.id, bio, experienceLevel]
        );
        await client.query("DELETE FROM tutor_courses WHERE tutor_id = $1", [req.user.id]);
        await client.query("DELETE FROM tutor_availability WHERE tutor_id = $1", [req.user.id]);

        for (const course of courses) {
            await client.query(
                "INSERT INTO tutor_courses (tutor_id, course_name, help_level) VALUES ($1, $2, $3)",
                [req.user.id, course.course_name, course.help_level]
            );
        }
        for (const slot of availability) {
            await client.query(
                `INSERT INTO tutor_availability (id, tutor_id, day_of_week, start_time, end_time)
                 VALUES ($1, $2, $3, $4, $5)`,
                [crypto.randomUUID(), req.user.id, slot.day_of_week, slot.start_time, slot.end_time]
            );
        }

        const tutor = await getTutorDetails(client, req.user.id);
        await client.query("COMMIT");
        res.json(tutor);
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

router.get("/", asyncHandler(async (req, res) => {
    const course = getQueryValue(req.query, "course", 200);
    const helpLevel = getQueryValue(req.query, "help_level", 100);
    const dayOfWeek = getQueryValue(req.query, "day_of_week", 30);
    let startTime = getQueryValue(req.query, "start_time", 5);
    let endTime = getQueryValue(req.query, "end_time", 5);

    if ((startTime === null) !== (endTime === null)) {
        throw new HttpError(400, "start_time and end_time must be provided together.");
    }
    if (startTime !== null) {
        startTime = requireTime(startTime, "start_time");
        endTime = requireTime(endTime, "end_time");
        if (startTime >= endTime || dayOfWeek === null) {
            throw new HttpError(400, "A valid day_of_week and time window are required.");
        }
    }

    const escapedCourse = course === null ? null : course.replace(/[\\%_]/g, "\\$&");
    const coursePattern = escapedCourse === null ? null : `%${escapedCourse}%`;
    const result = await pool.query(
        `${tutorDetailsSelect}
         WHERE ($1::text IS NULL OR EXISTS (
             SELECT 1 FROM tutor_courses tc
             WHERE tc.tutor_id = tp.id AND lower(tc.course_name) LIKE lower($1) ESCAPE E'\\\\'
         ))
         AND ($2::text IS NULL OR EXISTS (
             SELECT 1 FROM tutor_courses tc
             WHERE tc.tutor_id = tp.id AND lower(tc.help_level) = lower($2)
         ))
         AND ($3::text IS NULL OR EXISTS (
             SELECT 1 FROM tutor_availability ta
             WHERE ta.tutor_id = tp.id
               AND lower(ta.day_of_week) = lower($3)
               AND ($4::time IS NULL OR (ta.start_time <= $4::time AND ta.end_time >= $5::time))
         ))
         ORDER BY u.full_name`,
        [coursePattern, helpLevel, dayOfWeek, startTime, endTime]
    );
    res.json(result.rows);
}));

router.get("/:id", asyncHandler(async (req, res) => {
    const tutorId = requireUuid(req.params.id, "id");
    const tutor = await getTutorDetails(pool, tutorId);
    if (!tutor) {
        throw new HttpError(404, "Tutor not found.");
    }
    res.json(tutor);
}));

module.exports = router;
