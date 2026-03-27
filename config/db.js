const mongoose = require("mongoose");

async function connectDB() {
	const mongoUri = process.env.MONGO_URI;
	const databaseName = process.env.DATABASE_NAME;

	if (!mongoUri) {
		throw new Error("MONGO_URI is not set");
	}

	if (!databaseName) {
		throw new Error("DATABASE_NAME is not set");
	}

	mongoose.set("strictQuery", true);

	await mongoose.connect(mongoUri, {
		dbName: databaseName,
		serverSelectionTimeoutMS: 10000,
	});

	return mongoose.connection;
}

module.exports = connectDB;
