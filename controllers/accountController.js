const axios = require("axios");
const Account = require("../models/Account");
const Customer = require("../models/Customer");
const { getNibssToken } = require("../services/nibssService");

const createAccount = async (req, res) => {
  try {
    const { customerId } = req.body;

    if (!customerId) {
      return res.status(400).json({ message: "customerId is required" });
    }

    const customer = await Customer.findById(customerId);
    if (!customer) {
      return res.status(404).json({ message: "Customer not found" });
    }

    const existingAccount = await Account.findOne({ customer: customerId });
    if (existingAccount) {
      return res
        .status(400)
        .json({ message: "Customer already has an account" });
    }

    const token = await getNibssToken();

    // Format DOB to YYYY-MM-DD
    const formattedDob = new Date(customer.dateOfBirth)
      .toISOString()
      .split("T")[0];

    // NIBSS expects kycType, kycId (or kycID), and dob/dateOfBirth
    const nibssPayload = {
      kycType: customer.kycType.toLowerCase(),
      kycId: customer.kycId,
      kycID: customer.kycId,
      dob: formattedDob,
      dateOfBirth: formattedDob,
    };

    const nibssResponse = await axios.post(
      `${process.env.NIBSS_BASE_URL}/api/account/create`,
      nibssPayload,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
    );

    const payload = nibssResponse.data;
    const data = payload.data || payload.account || payload.response || payload;

    const accountNumber =
      data.accountNumber ||
      data.account_number ||
      data.accountNo ||
      data.account_no ||
      payload.accountNumber ||
      payload.account_number;

    const bankCode =
      data.bankCode || data.bank_code || payload.bankCode || "727";

    const bankName =
      data.bankName || data.bank_name || payload.bankName || "JER Bank";

    const balance =
      data.balance !== undefined
        ? data.balance
        : payload.balance !== undefined
          ? payload.balance
          : 15000;

    if (!accountNumber) {
      return res.status(400).json({
        message: "Could not extract accountNumber from NIBSS payload",
        receivedPayload: payload,
      });
    }

    const newAccount = await Account.create({
      customer: customerId,
      accountNumber,
      bankCode,
      bankName,
      balance,
    });

    res.status(201).json({
      message: "Account created successfully",
      account: newAccount,
    });
  } catch (error) {
    console.error(
      "Account creation error:",
      error.response?.data || error.message,
    );

    res.status(error.response?.status || 500).json({
      message: "Account creation failed",
      error: error.response?.data || error.message,
    });
  }
};

module.exports = {
  createAccount,
};
