const express = require("express");
const router = express.Router();
const doctorController = require("../controllers/doctorController");
const { ensureAuthenticated, ensureRole } = require("../middleware/authMiddleware");

const doctorAuth = [ensureAuthenticated, ensureRole("DOCTOR")];

router.get("/dashboard", ...doctorAuth, doctorController.renderDashboard);
router.post("/toggle-availability", ...doctorAuth, doctorController.toggleAvailability);
router.get("/appointments", ...doctorAuth, doctorController.renderAppointments);
router.post("/appointments/:id/complete", ...doctorAuth, doctorController.markCompleted);
router.get("/records/new/:appointmentId", ...doctorAuth, doctorController.renderAddRecord);
router.post("/records", ...doctorAuth, doctorController.createRecord);
router.get("/prescriptions/new/:recordId", ...doctorAuth, doctorController.renderAddPrescription);
router.post("/prescriptions", ...doctorAuth, doctorController.createPrescription);
router.get("/records/view/:appointmentId", ...doctorAuth, doctorController.viewRecord);
router.get("/prescriptions/view/:recordId", ...doctorAuth, doctorController.viewPrescription);

module.exports = router;
