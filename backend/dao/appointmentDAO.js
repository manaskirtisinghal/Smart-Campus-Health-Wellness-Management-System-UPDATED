const db = require("../config/db");

exports.getBookedSlots = async (doctorId, date) =>
{
    const [rows] = await db.query(
        `SELECT appointment_time
         FROM appointment
         WHERE doctor_id = ?
           AND appointment_date = ?
           AND status IN ('BOOKED', 'COMPLETED')`,
        [doctorId, date]
    );

    return rows;
};

exports.getActiveAppointmentCount = async (studentId) =>
{
    const [[row]] = await db.query(
        `SELECT COUNT(*) AS total
         FROM appointment
         WHERE student_id = ?
           AND status = 'BOOKED'`,
        [studentId]
    );

    return row.total;
};

exports.checkSlotConflict = async (doctorId, date, time) =>
{
    const [[row]] = await db.query(
        `SELECT COUNT(*) AS total
         FROM appointment
         WHERE doctor_id = ?
           AND appointment_date = ?
           AND appointment_time = ?
           AND status = 'BOOKED'`,
        [doctorId, date, time]
    );

    return row.total > 0;
};

exports.createAppointment = async (data) =>
{
    const {
        student_id,
        doctor_id,
        appointment_date,
        appointment_time,
        reason
    } = data;

    await db.query(
        `INSERT INTO appointment
         (
            student_id,
            doctor_id,
            appointment_date,
            appointment_time,
            reason,
            status,
            booking_mode
         )
         VALUES (?, ?, ?, ?, ?, 'BOOKED', 'ONLINE')`,
        [student_id, doctor_id, appointment_date, appointment_time, reason]
    );
};

exports.getAppointmentById = async (appointmentId) =>
{
    const [[row]] = await db.query(
        `SELECT appointment_id, student_id, status
         FROM appointment
         WHERE appointment_id = ?`,
        [appointmentId]
    );

    return row;
};

exports.cancelAppointment = async (appointmentId) =>
{
    await db.query(
        `UPDATE appointment
         SET status = 'CANCELLED'
         WHERE appointment_id = ?`,
        [appointmentId]
    );
};