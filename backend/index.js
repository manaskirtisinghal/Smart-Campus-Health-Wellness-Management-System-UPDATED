const express = require("express");
const path = require("path");
const session = require("express-session");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

const app = express();

const homeRoutes = require("./routes/homeRoutes");
const authRoutes = require("./routes/authRoutes");
const appointmentRoutes = require("./routes/appointmentRoutes");
const studentRoutes = require("./routes/studentRoutes");
const doctorRoutes = require("./routes/doctorRoutes");
const adminRoutes = require("./routes/adminRoutes");

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

app.use(
    session({
        secret: process.env.SESSION_SECRET || "smart-campus-secret",
        resave: false,
        saveUninitialized: false
    })
);

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use("/", homeRoutes);
app.use("/", authRoutes);
app.use("/student", studentRoutes);
app.use("/appointments", appointmentRoutes);
app.use("/doctor", doctorRoutes);
app.use("/admin", adminRoutes);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () =>
{
    console.log(`Server running on port ${PORT}`);
});
