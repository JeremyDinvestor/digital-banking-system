const axios = require("axios");

const nibssApi = axios.create({
  baseURL: process.env.NIBSS_BASE_URL,
});

const getNibssToken = async () => {
  const response = await axios.post(
    `${process.env.NIBSS_BASE_URL}/api/auth/token`,
    {
      apiKey: process.env.NIBSS_API_KEY,
      apiSecret: process.env.NIBSS_API_SECRET,
    },
  );

  return response.data.token;
};

module.exports = {
  nibssApi,
  getNibssToken,
};
