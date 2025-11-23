const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const { pool } = require('../config/database');
const { authMiddleware, authorize } = require('../middleware/auth');

// GET /api/admin/stats - Dashboard statistics
router.get('/stats', authMiddleware, authorize('Admin'), async (req, res) => {
    try {
        const [students] = await pool.query('SELECT COUNT(*) as count FROM Students');
        const [counselors] = await pool.query('SELECT COUNT(*) as count FROM Counselors');
        const [sessions] = await pool.query('SELECT COUNT(*) as count FROM CounselingSessions');
        const [opportunities] = await pool.query('SELECT COUNT(*) as count FROM Opportunities WHERE Deadline >= CURDATE()');

        res.json({
            success: true,
            data: {
                students: students[0].count,
                counselors: counselors[0].count,
                sessions: sessions[0].count,
                activeOpportunities: opportunities[0].count
            }
        });
    } catch (error) {
        console.error('Error fetching stats:', error);
        res.status(500).json({ success: false, message: 'Error fetching statistics' });
    }
});

// GET /api/admin/users - Get all users
router.get('/users', authMiddleware, authorize('Admin'), async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const offset = (page - 1) * limit;

        const [users] = await pool.query(`
            SELECT 
                u.UserID,
                u.Username,
                u.Role,
                u.IsActive,
                u.CreatedAt,
                CASE 
                    WHEN u.Role = 'Student' THEN s.FullName
                    WHEN u.Role = 'Counselor' THEN c.Name
                    ELSE 'Admin User'
                END AS FullName,
                CASE 
                    WHEN u.Role = 'Student' THEN s.Email
                    WHEN u.Role = 'Counselor' THEN c.Email
                    ELSE NULL
                END AS Email
            FROM Users u
            LEFT JOIN Students s ON u.UserID = s.UserID
            LEFT JOIN Counselors c ON u.UserID = c.UserID
            ORDER BY u.CreatedAt DESC
            LIMIT ? OFFSET ?
        `, [limit, offset]);

        const [countResult] = await pool.query('SELECT COUNT(*) as total FROM Users');
        const total = countResult[0].total;

        res.json({ 
            success: true, 
            data: users,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error('Error fetching users:', error);
        res.status(500).json({ success: false, message: 'Error fetching users' });
    }
});

// POST /api/admin/counselor - Add new counselor
router.post('/counselor', authMiddleware, authorize('Admin'), async (req, res) => {
    try {
        const { username, password, name, specialty, email, phone } = req.body;
        
        const hashedPassword = await bcrypt.hash(password, 10);
        
        const [result] = await pool.query(
            'CALL RegisterCounselor(?, ?, ?, ?, ?, ?)',
            [username, hashedPassword, name, specialty, email, phone]
        );

        res.json({ success: true, message: 'Counselor added successfully', data: result[0][0] });
    } catch (error) {
        console.error('Error adding counselor:', error);
        res.status(500).json({ success: false, message: 'Error adding counselor' });
    }
});

// GET /api/admin/careers - Get all career paths
router.get('/careers', authMiddleware, authorize('Admin'), async (req, res) => {
    try {
        const [careers] = await pool.query('SELECT * FROM CareerPaths ORDER BY CareerName');
        res.json({ success: true, data: careers });
    } catch (error) {
        console.error('Error fetching careers:', error);
        res.status(500).json({ success: false, message: 'Error fetching careers' });
    }
});

// POST /api/admin/career - Add new career path
router.post('/career', authMiddleware, authorize('Admin'), async (req, res) => {
    try {
        const { careerName, description, requiredSkills } = req.body;
        
        await pool.query(
            'INSERT INTO CareerPaths (CareerName, Description, RequiredSkills) VALUES (?, ?, ?)',
            [careerName, description, requiredSkills]
        );

        res.json({ success: true, message: 'Career path added successfully' });
    } catch (error) {
        console.error('Error adding career:', error);
        res.status(500).json({ success: false, message: 'Error adding career path' });
    }
});

// GET /api/admin/opportunities - Get all opportunities
router.get('/opportunities', authMiddleware, authorize('Admin'), async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const offset = (page - 1) * limit;

        const [opportunities] = await pool.query(`
            SELECT o.*, cp.CareerName
            FROM Opportunities o
            JOIN CareerPaths cp ON o.CareerID = cp.CareerID
            ORDER BY o.Deadline DESC
            LIMIT ? OFFSET ?
        `, [limit, offset]);

        const [countResult] = await pool.query('SELECT COUNT(*) as total FROM Opportunities');
        const total = countResult[0].total;

        res.json({ 
            success: true, 
            data: opportunities,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error('Error fetching opportunities:', error);
        res.status(500).json({ success: false, message: 'Error fetching opportunities' });
    }
});

// POST /api/admin/opportunity - Add new opportunity
router.post('/opportunity', authMiddleware, authorize('Admin'), async (req, res) => {
    try {
        const { careerID, companyName, position, requirements, deadline } = req.body;
        
        await pool.query(
            'INSERT INTO Opportunities (CareerID, CompanyName, Position, Requirements, Deadline) VALUES (?, ?, ?, ?, ?)',
            [careerID, companyName, position, requirements, deadline]
        );

        res.json({ success: true, message: 'Opportunity posted successfully' });
    } catch (error) {
        console.error('Error adding opportunity:', error);
        res.status(500).json({ success: false, message: 'Error posting opportunity' });
    }
});

// PUT /api/admin/user/:userId/toggle - Toggle user active status
router.put('/user/:userId/toggle', authMiddleware, authorize('Admin'), async (req, res) => {
    try {
        const { userId } = req.params;
        
        await pool.query(
            'UPDATE Users SET IsActive = NOT IsActive WHERE UserID = ?',
            [userId]
        );

        res.json({ success: true, message: 'User status updated successfully' });
    } catch (error) {
        console.error('Error toggling user status:', error);
        res.status(500).json({ success: false, message: 'Error updating user status' });
    }
});

// GET /api/admin/reports/overview - System overview report
router.get('/reports/overview', authMiddleware, authorize('Admin'), async (req, res) => {
    try {
        const [careerStats] = await pool.query(`
            SELECT 
                cp.CareerName,
                COUNT(DISTINCT cr.RecommendationID) as RecommendationCount,
                COUNT(DISTINCT o.OpportunityID) as OpportunityCount,
                COUNT(DISTINCT oa.ApplicationID) as ApplicationCount
            FROM CareerPaths cp
            LEFT JOIN CareerRecommendations cr ON cp.CareerID = cr.CareerID
            LEFT JOIN Opportunities o ON cp.CareerID = o.CareerID
            LEFT JOIN OpportunityApplications oa ON o.OpportunityID = oa.OpportunityID
            GROUP BY cp.CareerID
            ORDER BY RecommendationCount DESC
        `);

        const [sessionStats] = await pool.query(`
            SELECT 
                c.Name as CounselorName,
                COUNT(cs.SessionID) as TotalSessions,
                SUM(CASE WHEN cs.Status = 'Completed' THEN 1 ELSE 0 END) as CompletedSessions,
                SUM(CASE WHEN cs.Status = 'Scheduled' THEN 1 ELSE 0 END) as ScheduledSessions
            FROM Counselors c
            LEFT JOIN CounselingSessions cs ON c.CounselorID = cs.CounselorID
            GROUP BY c.CounselorID
        `);

        res.json({
            success: true,
            data: {
                careerStats,
                sessionStats
            }
        });
    } catch (error) {
        console.error('Error generating report:', error);
        res.status(500).json({ success: false, message: 'Error generating report' });
    }
});

module.exports = router;
