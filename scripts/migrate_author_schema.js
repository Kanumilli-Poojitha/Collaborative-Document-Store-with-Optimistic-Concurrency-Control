require("dotenv").config();

const connectDB = require("../config/db");
const Document = require("../models/Document");

async function migrateAuthorSchema(batchSize = 1000) {
	let totalUpdated = 0;
	let hasMore = true;

	while (hasMore) {
		const batch = await Document.find({ "metadata.author": { $type: "string" } })
			.select("_id metadata.author")
			.limit(batchSize)
			.lean();

		if (batch.length === 0) {
			hasMore = false;
			break;
		}

		const operations = batch.map((doc) => ({
			updateOne: {
				filter: { _id: doc._id, "metadata.author": { $type: "string" } },
				update: {
					$set: {
						"metadata.author": {
							id: null,
							name: String(doc.metadata.author || "").trim(),
							email: null,
						},
					},
				},
			},
		}));

		const result = await Document.bulkWrite(operations, { ordered: false });
		totalUpdated += result.modifiedCount;

		console.log(
			"Migration batch complete. Batch size=" +
				batch.length +
				", modified=" +
				result.modifiedCount +
				", totalUpdated=" +
				totalUpdated
		);
	}

	console.log("Author schema migration finished. Total updated documents: " + totalUpdated);
	return totalUpdated;
}

async function run() {
	try {
		await connectDB();
		await migrateAuthorSchema(1000);
		process.exit(0);
	} catch (error) {
		console.error("Author schema migration failed:", error);
		process.exit(1);
	}
}

if (require.main === module) {
	run();
}

module.exports = migrateAuthorSchema;
