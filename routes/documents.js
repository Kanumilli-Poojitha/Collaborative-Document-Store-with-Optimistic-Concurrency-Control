const express = require("express");
const documentController = require("../controllers/documentController");

const router = express.Router();

router.get("/", documentController.listDocuments);
router.get("/:slug", documentController.getDocumentBySlug);
router.post("/", documentController.createDocument);
router.get("/:id/history", documentController.getDocumentHistory);
router.put("/:id", documentController.updateDocumentWithOcc);
router.post("/:id/simulate-conflict", documentController.simulateConflict);
router.delete("/:id", documentController.deleteDocument);

module.exports = router;
