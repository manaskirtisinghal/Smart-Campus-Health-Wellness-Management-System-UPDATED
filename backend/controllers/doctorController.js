const db = require("../config/db");

// PRESERVED 
const TEST_MODE = true;


// ===================== DASHBOARD =====================
exports.renderDashboard = async (req, res) =>
{
    try
    {
        const doctorId = req.session.user.ref_id;

        const [[doctor]] = await db.query(
            `SELECT d.doctor_id, d.full_name, d.specialization, d.is_available, dep.department_name, d.room_no
             FROM doctor d
             JOIN department dep ON d.department_id = dep.department_id
             WHERE d.doctor_id = ?`,
            [doctorId]
        );

        const [[todayCount]] = await db.query(
            `SELECT COUNT(*) AS total FROM appointment
             WHERE doctor_id = ? AND appointment_date = CURDATE()`,
            [doctorId]
        );

        const [[pendingCount]] = await db.query(
            `SELECT COUNT(*) AS total FROM appointment
             WHERE doctor_id = ? AND status = 'BOOKED'`,
            [doctorId]
        );

        const [lowStock] = await db.query(
            `SELECT m.medicine_name, i.quantity_in_stock
             FROM inventory i
             JOIN medicine m ON i.medicine_id = m.medicine_id
             WHERE i.quantity_in_stock < m.reorder_level`
        );

        const [healthAlerts] = await db.query(
            `SELECT ha.alert_id, ha.alert_type, ha.alert_message, ha.created_at,
                    s.full_name AS student_name
             FROM health_alert ha
             JOIN student s ON ha.student_id = s.student_id
             JOIN medical_record mr ON ha.record_id = mr.record_id
             JOIN appointment a ON mr.appointment_id = a.appointment_id
             WHERE a.doctor_id = ? AND ha.status = 'OPEN'
             ORDER BY ha.created_at DESC`,
            [doctorId]
        );

        res.render("doctor/dashboard", {
            doctor,
            todayCount: todayCount.total,
            pendingCount: pendingCount.total,
            lowStock,
            healthAlerts
        });
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== TOGGLE AVAILABILITY =====================
exports.toggleAvailability = async (req, res) =>
{
    try
    {
        const doctorId = req.session.user.ref_id;

        const [[doctor]] = await db.query(
            `SELECT is_available FROM doctor WHERE doctor_id = ?`,
            [doctorId]
        );

        const newStatus = doctor.is_available === "YES" ? "NO" : "YES";

        await db.query(
            `UPDATE doctor SET is_available = ? WHERE doctor_id = ?`,
            [newStatus, doctorId]
        );

        res.redirect("/doctor/dashboard");
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== APPOINTMENTS =====================
exports.renderAppointments = async (req, res) =>
{
    try
    {
        const doctorId = req.session.user.ref_id;
        const { search, status_filter, date_filter } = req.query;

        let query = `
        SELECT
            a.appointment_id,
            mr.record_id,
            DATE_FORMAT(a.appointment_date, '%d-%m-%Y') AS appointment_date_display,
            TIME_FORMAT(a.appointment_time, '%H:%i') AS appointment_time_display,
            a.status,
            a.reason,
            s.full_name AS student_name,
            s.blood_group
        FROM appointment a
        JOIN student s ON a.student_id = s.student_id
        LEFT JOIN medical_record mr ON a.appointment_id = mr.appointment_id
        WHERE a.doctor_id = ?`;

        const params = [doctorId];

        if (status_filter && status_filter !== "ALL")
        {
            query += ` AND a.status = ?`;
            params.push(status_filter);
        }

        if (date_filter)
        {
            query += ` AND a.appointment_date = ?`;
            params.push(date_filter);
        }

        if (search)
        {
            query += ` AND (s.full_name LIKE ? OR a.reason LIKE ?)`;
            params.push(`%${search}%`, `%${search}%`);
        }

        query += ` ORDER BY a.appointment_date DESC`;

        const [appointments] = await db.query(query, params);

        res.render("doctor/appointments", {
            appointments,
            search: search || "",
            status_filter: status_filter || "ALL",
            date_filter: date_filter || ""
        });
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== MARK COMPLETE =====================
exports.markCompleted = async (req, res) =>
{
    try
    {
        const id = req.params.id;

        const [records] = await db.query(
            "SELECT record_id FROM medical_record WHERE appointment_id = ?",
            [id]
        );

        if (records.length === 0)
        {
            return res.redirect(`/doctor/records/new/${id}`);
        }

        const recordId = records[0].record_id;

        const [prescriptions] = await db.query(
            "SELECT prescription_id FROM prescription WHERE record_id = ?",
            [recordId]
        );

        if (prescriptions.length === 0)
        {
            return res.redirect(`/doctor/prescriptions/new/${recordId}`);
        }

        await db.query(
            "UPDATE appointment SET status = 'COMPLETED' WHERE appointment_id = ?",
            [id]
        );

        res.redirect("/doctor/appointments");
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== ADD RECORD =====================
exports.renderAddRecord = async (req, res) =>
{
    try
    {
        const appointmentId = req.params.appointmentId;

        const [existing] = await db.query(
            "SELECT record_id FROM medical_record WHERE appointment_id = ?",
            [appointmentId]
        );

        if (existing.length > 0)
        {
            return res.redirect(`/doctor/prescriptions/new/${existing[0].record_id}`);
        }

        const [[appointment]] = await db.query(
            `SELECT a.appointment_id, s.full_name AS student_name
             FROM appointment a
             JOIN student s ON a.student_id = s.student_id
             WHERE a.appointment_id = ?`,
            [appointmentId]
        );

        res.render("doctor/addRecord", { appointment });
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== CREATE RECORD (FIXED ONLY THIS PART) =====================
exports.createRecord = async (req, res) =>
{
    try
    {
        const { appointment_id, diagnosis, blood_pressure, temperature, weight_kg, remarks, follow_up_required } = req.body;

        // 🔥 FIX: prevent duplicate records
        const [existing] = await db.query(
            "SELECT record_id FROM medical_record WHERE appointment_id = ?",
            [appointment_id]
        );

        let recordId;

        if (existing.length > 0)
        {
            recordId = existing[0].record_id;
        }
        else
        {
            const [result] = await db.query(
                `INSERT INTO medical_record
                (appointment_id, diagnosis, blood_pressure, temperature, weight_kg, remarks, follow_up_required)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    appointment_id,
                    diagnosis,
                    blood_pressure || null,
                    temperature || null,
                    weight_kg || null,
                    remarks || null,
                    follow_up_required || "NO"
                ]
            );

            recordId = result.insertId;
        }
        if (follow_up_required === "YES")
    {
    const [[appt]] = await db.query(
        `SELECT student_id FROM appointment WHERE appointment_id = ?`,
        [appointment_id]
    );

    await db.query(
                `INSERT INTO health_alert 
                (student_id, record_id, alert_type, alert_message, created_at, status)
                VALUES (?, ?, 'FOLLOW_UP', ?, NOW(), 'OPEN')`,
                [
                    appt.student_id,
                    recordId,  // 
                    `Follow-up required: ${diagnosis}`
                ]
            );
        }

        res.redirect(`/doctor/prescriptions/new/${recordId}`);
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== ADD PRESCRIPTION =====================
exports.renderAddPrescription = async (req, res) =>
{
    try
    {
        const recordId = req.params.recordId;

        const [[record]] = await db.query(
            `SELECT 
                mr.record_id,
                mr.diagnosis,
                s.full_name AS student_name
             FROM medical_record mr
             JOIN appointment a ON mr.appointment_id = a.appointment_id
             JOIN student s ON a.student_id = s.student_id
             WHERE mr.record_id = ?`,
            [recordId]
        );

        if (!record)
        {
            return res.status(404).send("Record not found");
        }

        const [medicines] = await db.query(`
            SELECT m.medicine_id, m.medicine_name, i.quantity_in_stock
            FROM medicine m
            JOIN inventory i ON m.medicine_id = i.medicine_id
        `);

        res.render("doctor/addPrescription", { record, medicines });
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== CREATE PRESCRIPTION =====================
exports.createPrescription = async (req, res) =>
{
    const connection = await db.getConnection();

    try
    {
        await connection.beginTransaction();
/////
        const { record_id, instructions, medicine_id, dosage, duration_days, quantity } = req.body;

        const medIds = Array.isArray(medicine_id) ? medicine_id : [medicine_id];

        // 🔥 NEW
        const [[appt]] = await connection.query(
            `SELECT a.appointment_date
            FROM medical_record mr
            JOIN appointment a ON mr.appointment_id = a.appointment_id
            WHERE mr.record_id = ?`,
            [record_id]
        );

        // 🔥 MODIFIED
        const [result] = await connection.query(
            `INSERT INTO prescription (record_id, instructions, issued_date, payment_status)
            VALUES (?, ?, ?, 'UNPAID')`,
            [record_id, instructions, appt.appointment_date]
        );
//////
        const prescriptionId = result.insertId;
        let totalCost = 0;

        for (let medId of medIds)
        {
            const [[med]] = await connection.query(
                `SELECT unit_price FROM medicine WHERE medicine_id = ?`,
                [medId]
            );

            const cost = med.unit_price * quantity;
            totalCost += cost;

            await connection.query(
                `INSERT INTO prescription_medicine 
                (prescription_id, medicine_id, dosage, duration_days, quantity)
                VALUES (?, ?, ?, ?, ?)`,
                [prescriptionId, medId, dosage, duration_days, quantity]
            );

            await connection.query(
                `UPDATE inventory 
                 SET quantity_in_stock = quantity_in_stock - ? 
                 WHERE medicine_id = ?`,
                [quantity, medId]
            );
        }

        await connection.query(
            `UPDATE prescription SET total_cost = ? WHERE prescription_id = ?`,
            [totalCost, prescriptionId]
        );

        await connection.query(
            `UPDATE appointment 
             SET status = 'COMPLETED' 
             WHERE appointment_id = (
                SELECT appointment_id FROM medical_record WHERE record_id = ?
             )`,
            [record_id]
        );

        await connection.commit();

        res.redirect("/doctor/appointments");
    }
    catch (err)
    {
        await connection.rollback();
        res.status(500).send(err.message);
    }
    finally
    {
        connection.release();
    }
};


// ===================== VIEW RECORD =====================
exports.viewRecord = async (req, res) =>
{
    try
    {
        const appointmentId = req.params.appointmentId;

        const [[record]] = await db.query(
            `SELECT 
                mr.*,
                a.appointment_date,
                a.appointment_time,
                d.full_name AS doctor_name,
                s.full_name AS student_name
            FROM medical_record mr
            JOIN appointment a ON mr.appointment_id = a.appointment_id
            JOIN doctor d ON a.doctor_id = d.doctor_id
            JOIN student s ON a.student_id = s.student_id
            WHERE mr.appointment_id = ?`,
            [appointmentId]
        );

        if (!record)
        {
            return res.status(404).send("Record not available");
        }

        res.render("doctor/viewRecord", { record });
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== VIEW PRESCRIPTION =====================
exports.viewPrescription = async (req, res) =>
{
    try
    {
        const recordId = req.params.recordId;
        console.log("Record ID:", recordId);

        const [data] = await db.query(
            `SELECT 
                p.prescription_id,
                p.instructions,
                p.issued_date,
                p.total_cost,
                p.payment_status,
                m.medicine_name,
                pm.dosage,
                pm.duration_days,
                pm.quantity
            FROM prescription p
            JOIN prescription_medicine pm 
                ON p.prescription_id = pm.prescription_id
            JOIN medicine m 
                ON pm.medicine_id = m.medicine_id
            WHERE p.record_id = ?`,
            [recordId]
        );

        if (data.length === 0)
        {
            return res.redirect(`/doctor/prescriptions/new/${recordId}`);
        }

        res.render("doctor/viewPrescription", { data });
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};

/**
const db = require("../config/db");

// PRESERVED 
const TEST_MODE = true;


// ===================== DASHBOARD =====================
exports.renderDashboard = async (req, res) =>
{
    try
    {
        const doctorId = req.session.user.ref_id;

        const [[doctor]] = await db.query(
            `SELECT d.doctor_id, d.full_name, d.specialization, d.is_available, dep.department_name, d.room_no
             FROM doctor d
             JOIN department dep ON d.department_id = dep.department_id
             WHERE d.doctor_id = ?`,
            [doctorId]
        );

        const [[todayCount]] = await db.query(
            `SELECT COUNT(*) AS total FROM appointment
             WHERE doctor_id = ? AND appointment_date = CURDATE()`,
            [doctorId]
        );

        const [[pendingCount]] = await db.query(
            `SELECT COUNT(*) AS total FROM appointment
             WHERE doctor_id = ? AND status = 'BOOKED'`,
            [doctorId]
        );

        const [lowStock] = await db.query(
            `SELECT m.medicine_name, i.quantity_in_stock
             FROM inventory i
             JOIN medicine m ON i.medicine_id = m.medicine_id
             WHERE i.quantity_in_stock < m.reorder_level`
        );

        const [healthAlerts] = await db.query(
            `SELECT ha.alert_id, ha.alert_type, ha.alert_message, ha.created_at,
                    s.full_name AS student_name
             FROM health_alert ha
             JOIN student s ON ha.student_id = s.student_id
             JOIN medical_record mr ON ha.record_id = mr.record_id
             JOIN appointment a ON mr.appointment_id = a.appointment_id
             WHERE a.doctor_id = ? AND ha.status = 'OPEN'
             ORDER BY ha.created_at DESC`,
            [doctorId]
        );

        res.render("doctor/dashboard", {
            doctor,
            todayCount: todayCount.total,
            pendingCount: pendingCount.total,
            lowStock,
            healthAlerts
        });
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== TOGGLE AVAILABILITY =====================
exports.toggleAvailability = async (req, res) =>
{
    try
    {
        const doctorId = req.session.user.ref_id;

        const [[doctor]] = await db.query(
            `SELECT is_available FROM doctor WHERE doctor_id = ?`,
            [doctorId]
        );

        const newStatus = doctor.is_available === "YES" ? "NO" : "YES";

        await db.query(
            `UPDATE doctor SET is_available = ? WHERE doctor_id = ?`,
            [newStatus, doctorId]
        );

        res.redirect("/doctor/dashboard");
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== APPOINTMENTS =====================
exports.renderAppointments = async (req, res) =>
{
    try
    {
        const doctorId = req.session.user.ref_id;
        const { search, status_filter, date_filter } = req.query;

        let query = `
        SELECT
            a.appointment_id,
            mr.record_id,
            DATE_FORMAT(a.appointment_date, '%d-%m-%Y') AS appointment_date_display,
            TIME_FORMAT(a.appointment_time, '%H:%i') AS appointment_time_display,
            a.status,
            a.reason,
            s.full_name AS student_name
        FROM appointment a
        JOIN student s ON a.student_id = s.student_id
        LEFT JOIN medical_record mr ON a.appointment_id = mr.appointment_id
        WHERE a.doctor_id = ?`;

        const params = [doctorId];

        if (status_filter && status_filter !== "ALL")
        {
            query += ` AND a.status = ?`;
            params.push(status_filter);
        }

        if (date_filter)
        {
            query += ` AND a.appointment_date = ?`;
            params.push(date_filter);
        }

        if (search)
        {
            query += ` AND (s.full_name LIKE ? OR a.reason LIKE ?)`;
            params.push(`%${search}%`, `%${search}%`);
        }

        query += ` ORDER BY a.appointment_date DESC`;

        const [appointments] = await db.query(query, params);

        res.render("doctor/appointments", {
            appointments,
            search: search || "",
            status_filter: status_filter || "ALL",
            date_filter: date_filter || ""
        });
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== MARK COMPLETE =====================
exports.markCompleted = async (req, res) =>
{
    try
    {
        const id = req.params.id;

        // 🔥 TEST_MODE LOGIC
        if (!TEST_MODE)
        {
            const [[appt]] = await db.query(
                `SELECT appointment_date FROM appointment WHERE appointment_id = ?`,
                [id]
            );

            const today = new Date().toISOString().slice(0, 10);
            const apptDate = new Date(appt.appointment_date).toISOString().slice(0, 10);

            if (apptDate !== today)
            {
                return res.send("You can only complete this appointment on the scheduled date.");
            }
        }

        const [records] = await db.query(
            "SELECT record_id FROM medical_record WHERE appointment_id = ?",
            [id]
        );

        if (records.length === 0)
        {
            return res.redirect(`/doctor/records/new/${id}`);
        }

        const recordId = records[0].record_id;

        const [prescriptions] = await db.query(
            "SELECT prescription_id FROM prescription WHERE record_id = ?",
            [recordId]
        );

        if (prescriptions.length === 0)
        {
            return res.redirect(`/doctor/prescriptions/new/${recordId}`);
        }

        await db.query(
            "UPDATE appointment SET status = 'COMPLETED' WHERE appointment_id = ?",
            [id]
        );

        res.redirect("/doctor/appointments");
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== CREATE RECORD =====================
exports.createRecord = async (req, res) =>
{
    try
    {
        const { appointment_id, diagnosis, blood_pressure, temperature, weight_kg, remarks, follow_up_required } = req.body;

        const [existing] = await db.query(
            "SELECT record_id FROM medical_record WHERE appointment_id = ?",
            [appointment_id]
        );

        let recordId;

        if (existing.length > 0)
        {
            recordId = existing[0].record_id;
        }
        else
        {
            const [result] = await db.query(
                `INSERT INTO medical_record
                (appointment_id, diagnosis, blood_pressure, temperature, weight_kg, remarks, follow_up_required)
                VALUES (?, ?, ?, ?, ?, ?, ?)`,
                [
                    appointment_id,
                    diagnosis,
                    blood_pressure || null,
                    temperature || null,
                    weight_kg || null,
                    remarks || null,
                    follow_up_required || "NO"
                ]
            );

            recordId = result.insertId;
        }

        res.redirect(`/doctor/prescriptions/new/${recordId}`);
    }
    catch (err)
    {
        res.status(500).send(err.message);
    }
};


// ===================== CREATE PRESCRIPTION =====================
exports.createPrescription = async (req, res) =>
{
    const connection = await db.getConnection();

    try
    {
        await connection.beginTransaction();

        const { record_id, instructions, medicine_id, dosage, duration_days, quantity } = req.body;

        const medIds = Array.isArray(medicine_id) ? medicine_id : [medicine_id];

        const [[appt]] = await connection.query(
            `SELECT a.appointment_date
             FROM medical_record mr
             JOIN appointment a ON mr.appointment_id = a.appointment_id
             WHERE mr.record_id = ?`,
            [record_id]
        );

        // 🔥 TEST_MODE LOGIC
        if (!TEST_MODE)
        {
            const today = new Date().toISOString().slice(0, 10);
            const apptDate = new Date(appt.appointment_date).toISOString().slice(0, 10);

            if (apptDate !== today)
            {
                throw new Error("Prescription can only be created on appointment date");
            }
        }

        const [result] = await connection.query(
            `INSERT INTO prescription (record_id, instructions, issued_date, payment_status)
             VALUES (?, ?, ?, 'UNPAID')`,
            [record_id, instructions, appt.appointment_date]
        );

        const prescriptionId = result.insertId;
        let totalCost = 0;

        for (let medId of medIds)
        {
            const [[med]] = await connection.query(
                `SELECT unit_price FROM medicine WHERE medicine_id = ?`,
                [medId]
            );

            const cost = med.unit_price * quantity;
            totalCost += cost;

            await connection.query(
                `INSERT INTO prescription_medicine 
                (prescription_id, medicine_id, dosage, duration_days, quantity)
                VALUES (?, ?, ?, ?, ?)`,
                [prescriptionId, medId, dosage, duration_days, quantity]
            );

            await connection.query(
                `UPDATE inventory 
                 SET quantity_in_stock = quantity_in_stock - ? 
                 WHERE medicine_id = ?`,
                [quantity, medId]
            );
        }

        await connection.query(
            `UPDATE prescription SET total_cost = ? WHERE prescription_id = ?`,
            [totalCost, prescriptionId]
        );

        await connection.query(
            `UPDATE appointment 
             SET status = 'COMPLETED' 
             WHERE appointment_id = (
                SELECT appointment_id FROM medical_record WHERE record_id = ?
             )`,
            [record_id]
        );

        await connection.commit();

        res.redirect("/doctor/appointments");
    }
    catch (err)
    {
        await connection.rollback();
        res.status(500).send(err.message);
    }
    finally
    {
        connection.release();
    }
};
 */