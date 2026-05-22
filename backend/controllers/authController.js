const db = require("../config/db");
const bcrypt = require("bcryptjs");

exports.renderHome = (req, res) =>
{
    if (req.session.user)
    {
        if (req.session.user.role === "ADMIN") return res.redirect("/admin/dashboard");
        if (req.session.user.role === "STUDENT") return res.redirect("/student/dashboard");
        if (req.session.user.role === "DOCTOR") return res.redirect("/doctor/dashboard");
    }
    res.redirect("/login");
};

exports.renderLogin = (req, res) =>
{
    res.render("auth/login", { error: null });
};

exports.login = async (req, res) =>
{
    try
    {
        const { username, password } = req.body;

        const [rows] = await db.query(
            `SELECT user_id, username, password, role, ref_id FROM users WHERE username = ?`,
            [username]
        );

        if (rows.length === 0)
        {
            return res.status(401).render("auth/login", { error: "Invalid username or password" });
        }

        const user = rows[0];

        // Support both plain text (legacy) and bcrypt hashed passwords
        let passwordMatch = false;
        if (user.password.startsWith("$2") && user.password.length > 50)
        {
            passwordMatch = await bcrypt.compare(password, user.password);
        }
        else
        {
            passwordMatch = (password === user.password);
        }

        if (!passwordMatch)
        {
            return res.status(401).render("auth/login", { error: "Invalid username or password" });
        }

        req.session.user = {
            user_id: user.user_id,
            username: user.username,
            role: user.role,
            ref_id: user.ref_id
        };

        if (user.role === "ADMIN") return res.redirect("/admin/dashboard");
        if (user.role === "STUDENT") return res.redirect("/student/dashboard");
        return res.redirect("/doctor/dashboard");
    }
    catch (err)
    {
        console.error("Login error:", err);
        res.status(500).send("Login failed");
    }
};

exports.logout = (req, res) =>
{
    req.session.destroy(() => res.redirect("/login"));
};
