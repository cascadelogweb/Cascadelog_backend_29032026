const express = require("express");
const router = express.Router();
const authenticateSession = require("../middleware/authMiddleware");
const { getAllUsers, deleteUser, getGlobalActivity, updateActivity, deleteActivity, toggleUserBlock, toggleActivityVisibility } = require("../controllers/adminController");

const isAdmin = (req, res, next) => {
    try {
        const userRole = (req.user?.role || '').toLowerCase();
        if (!req.user || userRole !== 'admin') {
            const userEmail = req.user?.email || 'Unknown';
            console.warn(`[ADMIN-AUTH] ACCESS REJECTED: ${userEmail} (Role: ${userRole || 'None'})`);
            return res.status(403).json({ error: "Access denied. Admin only." });
        }
        console.log(`[ADMIN-AUTH] ACCESS GRANTED: ${req.user.email} (Role: ${userRole})`);
        next();
    } catch (e) {
        console.error("[ADMIN-AUTH] Middleware Crash:", e.message);
        res.status(500).json({ error: "Internal Auth Error" });
    }
};

const multer = require("multer");
const storage = multer.memoryStorage();
const upload = multer({
    storage: storage,
    limits: { fileSize: 2 * 1024 * 1024 },
});

router.get("/users", authenticateSession, isAdmin, getAllUsers);
router.get("/activity", authenticateSession, isAdmin, getGlobalActivity);
router.put("/activity/:id", authenticateSession, isAdmin, upload.fields([{ name: "html" }, { name: "css" }, { name: "js" }]), updateActivity);
router.put("/activity-visibility/:id", authenticateSession, isAdmin, toggleActivityVisibility);
router.put("/user-block/:id", authenticateSession, isAdmin, toggleUserBlock);
router.delete("/activity/:id", authenticateSession, isAdmin, deleteActivity);
router.delete("/user/:id", authenticateSession, isAdmin, deleteUser);

module.exports = router;
