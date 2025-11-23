const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');
const { authMiddleware, authorize } = require('../middleware/auth');

// GET /api/counselors/profile
router.get('/profile', authMiddleware, authorize('Counselor'), async (req, res) => {
    try {
        const [counselors] = await pool.query(`
            SELECT 
                c.*,
                u.Username
            FROM Counselors c
            JOIN Users u ON c.UserID = u.UserID
            WHERE u.UserID = ?
        `, [req.user.userId]);

        if (counselors.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Counselor not found' 
            });
        }

        res.json({ success: true, data: counselors[0] });
    } catch (error) {
        console.error('Error fetching profile:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error fetching profile' 
        });
    }
});

// GET /api/counselors/sessions
router.get('/sessions', authMiddleware, authorize('Counselor'), async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 15;
        const offset = (page - 1) * limit;

        const [counselors] = await pool.query(
            'SELECT CounselorID FROM Counselors WHERE UserID = ?',
            [req.user.userId]
        );

        if (counselors.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Counselor not found' 
            });
        }

        const counselorId = counselors[0].CounselorID;

        const [sessions] = await pool.query(`
            SELECT 
                cs.*,
                s.FullName AS StudentName,
                s.MatricNumber,
                s.Department,
                s.Email,
                s.Phone,
                a.Score AS LatestAssessmentScore,
                a.ResultSummary
            FROM CounselingSessions cs
            JOIN Students s ON cs.StudentID = s.StudentID
            LEFT JOIN Assessments a ON s.StudentID = a.StudentID
            WHERE cs.CounselorID = ?
            ORDER BY cs.SessionDate DESC
            LIMIT ? OFFSET ?
        `, [counselorId, limit, offset]);

        const [countResult] = await pool.query(
            'SELECT COUNT(*) as total FROM CounselingSessions WHERE CounselorID = ?',
            [counselorId]
        );
        const total = countResult[0].total;

        res.json({ 
            success: true, 
            data: sessions,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error('Error fetching sessions:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error fetching sessions' 
        });
    }
});

// GET /api/counselors/upcoming-sessions
router.get('/upcoming-sessions', authMiddleware, authorize('Counselor'), async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;

        const [counselors] = await pool.query(
            'SELECT CounselorID FROM Counselors WHERE UserID = ?',
            [req.user.userId]
        );

        if (counselors.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Counselor not found' 
            });
        }

        const counselorId = counselors[0].CounselorID;

        const [sessions] = await pool.query(`
            SELECT 
                cs.*,
                s.FullName AS StudentName,
                s.MatricNumber,
                s.Department,
                s.Email,
                s.Phone
            FROM CounselingSessions cs
            JOIN Students s ON cs.StudentID = s.StudentID
            WHERE cs.CounselorID = ?
              AND cs.SessionDate >= NOW()
              AND cs.Status = 'Scheduled'
            ORDER BY cs.SessionDate ASC
            LIMIT ? OFFSET ?
        `, [counselorId, limit, offset]);

        const [countResult] = await pool.query(
            'SELECT COUNT(*) as total FROM CounselingSessions WHERE CounselorID = ? AND SessionDate >= NOW() AND Status = "Scheduled"',
            [counselorId]
        );
        const total = countResult[0].total;

        res.json({ 
            success: true, 
            data: sessions,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error('Error fetching sessions:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error fetching sessions' 
        });
    }
});

// PUT /api/counselors/sessions/:sessionId
router.put('/sessions/:sessionId', authMiddleware, authorize('Counselor'), async (req, res) => {
    try {
        const { sessionId } = req.params;
        const { status, notes } = req.body;

        const [counselors] = await pool.query(
            'SELECT CounselorID FROM Counselors WHERE UserID = ?',
            [req.user.userId]
        );

        if (counselors.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Counselor not found' 
            });
        }

        const counselorId = counselors[0].CounselorID;

        // Update session
        await pool.query(`
            UPDATE CounselingSessions 
            SET Status = ?, Notes = ?, UpdatedAt = NOW()
            WHERE SessionID = ? AND CounselorID = ?
        `, [status, notes, sessionId, counselorId]);

        res.json({
            success: true,
            message: 'Session updated successfully'
        });

    } catch (error) {
        console.error('Error updating session:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error updating session' 
        });
    }
});

// GET /api/counselors/students
router.get('/students', authMiddleware, authorize('Counselor'), async (req, res) => {
    try {
        const [counselors] = await pool.query(
            'SELECT CounselorID FROM Counselors WHERE UserID = ?',
            [req.user.userId]
        );

        if (counselors.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Counselor not found' 
            });
        }

        const counselorId = counselors[0].CounselorID;

        // Get students who have had sessions with this counselor
        const [students] = await pool.query(`
            SELECT DISTINCT
                s.StudentID,
                s.FullName,
                s.MatricNumber,
                s.Department,
                s.Email,
                COUNT(cs.SessionID) AS TotalSessions,
                SUM(CASE WHEN cs.Status = 'Completed' THEN 1 ELSE 0 END) AS CompletedSessions,
                MAX(cs.SessionDate) AS LastSessionDate
            FROM Students s
            JOIN CounselingSessions cs ON s.StudentID = cs.StudentID
            WHERE cs.CounselorID = ?
            GROUP BY s.StudentID
            ORDER BY LastSessionDate DESC
        `, [counselorId]);

        res.json({ success: true, data: students });
    } catch (error) {
        console.error('Error fetching students:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error fetching students' 
        });
    }
});

module.exports = router;
