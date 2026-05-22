const db = require("../config/db");
const bcrypt = require("bcryptjs");

// ===================== DASHBOARD =====================
exports.renderDashboard = async (req, res) =>
{
    try
    {
        const [[studentCount]] = await db.query(`SELECT COUNT(*) AS total FROM student`);
        const [[doctorCount]] = await db.query(`SELECT COUNT(*) AS total FROM doctor`);
        const [[appointmentCount]] = await db.query(`SELECT COUNT(*) AS total FROM appointment`);
        const [[bookedCount]] = await db.query(`SELECT COUNT(*) AS total FROM appointment WHERE status = 'BOOKED'`);
        const [[completedCount]] = await db.query(`SELECT COUNT(*) AS total FROM appointment WHERE status = 'COMPLETED'`);
        const [[cancelledCount]] = await db.query(`SELECT COUNT(*) AS total FROM appointment WHERE status = 'CANCELLED'`);
        const [[openAlerts]] = await db.query(`SELECT COUNT(*) AS total FROM health_alert WHERE status = 'OPEN'`);

        // Appointments per department
        const [deptStats] = await db.query(`
            SELECT dep.department_name, COUNT(a.appointment_id) AS total
            FROM appointment a
            JOIN doctor d ON a.doctor_id = d.doctor_id
            JOIN department dep ON d.department_id = dep.department_id
            GROUP BY dep.department_name
            ORDER BY total DESC
        `);

        // Appointments by status
        const [statusStats] = await db.query(`
            SELECT status, COUNT(*) AS total FROM appointment GROUP BY status
        `);

        // Monthly appointments (last 6 months)
        const [monthlyStats] = await db.query(`
            SELECT 
                DATE_FORMAT(appointment_date, '%b %Y') AS month,
                COUNT(*) AS total
            FROM appointment
            WHERE appointment_date >= DATE_SUB(CURDATE(), INTERVAL 6 MONTH)
            GROUP BY DATE_FORMAT(appointment_date, '%b %Y')
            ORDER BY MIN(appointment_date);
        `);

        // Recent appointments
        const [recentAppointments] = await db.query(`
            SELECT a.appointment_id,
                   DATE_FORMAT(a.appointment_date, '%d-%m-%Y') AS appt_date,
                   s.full_name AS student_name,
                   d.full_name AS doctor_name,
                   a.status, a.reason
            FROM appointment a
            JOIN student s ON a.student_id = s.student_id
            JOIN doctor d ON a.doctor_id = d.doctor_id
            ORDER BY a.appointment_date DESC, a.appointment_time DESC
            LIMIT 10
        `);

        res.render("admin/dashboard", {
            user: req.session.user,
            stats: {
                studentCount: studentCount.total,
                doctorCount: doctorCount.total,
                appointmentCount: appointmentCount.total,
                bookedCount: bookedCount.total,
                completedCount: completedCount.total,
                cancelledCount: cancelledCount.total,
                openAlerts: openAlerts.total
            },
            deptStats,
            statusStats,
            monthlyStats,
            recentAppointments
        });
    }
    catch (err)
    {
        console.error("Admin dashboard error:", err);
        res.status(500).send("Unable to load admin dashboard");
    }
};

// ===================== STUDENTS LIST =====================
exports.renderStudents = async (req, res) =>
{
    try
    {
        const { search } = req.query;
        let query = `SELECT * FROM student`;
        const params = [];

        if (search)
        {
            query += ` WHERE full_name LIKE ? OR email LIKE ?`;
            params.push(`%${search}%`, `%${search}%`);
        }

        query += ` ORDER BY full_name`;
        const [students] = await db.query(query, params);

        res.render("admin/students", { students, search: search || "" });
    }
    catch (err)
    {
        console.error(err);
        res.status(500).send("Error loading students");
    }
};

// ===================== STUDENT DETAIL =====================
exports.renderStudentDetail = async (req, res) =>
{
    try
    {
        const studentId = req.params.id;

        const [[student]] = await db.query(`SELECT * FROM student WHERE student_id = ?`, [studentId]);
        if (!student) return res.status(404).send("Student not found");

        const [appointments] = await db.query(`
            SELECT a.*, d.full_name AS doctor_name, dep.department_name,
                   DATE_FORMAT(a.appointment_date, '%d-%m-%Y') AS appt_date,
                   TIME_FORMAT(a.appointment_time, '%H:%i') AS appt_time
            FROM appointment a
            JOIN doctor d ON a.doctor_id = d.doctor_id
            JOIN department dep ON d.department_id = dep.department_id
            WHERE a.student_id = ?
            ORDER BY a.appointment_date DESC
        `, [studentId]);

        const [records] = await db.query(`
            SELECT mr.*, DATE_FORMAT(a.appointment_date, '%d-%m-%Y') AS appt_date, d.full_name AS doctor_name
            FROM medical_record mr
            JOIN appointment a ON mr.appointment_id = a.appointment_id
            JOIN doctor d ON a.doctor_id = d.doctor_id
            WHERE a.student_id = ?
            ORDER BY a.appointment_date DESC
        `, [studentId]);

        res.render("admin/studentDetail", { student, appointments, records });
    }
    catch (err)
    {
        console.error(err);
        res.status(500).send("Error loading student detail");
    }
};

