const mongoose = require("mongoose");
const slugify = require("slugify");
const Document = require("../models/Document");
const { sendSuccess, sendError } = require("../utils/apiResponse");
const {
	getCache,
	setCache,
	invalidateDocumentCaches,
	buildDocumentsListCacheKey,
	buildDocumentSlugCacheKey,
} = require("../utils/cache");

const MAX_CONTENT_LENGTH = 2000000;

function toPositiveInt(value, fallback) {
	const parsed = Number.parseInt(value, 10);
	if (Number.isNaN(parsed) || parsed <= 0) {
		return fallback;
	}
	return parsed;
}

function sanitizeString(value) {
	if (typeof value !== "string") {
		return "";
	}
	return value.trim();
}

function normalizeTags(tags) {
	if (!Array.isArray(tags)) {
		return [];
	}

	return [...new Set(tags.map((tag) => sanitizeString(String(tag))).filter(Boolean))];
}

function calculateWordCount(content) {
	if (!content || typeof content !== "string") {
		return 0;
	}
	const words = content.trim().match(/\S+/g);
	return words ? words.length : 0;
}

function normalizeAuthorForResponse(author) {
	if (author && typeof author === "object") {
		return {
			id: author.id ? String(author.id) : null,
			name: sanitizeString(author.name),
			email: author.email ? sanitizeString(author.email) : null,
		};
	}

	if (typeof author === "string") {
		return {
			id: null,
			name: sanitizeString(author),
			email: null,
		};
	}

	return {
		id: null,
		name: "",
		email: null,
	};
}

function normalizeDocumentForResponse(document) {
	if (!document || typeof document !== "object") {
		return document;
	}

	const normalized = { ...document };
	normalized.metadata = normalized.metadata || {};
	normalized.metadata.author = normalizeAuthorForResponse(normalized.metadata.author);
	return normalized;
}

function parseAuthorInput(author) {
	if (!author || typeof author !== "object" || Array.isArray(author)) {
		return { error: "author must be an object with fields id, name, email" };
	}

	const name = sanitizeString(author.name);
	if (!name) {
		return { error: "author.name is required" };
	}

	return {
		author: {
			id: author.id ? sanitizeString(author.id) : null,
			name,
			email: author.email ? sanitizeString(author.email) : null,
		},
	};
}

function logOccConflict(documentId) {
	console.warn("OCC conflict detected for document " + documentId);
}

async function generateUniqueSlug(title) {
	const base = slugify(title, { lower: true, strict: true, trim: true }) || "untitled-document";
	let candidate = base;

	if (!(await Document.exists({ slug: candidate }))) {
		return candidate;
	}

	for (let attempt = 0; attempt < 10; attempt += 1) {
		const suffix = Math.random().toString(36).slice(2, 8);
		candidate = base + "-" + suffix;
		if (!(await Document.exists({ slug: candidate }))) {
			return candidate;
		}
	}

	return base + "-" + Date.now().toString(36);
}

exports.listDocuments = async (req, res) => {
	try {
		const cacheKey = buildDocumentsListCacheKey(req.query || {});
		const cached = await getCache(cacheKey);
		if (cached) {
			return sendSuccess(res, 200, cached);
		}

		const page = toPositiveInt(req.query.page, 1);
		const limit = Math.min(toPositiveInt(req.query.limit, 10), 100);
		const skip = (page - 1) * limit;
		const search = sanitizeString(req.query.search);

		const filter = {};
		const projection = {};
		let sort = { "metadata.createdAt": -1 };

		if (search) {
			filter.$text = { $search: search };
			projection.score = { $meta: "textScore" };
			sort = { score: { $meta: "textScore" }, "metadata.createdAt": -1 };
		}

		const [total, docs] = await Promise.all([
			Document.countDocuments(filter),
			Document.find(filter, projection).sort(sort).skip(skip).limit(limit).lean(),
		]);

		const results = docs.map(normalizeDocumentForResponse);

		const payload = {
			total,
			page,
			limit,
			results,
		};

		await setCache(cacheKey, payload);
		return sendSuccess(res, 200, payload);
	} catch (error) {
		return sendError(res, 500, "Failed to list documents", error.message);
	}
};

