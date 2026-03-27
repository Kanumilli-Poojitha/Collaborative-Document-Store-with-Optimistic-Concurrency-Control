const mongoose = require("mongoose");

const RevisionSchema = new mongoose.Schema(
	{
		version: {
			type: Number,
			required: true,
			min: 1,
		},
		updatedAt: {
			type: Date,
			required: true,
			default: Date.now,
		},
		authorId: {
			type: String,
			default: null,
		},
		contentDiff: {
			type: String,
			default: "",
		},
	},
	{ _id: false }
);

const DocumentSchema = new mongoose.Schema(
	{
		slug: {
			type: String,
			required: true,
			trim: true,
		},
		title: {
			type: String,
			required: true,
			trim: true,
		},
		content: {
			type: String,
			required: true,
		},
		version: {
			type: Number,
			required: true,
			default: 1,
			min: 1,
		},
		tags: {
			type: [String],
			default: [],
		},
		metadata: {
			author: {
				id: {
					type: String,
					default: null,
				},
				name: {
					type: String,
					required: true,
					trim: true,
				},
				email: {
					type: String,
					default: null,
					trim: true,
				},
			},
			createdAt: {
				type: Date,
				required: true,
				default: Date.now,
			},
			updatedAt: {
				type: Date,
				required: true,
				default: Date.now,
			},
			wordCount: {
				type: Number,
				required: true,
				default: 0,
				min: 0,
			},
		},
		revision_history: {
			type: [RevisionSchema],
			default: [],
		},
	},
	{
		collection: "documents",
		minimize: false,
	}
);

DocumentSchema.index({ slug: 1 }, { unique: true });
DocumentSchema.index({ title: "text", content: "text" });

module.exports = mongoose.models.Document || mongoose.model("Document", DocumentSchema);
