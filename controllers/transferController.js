const axios = require("axios");
const Account = require("../models/Account");
const Customer = require("../models/Customer");
const Transaction = require("../models/Transaction");

// Helper function to fetch NIBSS Auth Token dynamically
const getNibssToken = async () => {
  const baseUrl = process.env.NIBSS_BASE_URL;
  const apiKey = process.env.NIBSS_API_KEY;
  const apiSecret = process.env.NIBSS_API_SECRET;

  const authPayloads = [
    { apiKey, apiSecret },
    { client_id: apiKey, client_secret: apiSecret },
    { email: apiKey, password: apiSecret },
  ];

  const authEndpoints = [
    "/api/auth/token",
    "/api/auth/login",
    "/api/login",
    "/api/token",
  ];

  for (const endpoint of authEndpoints) {
    for (const payload of authPayloads) {
      try {
        const response = await axios.post(`${baseUrl}${endpoint}`, payload);
        const token =
          response.data?.token ||
          response.data?.accessToken ||
          response.data?.data?.token;

        if (token) {
          return token;
        }
      } catch (err) {
        // Continue checking endpoints
      }
    }
  }

  throw new Error("Unable to authenticate with NIBSS servers.");
};

// 1. Name Enquiry Endpoint (Public to authenticated users)
const nameEnquiry = async (req, res) => {
  try {
    const { accountNumber } = req.body;

    if (!accountNumber) {
      return res.status(400).json({ message: "accountNumber is required" });
    }

    const account = await Account.findOne({ accountNumber }).populate(
      "customer",
      "firstName lastName email",
    );

    if (!account) {
      return res.status(404).json({ message: "Account number not found" });
    }

    res.status(200).json({
      message: "Account resolved successfully",
      accountDetails: {
        accountNumber: account.accountNumber,
        accountName: `${account.customer.firstName} ${account.customer.lastName}`,
        bankName: account.bankName,
        bankCode: account.bankCode,
      },
    });
  } catch (error) {
    res.status(500).json({
      message: "Name enquiry failed",
      error: error.message,
    });
  }
};

// 2. Funds Transfer Endpoint (Handles Intra-Bank and Inter-Bank)
const transferFunds = async (req, res) => {
  try {
    const { fromAccountNumber, toAccountNumber, amount, narration, bankCode } =
      req.body;

    if (!fromAccountNumber || !toAccountNumber || !amount) {
      return res.status(400).json({
        message: "fromAccountNumber, toAccountNumber, and amount are required",
      });
    }

    if (amount <= 0) {
      return res.status(400).json({
        message: "Transfer amount must be greater than zero",
      });
    }

    // Find sender account
    const senderAccount = await Account.findOne({
      accountNumber: fromAccountNumber,
    });

    if (!senderAccount) {
      return res.status(404).json({ message: "Sender account not found" });
    }

    // Ownership Check
    if (senderAccount.customer.toString() !== req.user.customerId) {
      return res.status(403).json({
        message:
          "Unauthorized: You can only transfer funds from your own account",
      });
    }

    // Check balance
    if (senderAccount.balance < amount) {
      return res.status(400).json({ message: "Insufficient balance" });
    }

    const MY_BANK_CODE = process.env.BANK_CODE || "727";
    const isIntraBank = !bankCode || bankCode === MY_BANK_CODE;

    const transactionId = `TRX-${Date.now()}-${Math.floor(
      1000 + Math.random() * 9000,
    )}`;

    if (isIntraBank) {
      // ---------------- INTRA-BANK TRANSFER ----------------
      if (fromAccountNumber === toAccountNumber) {
        return res.status(400).json({
          message: "Cannot transfer funds to the same account",
        });
      }

      const recipientAccount = await Account.findOne({
        accountNumber: toAccountNumber,
      });

      if (!recipientAccount) {
        return res
          .status(404)
          .json({ message: "Recipient account not found in JER Bank" });
      }

      senderAccount.balance -= Number(amount);
      recipientAccount.balance += Number(amount);

      await senderAccount.save();
      await recipientAccount.save();

      const transaction = await Transaction.create({
        transactionId,
        customer: req.user.customerId,
        from: fromAccountNumber,
        to: toAccountNumber,
        amount: Number(amount),
        status: "SUCCESS",
        type: "INTRA_BANK",
        narration: narration || "Intra-bank Transfer",
      });

      return res.status(200).json({
        message: "Transfer successful",
        transaction: {
          transactionId: transaction.transactionId,
          from: transaction.from,
          to: transaction.to,
          amount: transaction.amount,
          status: transaction.status,
          type: transaction.type,
          senderNewBalance: senderAccount.balance,
          createdAt: transaction.createdAt,
        },
      });
    } else {
      // ---------------- INTER-BANK TRANSFER (NIBSS) ----------------
      let nibssToken;
      try {
        nibssToken = await getNibssToken();
      } catch (authError) {
        return res.status(401).json({
          message:
            "Inter-bank transfer failed: Could not authenticate with NIBSS",
          error: authError.message,
        });
      }

      // Deduct funds provisionally
      senderAccount.balance -= Number(amount);
      await senderAccount.save();

      try {
        const response = await axios.post(
          `${process.env.NIBSS_BASE_URL}/api/transfer`,
          {
            from: fromAccountNumber,
            to: toAccountNumber,
            amount: Number(amount),
            bankCode: bankCode,
            narration: narration || "Inter-bank Transfer",
          },
          {
            headers: {
              Authorization: `Bearer ${nibssToken}`,
            },
          },
        );

        const transaction = await Transaction.create({
          transactionId:
            response.data?.transactionId ||
            response.data?.reference ||
            transactionId,
          customer: req.user.customerId,
          from: fromAccountNumber,
          to: `${toAccountNumber} (${bankCode})`,
          amount: Number(amount),
          status: "SUCCESS",
          type: "INTER_BANK",
          narration: narration || "Inter-bank Transfer",
        });

        return res.status(200).json({
          message: "Inter-bank transfer successful",
          transaction: {
            transactionId: transaction.transactionId,
            from: transaction.from,
            to: transaction.to,
            amount: transaction.amount,
            status: transaction.status,
            type: transaction.type,
            senderNewBalance: senderAccount.balance,
            createdAt: transaction.createdAt,
          },
        });
      } catch (nibssError) {
        // Rollback balance if external call fails
        senderAccount.balance += Number(amount);
        await senderAccount.save();

        console.error(
          "Inter-bank transfer error:",
          nibssError.response?.status,
          nibssError.response?.data || nibssError.message,
        );

        return res.status(nibssError.response?.status || 500).json({
          message: "Inter-bank transfer failed",
          error: nibssError.response?.data || nibssError.message,
        });
      }
    }
  } catch (error) {
    console.error("Transfer error:", error);
    return res.status(500).json({
      message: "Transfer failed",
      error: error.message,
    });
  }
};

