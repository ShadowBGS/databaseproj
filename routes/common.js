const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');
const { authMiddleware } = require('../middleware/auth');

// GET /api/careers - Get all career paths
router.get('/', authMiddleware, async (req, res) => {
    try {
        const [careers] = await pool.query('SELECT * FROM CareerPaths ORDER BY CareerName');
        res.json({ success: true, data: careers });
    } catch (error) {
        console.error('Error fetching careers:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error fetching careers' 
        });
    }
});

// GET /api/careers/:careerId/opportunities
router.get('/:careerId/opportunities', authMiddleware, async (req, res) => {
    try {
        const { careerId } = req.params;

        const [opportunities] = await pool.query(`
            SELECT 
                o.*,
                cp.CareerName
            FROM Opportunities o
            JOIN CareerPaths cp ON o.CareerID = cp.CareerID
            WHERE o.CareerID = ? AND o.Deadline >= CURDATE()
            ORDER BY o.Deadline ASC
        `, [careerId]);

        res.json({ success: true, data: opportunities });
    } catch (error) {
        console.error('Error fetching opportunities:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error fetching opportunities' 
        });
    }
});

// GET /api/counselors/list - Get all counselors (for booking)
router.get('/counselors/list', authMiddleware, async (req, res) => {
    try {
        const [counselors] = await pool.query('SELECT * FROM Counselors ORDER BY Name');
        res.json({ success: true, data: counselors });
    } catch (error) {
        console.error('Error fetching counselors:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error fetching counselors' 
        });
    }
});

module.exports = router;
