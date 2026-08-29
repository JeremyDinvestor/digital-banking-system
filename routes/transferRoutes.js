const express = require("express");
const router = express.Router();
const { authenticateToken } = require("../middleware/authMiddleware");
const {
  nameEnquiry,
  transferFunds,
  getTransactionHistory,
  getAccountDetails,
  getAccountBalance,
  getTransactionStatus,
} = require("../controllers/transferController");

// Name Enquiry
router.post("/name-enquiry", authenticateToken, nameEnquiry);

// Funds Transfer (Intra & Inter Bank)
router.post("/transfer", authenticateToken, transferFunds);

// Balance Check
router.get("/balance/:accountNumber", authenticateToken, getAccountBalance);

// Account Details
router.get("/account/:accountNumber", authenticateToken, getAccountDetails);

// Transaction History
router.get("/history/:accountNumber", authenticateToken, getTransactionHistory);

// Transaction Status Check
router.get("/status/:transactionId", authenticateToken, getTransactionStatus);

module.exports = router;
