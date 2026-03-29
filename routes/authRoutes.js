const express = require("express");
const router = express.Router();
const multer = require("multer"); // <--- IMPORT MULTER
const authenticateSession = require("../middleware/authMiddleware");
const {
  sendOtp,
  resetPassword,
  getUserProfile,
  updateAbout,
  getFullProfile,
  updateAvatar,
  updateCssUrl,
} = require("../controllers/authController");

// --- CONFIGURE MULTER (Needed for file uploads) ---
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
});

// Define Routes
router.post("/send-otp", sendOtp);
router.post("/reset-password", resetPassword);

router.get("/full-profile", authenticateSession, getFullProfile);

// --- ADD THIS MISSING ROUTE ---
router.post(
  "/update-avatar",
  authenticateSession,
  upload.single("avatar"), // Middleare to process the file
  updateAvatar,
);
router.put("/update-about", authenticateSession, updateAbout);
router.put("/update-cssurl", authenticateSession, updateCssUrl);

module.exports = router;
