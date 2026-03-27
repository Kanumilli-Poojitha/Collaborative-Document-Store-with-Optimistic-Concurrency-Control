const { sendError } = require("../utils/apiResponse");

function notFoundHandler(_req, res) {
	return sendError(res, 404, "Route not found");
}

function errorHandler(err, _req, res, _next) {
	const statusCode = err.statusCode || 500;
	const message = err.message || "Internal Server Error";

	if (statusCode >= 500) {
		console.error(err);
	}

	return sendError(res, statusCode, message, process.env.NODE_ENV === "development" ? err.stack : undefined);
}

module.exports = {
	notFoundHandler,
	errorHandler,
};
