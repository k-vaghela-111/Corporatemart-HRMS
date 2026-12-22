"use strict";
const path_1 = require("path");
require("dotenv").config({ path: (0, path_1.resolve)(__dirname, "../.env") });
const db_1 = require("./lib/db");
const sunday_attendance_1 = require("./lib/sunday-attendance");
const pagarguru_1 = require("./lib/pagarguru");
const app = require("./app");

process.on("unhandledRejection", (err) => {
    console.error("Unhandled promise rejection:", err);
});

const PORT = Number(process.env.PORT || 5000);

if (require.main === module) {
    (0, db_1.connectDB)()
        .then(() => {
        (0, sunday_attendance_1.startSundayAttendanceScheduler)();
        (0, pagarguru_1.startPagarGuruDailyScheduler)();
        app.listen(PORT, () => {
            console.log(`HR & Payroll Express API listening on http://localhost:${PORT}`);
        });
    })
        .catch((err) => {
        console.error("Failed to connect to MongoDB:", err);
        process.exit(1);
    });
}

module.exports = app;