// 3. Fetch Transaction History (Ownership Enforced)
const getTransactionHistory = async (req, res) => {
  try {
    const { accountNumber } = req.params;

    if (!accountNumber) {
      return res
        .status(400)
        .json({ message: "accountNumber parameter is required" });
    }

    const account = await Account.findOne({ accountNumber });
    if (!account) {
      return res.status(404).json({ message: "Account not found" });
    }

    if (account.customer.toString() !== req.user.customerId) {
      return res.status(403).json({
        message: "Unauthorized: You can only view your own transaction history",
      });
    }

    const transactions = await Transaction.find({
      $or: [{ from: accountNumber }, { to: accountNumber }],
    }).sort({ createdAt: -1 });

    res.status(200).json({
      message: "Transaction history retrieved successfully",
      count: transactions.length,
      transactions,
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch transaction history",
      error: error.message,
    });
  }
};

// 4. Get Account Balance & Details (Ownership Enforced)
const getAccountDetails = async (req, res) => {
  try {
    const { accountNumber } = req.params;

    const account = await Account.findOne({ accountNumber }).populate(
      "customer",
      "firstName lastName email phone",
    );

    if (!account) {
      return res.status(404).json({ message: "Account not found" });
    }

    const accountOwnerId = account.customer._id
      ? account.customer._id.toString()
      : account.customer.toString();

    if (accountOwnerId !== req.user.customerId) {
      return res.status(403).json({
        message: "Unauthorized: You can only view your own account details",
      });
    }

    res.status(200).json({
      message: "Account details retrieved successfully",
      account: {
        accountNumber: account.accountNumber,
        bankName: account.bankName,
        bankCode: account.bankCode,
        balance: account.balance,
        customer: account.customer,
        createdAt: account.createdAt,
      },
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch account details",
      error: error.message,
    });
  }
};

// 5. Explicit Account Balance Check (Ownership Enforced)
const getAccountBalance = async (req, res) => {
  try {
    const { accountNumber } = req.params;

    const account = await Account.findOne({ accountNumber });

    if (!account) {
      return res.status(404).json({ message: "Account not found" });
    }

    if (account.customer.toString() !== req.user.customerId) {
      return res.status(403).json({
        message: "Unauthorized: You can only view your own balance",
      });
    }

    res.status(200).json({
      message: "Account balance retrieved successfully",
      accountNumber: account.accountNumber,
      balance: account.balance,
      currency: "NGN",
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch account balance",
      error: error.message,
    });
  }
};

// 6. Transaction Status Check by Transaction ID (Ownership Enforced)
const getTransactionStatus = async (req, res) => {
  try {
    const { transactionId } = req.params;

    const transaction = await Transaction.findOne({ transactionId });

    if (!transaction) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    if (transaction.customer.toString() !== req.user.customerId) {
      return res.status(403).json({
        message:
          "Unauthorized: You can only view status of your own transactions",
      });
    }

    res.status(200).json({
      message: "Transaction status retrieved successfully",
      transaction: {
        transactionId: transaction.transactionId,
        status: transaction.status,
        amount: transaction.amount,
        from: transaction.from,
        to: transaction.to,
        type: transaction.type,
        createdAt: transaction.createdAt,
      },
    });
  } catch (error) {
    res.status(500).json({
      message: "Failed to fetch transaction status",
      error: error.message,
    });
  }
};

module.exports = {
  nameEnquiry,
  transferFunds,
  getTransactionHistory,
  getAccountDetails,
  getAccountBalance,
  getTransactionStatus,
};