// ===================== DOCTORS LIST =====================
exports.renderDoctors = async (req, res) =>
{
    try
    {
        const [doctors] = await db.query(`
            SELECT d.*, dep.department_name
            FROM doctor d
            JOIN department dep ON d.department_id = dep.department_id
            ORDER BY dep.department_name, d.full_name
        `);

        res.render("admin/doctors", { doctors });
    }
    catch (err)
    {
        console.error(err);
        res.status(500).send("Error loading doctors");
    }
};

// ===================== DOCTOR DETAIL =====================
exports.renderDoctorDetail = async (req, res) =>
{
    try
    {
        const doctorId = req.params.id;

        const [[doctor]] = await db.query(`
            SELECT d.*, dep.department_name
            FROM doctor d
            JOIN department dep ON d.department_id = dep.department_id
            WHERE d.doctor_id = ?
        `, [doctorId]);

        if (!doctor) return res.status(404).send("Doctor not found");

        const [appointments] = await db.query(`
            SELECT a.*, s.full_name AS student_name,
                   DATE_FORMAT(a.appointment_date, '%d-%m-%Y') AS appt_date,
                   TIME_FORMAT(a.appointment_time, '%H:%i') AS appt_time
            FROM appointment a
            JOIN student s ON a.student_id = s.student_id
            WHERE a.doctor_id = ?
            ORDER BY a.appointment_date DESC
            LIMIT 20
        `, [doctorId]);

        res.render("admin/doctorDetail", { doctor, appointments });
    }
    catch (err)
    {
        console.error(err);
        res.status(500).send("Error loading doctor detail");
    }
};

// ===================== TOGGLE DOCTOR AVAILABILITY =====================
exports.toggleDoctorAvailability = async (req, res) =>
{
    try
    {
        const doctorId = req.params.id;

        const [[doctor]] = await db.query(`SELECT is_available FROM doctor WHERE doctor_id = ?`, [doctorId]);
        if (!doctor) return res.status(404).send("Doctor not found");

        const newStatus = doctor.is_available === "YES" ? "NO" : "YES";

        await db.query(`UPDATE doctor SET is_available = ? WHERE doctor_id = ?`, [newStatus, doctorId]);

        res.redirect("/admin/doctors");
    }
    catch (err)
    {
        console.error(err);
        res.status(500).send("Error toggling availability");
    }
};

// ===================== HEALTH ALERTS =====================
exports.renderHealthAlerts = async (req, res) =>
{
    try
    {
        const [alerts] = await db.query(`
            SELECT ha.*, s.full_name AS student_name, s.blood_group,
                   mr.diagnosis
            FROM health_alert ha
            JOIN student s ON ha.student_id = s.student_id
            JOIN medical_record mr ON ha.record_id = mr.record_id
            ORDER BY ha.created_at DESC
        `);

        res.render("admin/healthAlerts", { alerts });
    }
    catch (err)
    {
        console.error(err);
        res.status(500).send("Error loading health alerts");
    }
};