exports.getDocumentBySlug = async (req, res) => {
	try {
		const slug = sanitizeString(req.params.slug);
		if (!slug) {
			return sendError(res, 400, "slug is required");
		}

		const cacheKey = buildDocumentSlugCacheKey(slug);
		const cached = await getCache(cacheKey);
		if (cached) {
			return sendSuccess(res, 200, cached);
		}

		const document = await Document.findOne({ slug }).lean();
		if (!document) {
			return sendError(res, 404, "Document not found");
		}

		const payload = normalizeDocumentForResponse(document);
		await setCache(cacheKey, payload);
		return sendSuccess(res, 200, payload);
	} catch (error) {
		return sendError(res, 500, "Failed to fetch document", error.message);
	}
};

exports.createDocument = async (req, res) => {
	try {
		const incomingAuthor = req.body.author || {
			id: req.body.authorId,
			name: req.body.authorName,
			email: req.body.authorEmail,
		};

		const title = sanitizeString(req.body.title);
		const content = typeof req.body.content === "string" ? req.body.content.trim() : "";
		const tags = normalizeTags(req.body.tags);
		const parsedAuthor = parseAuthorInput(incomingAuthor);

		if (!title) {
			return sendError(res, 400, "title is required");
		}

		if (!content) {
			return sendError(res, 400, "content is required");
		}

		if (content.length > MAX_CONTENT_LENGTH) {
			return sendError(res, 413, "content exceeds maximum allowed size");
		}

		if (parsedAuthor.error) {
			return sendError(res, 400, parsedAuthor.error);
		}

		const now = new Date();
		const slug = await generateUniqueSlug(title);
		const author = parsedAuthor.author;

		const created = await Document.create({
			slug,
			title,
			content,
			version: 1,
			tags,
			metadata: {
				author,
				createdAt: now,
				updatedAt: now,
				wordCount: calculateWordCount(content),
			},
			revision_history: [
				{
					version: 1,
					updatedAt: now,
					authorId: author.id,
					contentDiff: "Initial document creation",
				},
			],
		});

		const payload = normalizeDocumentForResponse(created.toObject());
		await invalidateDocumentCaches(payload.slug);
		return sendSuccess(res, 201, payload);
	} catch (error) {
		if (error && error.code === 11000) {
			return sendError(res, 409, "Document slug already exists");
		}
		return sendError(res, 500, "Failed to create document", error.message);
	}
};

exports.updateDocumentWithOcc = async (req, res) => {
	try {
		const { id } = req.params;

		if (!mongoose.Types.ObjectId.isValid(id)) {
			return sendError(res, 400, "Invalid document id");
		}

		if (req.body.version === undefined || req.body.version === null) {
			return sendError(res, 400, "version is required for OCC update");
		}

		const expectedVersion = Number(req.body.version);
		if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
			return sendError(res, 400, "version must be a positive integer");
		}

		const title = req.body.title !== undefined ? sanitizeString(req.body.title) : undefined;
		const content = req.body.content !== undefined ? String(req.body.content).trim() : undefined;
		const tags = req.body.tags !== undefined ? normalizeTags(req.body.tags) : undefined;

		const hasTitleUpdate = title !== undefined;
		const hasContentUpdate = content !== undefined;
		const hasTagsUpdate = tags !== undefined;

		if (!hasTitleUpdate && !hasContentUpdate && !hasTagsUpdate) {
			return sendError(res, 400, "No updatable fields provided");
		}

		if (hasTitleUpdate && !title) {
			return sendError(res, 400, "title cannot be empty");
		}

		if (hasContentUpdate) {
			if (!content) {
				return sendError(res, 400, "content cannot be empty");
			}
			if (content.length > MAX_CONTENT_LENGTH) {
				return sendError(res, 413, "content exceeds maximum allowed size");
			}
		}

		const existing = await Document.findById(id)
			.select("_id version metadata revision_history title content tags")
			.lean();

		if (!existing) {
			return sendError(res, 404, "Document not found");
		}

		const existingVersion = Number(existing.version);
		if (existingVersion !== expectedVersion) {
			logOccConflict(id);
			return sendError(res, 409, "Version conflict", {
				latest: normalizeDocumentForResponse(existing),
			});
		}

		const now = new Date();
		const updateSet = {
			"metadata.updatedAt": now,
		};

		if (hasTitleUpdate) {
			updateSet.title = title;
		}

		if (hasContentUpdate) {
			updateSet.content = content;
			updateSet["metadata.wordCount"] = calculateWordCount(content);
		}

		if (hasTagsUpdate) {
			updateSet.tags = tags;
		}

		const currentAuthor = normalizeAuthorForResponse(existing.metadata && existing.metadata.author);
		const revisionEntry = {
			version: existing.version,
			updatedAt: existing.metadata && existing.metadata.updatedAt ? existing.metadata.updatedAt : now,
			authorId: currentAuthor.id,
			contentDiff: "Document updated",
		};

		const updated = await Document.findOneAndUpdate(
			{ _id: id, version: expectedVersion },
			{
				$set: updateSet,
				$inc: { version: 1 },
				$push: {
					revision_history: {
						$each: [revisionEntry],
						$slice: -20,
					},
				},
			},
			{ new: true }
		).lean();

		if (!updated) {
			const latest = await Document.findById(id).lean();
			logOccConflict(id);
			return sendError(res, 409, "Version conflict", {
				latest: normalizeDocumentForResponse(latest),
			});
		}

		await invalidateDocumentCaches(updated.slug);
		return sendSuccess(res, 200, normalizeDocumentForResponse(updated));
	} catch (error) {
		return sendError(res, 500, "Failed to update document", error.message);
	}
};

