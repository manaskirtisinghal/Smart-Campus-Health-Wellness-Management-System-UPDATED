const express = require("express");
const router = express.Router();
const appointmentController = require("../controllers/appointmentController");
const { ensureAuthenticated, ensureRole } = require("../middleware/authMiddleware");

router.get(
    "/book",
    ensureAuthenticated,
    ensureRole("STUDENT"),
    appointmentController.renderBookPage
);

router.get(
    "/slots",
    ensureAuthenticated,
    ensureRole("STUDENT"),
    appointmentController.getAvailableSlots
);

router.post(
    "/",
    ensureAuthenticated,
    ensureRole("STUDENT"),
    appointmentController.bookAppointment
);

router.post(
    "/:id/cancel",
    ensureAuthenticated,
    ensureRole("STUDENT"),
    appointmentController.cancelAppointment
);

module.exports = router;