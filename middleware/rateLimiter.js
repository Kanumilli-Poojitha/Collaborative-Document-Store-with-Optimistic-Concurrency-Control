const rateLimit = require("express-rate-limit");

const windowMs = Number(process.env.RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000);
const max = Number(process.env.RATE_LIMIT_MAX || 300);

const documentsRateLimiter = rateLimit({
	windowMs,
	max,
	standardHeaders: true,
	legacyHeaders: false,
	message: {
		success: false,
		error: {
			message: "Too many requests. Please try again later.",
		},
	},
});

module.exports = {
	documentsRateLimiter,
};
