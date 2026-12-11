const fs = require("node:fs/promises");
const path = require("node:path");
const { pool } = require("./db");

async function initDb() {
    const schemaPath = path.resolve(__dirname, "..", "db", "schema.sql");
    const schema = await fs.readFile(schemaPath, "utf8");
    let lastError;

    for (let attempt = 1; attempt <= 30; attempt += 1) {
        try {
            await pool.query(schema);
            return;
        } catch (error) {
            lastError = error;
            if (attempt < 30) {
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }
    }

    throw lastError;
}

module.exports = initDb;