exports.resolveAlert = async (req, res) =>
{
    try
    {
        await db.query(`UPDATE health_alert SET status = 'RESOLVED' WHERE alert_id = ?`, [req.params.id]);
        res.redirect("/admin/health-alerts");
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};

// ===================== REPORT =====================
exports.renderReport = async (req, res) =>
{
    try
    {
        // Summary stats
        const [[totalStudents]] = await db.query(`SELECT COUNT(*) AS total FROM student`);
        const [[totalDoctors]] = await db.query(`SELECT COUNT(*) AS total FROM doctor`);
        const [[totalAppointments]] = await db.query(`SELECT COUNT(*) AS total FROM appointment`);
        const [[completedAppts]] = await db.query(`SELECT COUNT(*) AS total FROM appointment WHERE status='COMPLETED'`);
        const [[cancelledAppts]] = await db.query(`SELECT COUNT(*) AS total FROM appointment WHERE status='CANCELLED'`);
        const [[bookedAppts]] = await db.query(`SELECT COUNT(*) AS total FROM appointment WHERE status='BOOKED'`);

        // Revenue
        const [[revenue]] = await db.query(`SELECT IFNULL(SUM(total_cost),0) AS total FROM prescription`);

        // Top doctors by appointments
        const [topDoctors] = await db.query(`
            SELECT d.full_name, d.specialization, dep.department_name,
                   COUNT(a.appointment_id) AS total_appointments,
                   SUM(CASE WHEN a.status='COMPLETED' THEN 1 ELSE 0 END) AS completed
            FROM doctor d
            LEFT JOIN appointment a ON d.doctor_id = a.doctor_id
            JOIN department dep ON d.department_id = dep.department_id
            GROUP BY d.doctor_id
            ORDER BY total_appointments DESC
        `);

        // Department wise
        const [deptReport] = await db.query(`
            SELECT dep.department_name,
                   COUNT(a.appointment_id) AS total,
                   SUM(CASE WHEN a.status='COMPLETED' THEN 1 ELSE 0 END) AS completed,
                   SUM(CASE WHEN a.status='CANCELLED' THEN 1 ELSE 0 END) AS cancelled
            FROM department dep
            LEFT JOIN doctor d ON dep.department_id = d.department_id
            LEFT JOIN appointment a ON d.doctor_id = a.doctor_id
            GROUP BY dep.department_id
            ORDER BY total DESC
        `);

        // Prescription payment summary
        const [prescriptionPayments] = await db.query(`
            SELECT p.prescription_id,
                   DATE_FORMAT(p.issued_date, '%d-%m-%Y') AS issued_date,
                   s.full_name AS student_name,
                   d.full_name AS doctor_name,
                   p.total_cost,
                   IFNULL(p.payment_status, 'UNPAID') AS payment_status
            FROM prescription p
            JOIN medical_record mr ON p.record_id = mr.record_id
            JOIN appointment a ON mr.appointment_id = a.appointment_id
            JOIN student s ON a.student_id = s.student_id
            JOIN doctor d ON a.doctor_id = d.doctor_id
            ORDER BY p.issued_date DESC
        `);

        const [[paidRevenue]] = await db.query(`SELECT IFNULL(SUM(total_cost),0) AS total FROM prescription WHERE payment_status='PAID'`);
        const [[unpaidRevenue]] = await db.query(`SELECT IFNULL(SUM(total_cost),0) AS total FROM prescription WHERE payment_status='UNPAID' OR payment_status IS NULL`);

        res.render("admin/report", {
            stats: {
                totalStudents: totalStudents.total,
                totalDoctors: totalDoctors.total,
                totalAppointments: totalAppointments.total,
                completedAppts: completedAppts.total,
                cancelledAppts: cancelledAppts.total,
                bookedAppts: bookedAppts.total,
                totalRevenue: revenue.total,
                paidRevenue: paidRevenue.total,
                unpaidRevenue: unpaidRevenue.total
            },
            topDoctors,
            deptReport,
            prescriptionPayments
        });
    }
    catch (err)
    {
        console.error(err);
        res.status(500).send("Error generating report");
    }
};

// ===================== CHANGE PASSWORD =====================
exports.renderChangePassword = async (req, res) =>
{
    res.render("admin/changePassword", { error: null, success: null });
};

exports.changePassword = async (req, res) =>
{
    try
    {
        const { user_id, new_password } = req.body;
        const hashed = await bcrypt.hash(new_password, 10);

        await db.query(`UPDATE users SET password = ? WHERE user_id = ?`, [hashed, user_id]);

        res.render("admin/changePassword", { error: null, success: "Password updated successfully!" });
    }
    catch (err)
    {
        res.render("admin/changePassword", { error: err.message, success: null });
    }
};

exports.renderCreateUser = async (req, res) =>
{
    try
    {
        const [students] = await db.query("SELECT student_id, full_name FROM student");
        const [doctors] = await db.query("SELECT doctor_id, full_name FROM doctor");

        res.render("admin/createUser",
        {
            students,
            doctors
        });
    }
    catch (err)
    {
        console.error(err);
        res.send("Error loading create user page");
    }
};


exports.createUser = async (req, res) =>
{
    const { username, password, role, student_id, doctor_id } = req.body;
    let ref_id = null;

    if (role === "STUDENT")
    {
        ref_id = student_id;
    }
    else if (role === "DOCTOR")
    {
        ref_id = doctor_id;
    }
    ref_id = parseInt(ref_id);
    //
    if (!ref_id || isNaN(ref_id))
    {
        return res.send("Invalid user selection");
    }
    ///
    try
    {
        const [existing] = await db.query(
            "SELECT * FROM users WHERE username = ?",
            [username]
        );

        if (existing.length > 0)
        {
            return res.send("Username already exists");
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await db.query(
            "INSERT INTO users (username, password, role, ref_id) VALUES (?, ?, ?, ?)",
            [username, hashedPassword, role, ref_id]
        );

        res.redirect("/admin/dashboard");
    }
    catch (err)
    {
        console.error(err);
        res.send("Error creating user");
    }
};
