const slugify = require("slugify");
const Document = require("../models/Document");

const TAG_POOL = [
	"mongodb",
	"api",
	"guide",
	"backend",
	"nodejs",
	"express",
	"docker",
	"search",
	"analytics",
	"concurrency",
	"schema",
	"migration",
];

const TITLE_PREFIXES = [
	"Practical",
	"Comprehensive",
	"Modern",
	"Advanced",
	"Production-Ready",
	"Scalable",
	"Hands-On",
	"Field Guide to",
];

const TITLE_TOPICS = [
	"MongoDB Indexing",
	"REST API Design",
	"Conflict Resolution",
	"Document Versioning",
	"Schema Evolution",
	"Full-Text Search",
	"Aggregation Pipelines",
	"Docker Deployment",
	"Node.js Performance",
	"Collaborative Editing",
	"Data Modeling",
	"Observability",
];

const CONTENT_SENTENCES = [
	"This guide explains core design decisions and practical implementation details.",
	"The system favors predictable behavior under concurrent write workloads.",
	"Each endpoint is optimized for readability, maintainability, and performance.",
	"A robust indexing strategy improves search latency and relevance ranking.",
	"Document metadata enables analytics, audits, and governance workflows.",
	"Background jobs should process data in batches to limit resource pressure.",
	"Versioned updates help prevent lost writes in collaborative environments.",
	"Meaningful logging allows fast diagnostics and safer production operations.",
	"Containerized deployment ensures reproducible environments across machines.",
	"Schema evolution should preserve backward compatibility during rollout.",
];

function pickRandom(array) {
	const index = Math.floor(Math.random() * array.length);
	return array[index];
}

function pickRandomTags() {
	const copy = [...TAG_POOL];
	copy.sort(() => Math.random() - 0.5);
	const count = 2 + Math.floor(Math.random() * 3);
	return copy.slice(0, count);
}

function buildTitle(i) {
	const prefix = pickRandom(TITLE_PREFIXES);
	const topic = pickRandom(TITLE_TOPICS);
	return prefix + " " + topic + " " + (i + 1);
}

function buildContent() {
	const paragraphCount = 2 + Math.floor(Math.random() * 3);
	const lines = [];

	for (let p = 0; p < paragraphCount; p += 1) {
		const sentenceCount = 3 + Math.floor(Math.random() * 4);
		const sentences = [];

		for (let s = 0; s < sentenceCount; s += 1) {
			sentences.push(pickRandom(CONTENT_SENTENCES));
		}

		lines.push(sentences.join(" "));
	}

	return lines.join("\n\n");
}

function buildAuthor(i) {
	const number = i + 1;
	return {
		id: "user-" + number,
		name: "Author " + number,
		email: "author" + number + "@example.com",
	};
}

async function seedDocuments(totalDocuments = 1000) {
	await Document.syncIndexes();

	const existingCount = await Document.estimatedDocumentCount();

	if (existingCount > 0) {
		console.log("Seed skipped: documents collection already has data.");
		return { insertedCount: 0, skipped: true };
	}

	const now = new Date();
	const oldSchemaCount = Math.floor(totalDocuments * 0.1);
	const docs = [];

	for (let i = 0; i < totalDocuments; i += 1) {
		const title = buildTitle(i);
		const content = buildContent();
		const slug = slugify(title, { lower: true, strict: true }) + "-" + (i + 1);
		const tags = pickRandomTags();
		const wordCount = content.trim().split(/\s+/).length;
		const author = buildAuthor(i);

		const metadata = {
			createdAt: now,
			updatedAt: now,
			wordCount,
		};

		if (i < oldSchemaCount) {
			metadata.author = author.name;
		} else {
			metadata.author = author;
		}

		docs.push({
			slug,
			title,
			content,
			version: 1,
			tags,
			metadata,
			revision_history: [
				{
					version: 1,
					updatedAt: now,
					authorId: author.id,
					contentDiff: "Initial document creation",
				},
			],
		});
	}

	await Document.collection.insertMany(docs, { ordered: false });
	console.log("Seed completed. Inserted documents: " + docs.length);

	return { insertedCount: docs.length, skipped: false };
}

module.exports = seedDocuments;

if (require.main === module) {
	seedDocuments(1000)
		.then(() => {
			console.log("Seed script finished.");
			process.exit(0);
		})
		.catch((error) => {
			console.error("Seed script failed:", error);
			process.exit(1);
		});
}
