const REQUIRED_VARS = ["PORT", "MONGO_URI", "DATABASE_NAME"];

function validateEnv() {
	const missing = REQUIRED_VARS.filter((name) => !process.env[name]);
	if (missing.length > 0) {
		throw new Error("Missing required environment variables: " + missing.join(", "));
	}
}

module.exports = {
	validateEnv,
};
