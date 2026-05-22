const db = require("../config/db");
const appointmentService = require("../services/appointmentService");

exports.renderBookPage = async (req, res) =>
{
    try
    {
        const studentId = req.session.user.ref_id;

        // SAME (no change)
        const [[student]] = await db.query(
            `SELECT student_id, full_name
             FROM student
             WHERE student_id = ?`,
            [studentId]
        );

        // PROCEDURE
        const [departments] = await db.query(`CALL get_all_departments()`);

        // PROCEDURE
        const [doctors] = await db.query(`CALL get_available_doctors()`);

        res.render("appointment/book", {
            student,
            departments: departments[0],
            doctors: doctors[0],
            error: null
        });
    }
    catch (err)
    {
        console.error("Render book page error:", err);
        res.status(500).send("Unable to load booking page");
    }
};

exports.getAvailableSlots = async (req, res) =>
{
    try
    {
        const { doctor_id, date } = req.query;

        const slots = await appointmentService.getAvailableSlots(doctor_id, date);

        res.json({
            success: true,
            slots
        });
    }
    catch (err)
    {
        res.status(400).json({
            success: false,
            message: err.message
        });
    }
};

exports.bookAppointment = async (req, res) =>
{
    try
    {
        const studentId = req.session.user.ref_id;

        await appointmentService.bookAppointment({
            student_id: studentId,
            doctor_id: req.body.doctor_id,
            appointment_date: req.body.appointment_date,
            appointment_time: req.body.appointment_time,
            reason: req.body.reason
        });

        res.redirect("/student/appointments");
    }
    catch (err)
    {
        try
        {
            const [[student]] = await db.query(
                `SELECT student_id, full_name
                 FROM student
                 WHERE student_id = ?`,
                [req.session.user.ref_id]
            );

            const [departments] = await db.query(`CALL get_all_departments()`);
            const [doctors] = await db.query(`CALL get_available_doctors()`);

            res.status(400).render("appointment/book", {
                student,
                departments: departments[0],
                doctors: doctors[0],
                error: err.message
            });
        }
        catch (innerErr)
        {
            console.error("Book render recovery error:", innerErr);
            res.status(500).send(err.message);
        }
    }
};

exports.cancelAppointment = async (req, res) =>
{
    try
    {
        const appointmentId = req.params.id;
        const studentId = req.session.user.ref_id;

        await appointmentService.cancelAppointment(appointmentId, studentId);

        res.redirect("/student/appointments");
    }
    catch (err)
    {
        console.error("Cancel appointment error:", err);
        res.status(400).send(err.message);
    }
};

exports.renderStudentAppointmentList = async (req, res) =>
{
    try
    {
        const studentId = req.session.user.ref_id;

        const [upcoming] = await db.query(`CALL get_upcoming_appointments(?)`, [studentId]);

        const [past] = await db.query(`CALL get_past_appointments(?)`, [studentId]);

        res.render("appointment/list", {
            upcoming: upcoming[0],
            past: past[0]
        });
    }
    catch (err)
    {
        console.error("Student appointment list error:", err);
        res.status(500).send("Unable to load appointments");
    }
};