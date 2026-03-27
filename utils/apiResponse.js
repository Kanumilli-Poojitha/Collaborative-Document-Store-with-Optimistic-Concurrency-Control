function sendSuccess(res, statusCode, data) {
	return res.status(statusCode).json({
		success: true,
		data,
	});
}

function sendError(res, statusCode, message, details) {
	const payload = {
		success: false,
		error: {
			message,
		},
	};

	if (details) {
		payload.error.details = details;
	}

	return res.status(statusCode).json(payload);
}

module.exports = {
	sendSuccess,
	sendError,
};
