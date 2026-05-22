const appointmentDAO = require("../dao/appointmentDAO");

exports.getAvailableSlots = async (doctorId, date) =>
{
    if (!doctorId || !date)
    {
        throw new Error("Doctor and date are required");
    }

    const selectedDate = new Date(date);
    const today = new Date();

    selectedDate.setHours(0, 0, 0, 0);
    const todayOnly = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    if (selectedDate < todayOnly)
    {
        throw new Error("Cannot book appointment for a past date");
    }

    let slots = [];
    let hour = 9;
    let minute = 0;

    while (hour < 17)
    {
        const time =
            `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`;

        slots.push(time);

        minute += 30;

        if (minute === 60)
        {
            minute = 0;
            hour++;
        }
    }

    const bookedSlots = await appointmentDAO.getBookedSlots(doctorId, date);
    const bookedTimes = bookedSlots.map((row) => row.appointment_time);
console.log("Generated slots:", slots);
console.log("Booked times:", bookedTimes);
console.log("Doctor:", doctorId);
console.log("Date sent to DB:", date);
    slots = slots.filter((slot) => !bookedTimes.includes(slot));

    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, "0");
    const dd = String(today.getDate()).padStart(2, "0");
    const todayString = `${yyyy}-${mm}-${dd}`;

    if (date === todayString)
    {
        const currentTime =
            `${String(today.getHours()).padStart(2, "0")}:${String(today.getMinutes()).padStart(2, "0")}:00`;

        slots = slots.filter((slot) => slot > currentTime);
    }

    return slots;
};

exports.bookAppointment = async (data) =>
{
    const {
        student_id,
        doctor_id,
        appointment_date,
        appointment_time,
        reason
    } = data;

    if (!student_id || !doctor_id || !appointment_date || !appointment_time || !reason)
    {
        throw new Error("All booking fields are required");
    }

    const activeCount = await appointmentDAO.getActiveAppointmentCount(student_id);

    if (activeCount >= 2)
    {
        throw new Error("A student can have maximum 2 active booked appointments");
    }

    const slotConflict = await appointmentDAO.checkSlotConflict(
        doctor_id,
        appointment_date,
        appointment_time
    );

    if (slotConflict)
    {
        throw new Error("Selected doctor slot is already booked");
    }

    await appointmentDAO.createAppointment({
        student_id,
        doctor_id,
        appointment_date,
        appointment_time,
        reason
    });
};

exports.cancelAppointment = async (appointmentId, studentId) =>
{
    const appointment = await appointmentDAO.getAppointmentById(appointmentId);

    if (!appointment)
    {
        throw new Error("Appointment not found");
    }

    if (appointment.student_id !== Number(studentId))
    {
        throw new Error("You cannot cancel this appointment");
    }

    if (appointment.status !== "BOOKED")
    {
        throw new Error("Only booked appointments can be cancelled");
    }

    await appointmentDAO.cancelAppointment(appointmentId);
};