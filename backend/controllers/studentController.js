const db = require("../config/db");

exports.renderDashboard = async (req, res) =>
{
    try
    {
        const studentId = req.session.user.ref_id;

        const [[student]] = await db.query(
            `SELECT student_id, full_name, email, phone, blood_group, hostel_block
             FROM student WHERE student_id = ?`,
            [studentId]
        );

        const [[activeAppointments]] = await db.query(
            `SELECT COUNT(*) AS total FROM appointment WHERE student_id = ? AND status = 'BOOKED'`,
            [studentId]
        );

        const [[completedAppointments]] = await db.query(
            `SELECT COUNT(*) AS total FROM appointment WHERE student_id = ? AND status = 'COMPLETED'`,
            [studentId]
        );

        const [[unpaidBills]] = await db.query(
            `SELECT COUNT(*) AS total
             FROM prescription p
             JOIN medical_record mr ON p.record_id = mr.record_id
             JOIN appointment a ON mr.appointment_id = a.appointment_id
             WHERE a.student_id = ? AND (p.payment_status = 'UNPAID' OR p.payment_status IS NULL)`,
            [studentId]
        );

        res.render("student/dashboard", {
            student,
            activeAppointments: activeAppointments.total,
            completedAppointments: completedAppointments.total,
            unpaidBills: unpaidBills.total
        });
    }
    catch (err)
    {
        console.error("Student dashboard error:", err);
        res.status(500).send("Unable to load student dashboard");
    }
};

exports.renderRecords = async (req, res) =>
{
    try
    {
        const studentId = req.session.user.ref_id;

        const [records] = await db.query(
            `SELECT mr.record_id,
                DATE_FORMAT(a.appointment_date, '%d-%m-%Y') AS appointment_date_display,
                d.full_name AS doctor_name,
                mr.diagnosis, mr.blood_pressure, mr.temperature, mr.weight_kg,
                mr.remarks, mr.follow_up_required
             FROM medical_record mr
             JOIN appointment a ON mr.appointment_id = a.appointment_id
             JOIN doctor d ON a.doctor_id = d.doctor_id
             WHERE a.student_id = ?
             ORDER BY a.appointment_date DESC`,
            [studentId]
        );

        res.render("student/records", { records });
    }
    catch (err)
    {
        console.error("Student records error:", err);
        res.status(500).send("Unable to load records");
    }
};

exports.renderPrescriptions = async (req, res) =>
{
    try
    {
        const studentId = req.session.user.ref_id;

        const [prescriptions] = await db.query(
            `SELECT
                p.prescription_id,
                p.instructions,
                DATE_FORMAT(p.issued_date, '%d-%m-%Y') AS issued_date_display,
                IFNULL(p.payment_status, 'UNPAID') AS payment_status,
                p.total_cost,
                d.full_name AS doctor_name,
                mr.diagnosis,
                med.medicine_name,
                pm.dosage, pm.duration_days, pm.quantity,
                IFNULL(CAST(pm.quantity AS DECIMAL(10,2)),0) *
                IFNULL(CAST(med.unit_price AS DECIMAL(10,2)),0) AS cost
            FROM prescription p
            JOIN medical_record mr ON p.record_id = mr.record_id
            JOIN appointment a ON mr.appointment_id = a.appointment_id
            JOIN doctor d ON a.doctor_id = d.doctor_id
            LEFT JOIN prescription_medicine pm ON p.prescription_id = pm.prescription_id
            LEFT JOIN medicine med ON pm.medicine_id = med.medicine_id
            WHERE a.student_id = ?
            ORDER BY p.issued_date DESC`,
            [studentId]
        );

        res.render("student/prescriptions", { prescriptions });
    }
    catch (err)
    {
        console.error("Student prescriptions error:", err);
        res.status(500).send("Unable to load prescriptions");
    }
};

exports.renderAppointments = async (req, res) =>
{
    try
    {
        const studentId = req.session.user.ref_id;

        const [upcoming] = await db.query(
            `SELECT a.appointment_id,
                DATE_FORMAT(a.appointment_date, '%d-%m-%Y') AS appointment_date,
                TIME_FORMAT(a.appointment_time, '%H:%i') AS appointment_time,
                d.full_name AS doctor_name, dep.department_name,
                a.reason, a.status, a.booking_mode
             FROM appointment a
             JOIN doctor d ON a.doctor_id = d.doctor_id
             JOIN department dep ON d.department_id = dep.department_id
             WHERE a.student_id = ? AND a.status = 'BOOKED' AND a.appointment_date >= CURDATE()
             ORDER BY a.appointment_date, a.appointment_time`,
            [studentId]
        );

        const [past] = await db.query(
            `SELECT a.appointment_id,
                DATE_FORMAT(a.appointment_date, '%d-%m-%Y') AS appointment_date,
                TIME_FORMAT(a.appointment_time, '%H:%i') AS appointment_time,
                d.full_name AS doctor_name, dep.department_name,
                a.reason, a.status, a.booking_mode
             FROM appointment a
             JOIN doctor d ON a.doctor_id = d.doctor_id
             JOIN department dep ON d.department_id = dep.department_id
             WHERE a.student_id = ?
             AND (a.status = 'COMPLETED' OR a.status = 'CANCELLED' OR a.appointment_date < CURDATE())
             ORDER BY a.appointment_date DESC`,
            [studentId]
        );

        res.render("student/appointments", { upcoming, past });
    }
    catch (err)
    {
        console.error("Appointments error:", err);
        res.status(500).send("Unable to load appointments");
    }
};

// ===================== TOGGLE PAYMENT STATUS =====================
exports.togglePaymentStatus = async (req, res) =>
{
    try
    {
        const prescriptionId = req.params.id;
        const studentId = req.session.user.ref_id;

        const [[pres]] = await db.query(
            `SELECT p.prescription_id, IFNULL(p.payment_status,'UNPAID') AS payment_status
             FROM prescription p
             JOIN medical_record mr ON p.record_id = mr.record_id
             JOIN appointment a ON mr.appointment_id = a.appointment_id
             WHERE p.prescription_id = ? AND a.student_id = ?`,
            [prescriptionId, studentId]
        );

        if (!pres) return res.status(403).send("Unauthorized");

        const newStatus = pres.payment_status === "PAID" ? "UNPAID" : "PAID";
        await db.query(`UPDATE prescription SET payment_status = ? WHERE prescription_id = ?`, [newStatus, prescriptionId]);

        res.redirect("/student/prescriptions");
    }
    catch (err)
    {
        console.error(err);
        res.status(500).send(err.message);
    }
};



// ===================== ✅ NEW (ONLY THIS MATTERS) =====================
exports.getAvailableDoctors = async () =>
{
    const [doctors] = await db.query(
        `SELECT d.*, dep.department_name
         FROM doctor d
         JOIN department dep ON d.department_id = dep.department_id
         WHERE d.is_available = 'YES'
         ORDER BY dep.department_name, d.full_name`
    );

    return doctors;
};