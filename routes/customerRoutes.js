const express = require("express");
const {
  onboardCustomer,
  loginCustomer,
} = require("../controllers/customerController");

const router = express.Router();

router.post("/onboard", onboardCustomer);
router.post("/login", loginCustomer);

module.exports = router;
