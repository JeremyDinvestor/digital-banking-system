const axios = require("axios");
const jwt = require("jsonwebtoken");
const Customer = require("../models/Customer");
const { getNibssToken } = require("../services/nibssService");

// 1. Onboard Customer (NIBSS KYC Validation)
const onboardCustomer = async (req, res) => {
  try {
    const { firstName, lastName, email, phone, kycType, kycId, dateOfBirth } =
      req.body;

    if (
      !firstName ||
      !lastName ||
      !email ||
      !phone ||
      !kycType ||
      !kycId ||
      !dateOfBirth
    ) {
      return res.status(400).json({
        message: "All fields are required",
      });
    }

    if (!["bvn", "nin"].includes(kycType.toLowerCase())) {
      return res.status(400).json({
        message: "kycType must be either bvn or nin",
      });
    }

    const existingCustomer = await Customer.findOne({
      $or: [{ email }, { kycId }],
    });

    if (existingCustomer) {
      return res.status(409).json({
        message: "Customer already exists",
      });
    }

    const token = await getNibssToken();

    const endpoint =
      kycType.toLowerCase() === "bvn" ? "/api/validateBvn" : "/api/validateNin";

    const response = await axios.post(
      `${process.env.NIBSS_BASE_URL}${endpoint}`,
      {
        [kycType.toLowerCase()]: kycId,
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    // Extract identity cleanly (handles response object or root data)
    const identity =
      response.data.response || response.data.data || response.data;

    if (!identity || !identity.firstName) {
      return res.status(400).json({
        message: `${kycType.toUpperCase()} verification failed`,
      });
    }

    const customer = await Customer.create({
      firstName: identity.firstName || firstName,
      lastName: identity.lastName || lastName,
      email,
      phone,
      kycType: kycType.toLowerCase(),
      kycId,
      dateOfBirth: identity.dob || dateOfBirth,
      isVerified: true,
    });

    res.status(201).json({
      message: "Customer onboarded successfully",
      customer,
    });
  } catch (error) {
    res.status(error.response?.status || 500).json({
      message: "Customer onboarding failed",
    });
  }
};

// 2. Customer Login (JWT Generation)
const loginCustomer = async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({
        message: "Email is required",
      });
    }

    const customer = await Customer.findOne({
      email: email.toLowerCase(),
    });

    if (!customer) {
      return res.status(404).json({
        message: "Customer not found",
      });
    }

    if (!customer.isVerified) {
      return res.status(403).json({
        message: "Customer is not verified",
      });
    }

    // Issue customer JWT token strictly from process.env
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      console.error(
        "CRITICAL ERROR: JWT_SECRET is not defined in environment variables.",
      );
      return res.status(500).json({
        message: "Internal server configuration error",
      });
    }

    const token = jwt.sign({ customerId: customer._id }, secret, {
      expiresIn: "1h",
    });

    res.status(200).json({
      message: "Login successful",
      token,
      customer: {
        id: customer._id,
        firstName: customer.firstName,
        lastName: customer.lastName,
        email: customer.email,
      },
    });
  } catch (error) {
    res.status(500).json({
      message: "Login failed",
    });
  }
};

module.exports = {
  onboardCustomer,
  loginCustomer,
};
