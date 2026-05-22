const express = require("express");
const router = express.Router();
const studentController = require("../controllers/studentController");
const appointmentController = require("../controllers/appointmentController");
const { ensureAuthenticated, ensureRole } = require("../middleware/authMiddleware");

const studentAuth = [ensureAuthenticated, ensureRole("STUDENT")];

router.get("/dashboard", ...studentAuth, studentController.renderDashboard);
router.get("/appointments", ...studentAuth, studentController.renderAppointments);
router.get("/records", ...studentAuth, studentController.renderRecords);
router.get("/prescriptions", ...studentAuth, studentController.renderPrescriptions);
router.post("/prescriptions/:id/toggle-payment", ...studentAuth, studentController.togglePaymentStatus);

module.exports = router;
