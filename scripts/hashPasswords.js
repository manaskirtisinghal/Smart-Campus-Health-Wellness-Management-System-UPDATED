/**
 * Run this script ONCE to hash all plain-text passwords in the users table.
 * Usage: node scripts/hashPasswords.js
 */
const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
const mysql   = require("mysql2/promise");
const bcrypt  = require("bcryptjs");

(async () => {
    const db = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database: process.env.DB_NAME
    });

    const [users] = await db.query("SELECT user_id, username, password FROM users");

    for (const u of users) {
        // Skip already-hashed passwords
        if (u.password && u.password.startsWith("$2")) {
            console.log(`Skipping ${u.username} (already hashed)`);
            continue;
        }
        const hashed = await bcrypt.hash(u.password, 10);
        await db.query("UPDATE users SET password = ? WHERE user_id = ?", [hashed, u.user_id]);
        console.log(`Hashed password for: ${u.username}`);
    }

    await db.end();
    console.log("Done.");
})();
