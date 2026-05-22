const express = require("express");
const router = express.Router();
const adminController = require("../controllers/adminController");
const { ensureAuthenticated, ensureRole } = require("../middleware/authMiddleware");

const adminAuth = [ensureAuthenticated, ensureRole("ADMIN")];

router.get("/dashboard", ...adminAuth, adminController.renderDashboard);
router.get("/students", ...adminAuth, adminController.renderStudents);
router.get("/students/:id", ...adminAuth, adminController.renderStudentDetail);
router.get("/doctors", ...adminAuth, adminController.renderDoctors);
router.get("/doctors/:id", ...adminAuth, adminController.renderDoctorDetail);
router.post("/doctors/:id/toggle-availability", ...adminAuth, adminController.toggleDoctorAvailability);
router.get("/health-alerts", ...adminAuth, adminController.renderHealthAlerts);
router.post("/health-alerts/:id/resolve", ...adminAuth, adminController.resolveAlert);
router.get("/report", ...adminAuth, adminController.renderReport);
router.get("/change-password", ...adminAuth, adminController.renderChangePassword);
router.post("/change-password", ...adminAuth, adminController.changePassword);
//
router.get("/create-user", ensureAuthenticated, ensureRole("ADMIN"), adminController.renderCreateUser);
router.post("/create-user", ensureAuthenticated, ensureRole("ADMIN"), adminController.createUser);
//
module.exports = router;
