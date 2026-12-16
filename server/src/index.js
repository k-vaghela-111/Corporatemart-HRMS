"use strict";
require("dotenv/config");
const db_1 = require("./lib/db");
const app = require("./app");

const PORT = Number(process.env.PORT || 5000);

if (require.main === module) {
    (0, db_1.connectDB)()
        .then(() => {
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
