require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const dns = require("dns");

const customerRoutes = require("./routes/customerRoutes");
const accountRoutes = require("./routes/accountRoutes");
const transferRoutes = require("./routes/transferRoutes");

// Force Node.js to use Google's Public DNS to fix querySrv ECONNREFUSED issues
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const app = express();

// Parse JSON request bodies
app.use(express.json());

// API Routes
app.use("/api/customers", customerRoutes);
app.use("/api/accounts", accountRoutes);
app.use("/api/transfers", transferRoutes);

// Health check endpoint
app.get("/", (req, res) => {
  res.json({
    message: "Digital Banking System API is running",
  });
});

const PORT = process.env.PORT || 3000;

// Connect to MongoDB Atlas first, then start express server
mongoose
  .connect(process.env.MONGO_URI, {
    serverSelectionTimeoutMS: 10000,
  })
  .then(() => {
    console.log("✅ Connected to MongoDB Atlas successfully!");

    app.listen(PORT, () => {
      console.log(`🚀 Server running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("❌ MongoDB connection error:", err.message);
    process.exit(1);
  });