exports.getDocumentHistory = async (req, res) => {
	try {
		const { id } = req.params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return sendError(res, 400, "Invalid document id");
		}

		const document = await Document.findById(id).select("revision_history").lean();
		if (!document) {
			return sendError(res, 404, "Document not found");
		}

		const history = [...(document.revision_history || [])].reverse();
		return sendSuccess(res, 200, {
			documentId: id,
			history,
		});
	} catch (error) {
		return sendError(res, 500, "Failed to fetch document history", error.message);
	}
};

exports.simulateConflict = async (req, res) => {
	try {
		const { id } = req.params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return sendError(res, 400, "Invalid document id");
		}

		const doc = await Document.findById(id).select("_id version metadata").lean();
		if (!doc) {
			return sendError(res, 404, "Document not found");
		}

		const baseVersion = doc.version;
		const now = new Date();
		const author = normalizeAuthorForResponse(doc.metadata && doc.metadata.author);

		const runUpdate = async (label, versionToUse) => {
			const result = await Document.findOneAndUpdate(
				{ _id: id, version: versionToUse },
				{
					$set: {
						"metadata.updatedAt": now,
						title: "Simulated " + label + " update",
					},
					$inc: { version: 1 },
					$push: {
						revision_history: {
							$each: [
								{
									version: baseVersion,
									updatedAt: now,
									authorId: author.id,
									contentDiff: "Simulated " + label + " update",
								},
							],
							$slice: -20,
						},
					},
				},
				{ new: true }
			).lean();

			if (!result) {
				const latest = await Document.findById(id).lean();
				logOccConflict(id);
				return {
					status: 409,
					body: {
						success: false,
						error: {
							message: "Version conflict",
							details: {
								latest: normalizeDocumentForResponse(latest),
							},
						},
					},
				};
			}

			return {
				status: 200,
				body: {
					success: true,
					data: normalizeDocumentForResponse(result),
				},
			};
		};

		const first = await runUpdate("first", baseVersion);
		const second = await runUpdate("second", baseVersion);

		return sendSuccess(res, 200, {
			documentId: id,
			baseVersion,
			first,
			second,
		});
	} catch (error) {
		return sendError(res, 500, "Failed to simulate OCC conflict", error.message);
	}
};

exports.deleteDocument = async (req, res) => {
	try {
		const { id } = req.params;
		if (!mongoose.Types.ObjectId.isValid(id)) {
			return sendError(res, 400, "Invalid document id");
		}

		const deleted = await Document.findByIdAndDelete(id).lean();
		if (!deleted) {
			return sendError(res, 404, "Document not found");
		}

		await invalidateDocumentCaches(deleted.slug);
		return sendSuccess(res, 200, { message: "Document deleted successfully" });
	} catch (error) {
		return sendError(res, 500, "Failed to delete document", error.message);
	}
};
