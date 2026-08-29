const jwt = require("jsonwebtoken");

const authenticateToken = (req, res, next) => {
  const secret = process.env.JWT_SECRET;

  if (!secret) {
    console.error(
      "CRITICAL ERROR: JWT_SECRET is not defined in environment variables.",
    );
    return res.status(500).json({
      message: "Internal server configuration error",
    });
  }

  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({
      message: "Access token missing or unauthorized",
    });
  }

  try {
    const decoded = jwt.verify(token, secret);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(403).json({
      message: "Invalid or expired token",
    });
  }
};

module.exports = { authenticateToken };
