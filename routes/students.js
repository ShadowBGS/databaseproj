const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');
const { authMiddleware, authorize } = require('../middleware/auth');

// GET /api/students/profile
router.get('/profile', authMiddleware, authorize('Student'), async (req, res) => {
    try {
        const [students] = await pool.query(`
            SELECT 
                s.*,
                u.Username
            FROM Students s
            JOIN Users u ON s.UserID = u.UserID
            WHERE u.UserID = ?
        `, [req.user.userId]);

        if (students.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found' 
            });
        }

        res.json({ success: true, data: students[0] });
    } catch (error) {
        console.error('Error fetching profile:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error fetching profile' 
        });
    }
});

// GET /api/students/assessments
router.get('/assessments', authMiddleware, authorize('Student'), async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;

        const [students] = await pool.query(
            'SELECT StudentID FROM Students WHERE UserID = ?',
            [req.user.userId]
        );

        if (students.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found' 
            });
        }

        const studentId = students[0].StudentID;

        const [assessments] = await pool.query(`
            SELECT * FROM Assessments 
            WHERE StudentID = ? 
            ORDER BY AssessmentDate DESC
            LIMIT ? OFFSET ?
        `, [studentId, limit, offset]);

        const [countResult] = await pool.query(
            'SELECT COUNT(*) as total FROM Assessments WHERE StudentID = ?',
            [studentId]
        );
        const total = countResult[0].total;

        res.json({ 
            success: true, 
            data: assessments,
            pagination: {
                page,
                limit,
                total,
                totalPages: Math.ceil(total / limit)
            }
        });
    } catch (error) {
        console.error('Error fetching assessments:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error fetching assessments' 
        });
    }
});

// GET /api/students/recommendations
router.get('/recommendations', authMiddleware, authorize('Student'), async (req, res) => {
    try {
        const [students] = await pool.query(
            'SELECT StudentID FROM Students WHERE UserID = ?',
            [req.user.userId]
        );

        if (students.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found' 
            });
        }

        const studentId = students[0].StudentID;

        const [recommendations] = await pool.query(`
            SELECT 
                cp.CareerID,
                cp.CareerName,
                cp.Description,
                cp.RequiredSkills,
                cr.ConfidenceScore,
                a.Score AS AssessmentScore
            FROM CareerRecommendations cr
            JOIN Assessments a ON cr.AssessmentID = a.AssessmentID
            JOIN CareerPaths cp ON cr.CareerID = cp.CareerID
            WHERE a.StudentID = ?
            ORDER BY cr.ConfidenceScore DESC
        `, [studentId]);

        res.json({ success: true, data: recommendations });
    } catch (error) {
        console.error('Error fetching recommendations:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error fetching recommendations' 
        });
    }
});

// GET /api/students/sessions
router.get('/sessions', authMiddleware, authorize('Student'), async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const offset = (page - 1) * limit;

        const [students] = await pool.query(
            'SELECT StudentID FROM Students WHERE UserID = ?',
            [req.user.userId]
        );

        if (students.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found' 
            });
        }

        const studentId = students[0].StudentID;

        const [sessions] = await pool.query(`
            SELECT 
                cs.*,
                c.Name AS CounselorName,
                c.Specialty AS CounselorSpecialty
            FROM CounselingSessions cs
            JOIN Counselors c ON cs.CounselorID = c.CounselorID
            WHERE cs.StudentID = ?
            ORDER BY cs.SessionDate DESC
            LIMIT ? OFFSET ?
        `, [studentId, limit, offset]);

        const [countResult] = await pool.query(
            'SELECT COUNT(*) as total FROM CounselingSessions WHERE StudentID = ?',
            [studentId]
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

// GET /api/students/opportunities
router.get('/opportunities', authMiddleware, authorize('Student'), async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const offset = (page - 1) * limit;

        const [students] = await pool.query(
            'SELECT StudentID FROM Students WHERE UserID = ?',
            [req.user.userId]
        );

        if (students.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found' 
            });
        }

        const studentId = students[0].StudentID;

        const [opportunities] = await pool.query(`
            SELECT DISTINCT
                o.*,
                cp.CareerName,
                cr.ConfidenceScore,
                CASE 
                    WHEN oa.ApplicationID IS NOT NULL THEN 'Applied'
                    ELSE 'Not Applied'
                END AS ApplicationStatus
            FROM Students s
            JOIN Assessments a ON s.StudentID = a.StudentID
            JOIN CareerRecommendations cr ON a.AssessmentID = cr.AssessmentID
            JOIN CareerPaths cp ON cr.CareerID = cp.CareerID
            JOIN Opportunities o ON cp.CareerID = o.CareerID
            LEFT JOIN OpportunityApplications oa ON o.OpportunityID = oa.OpportunityID AND s.StudentID = oa.StudentID
            WHERE s.StudentID = ?
              AND o.Deadline >= CURDATE()
            ORDER BY cr.ConfidenceScore DESC, o.Deadline ASC
            LIMIT ? OFFSET ?
        `, [studentId, limit, offset]);

        const [countResult] = await pool.query(`
            SELECT COUNT(DISTINCT o.OpportunityID) as total
            FROM Students s
            JOIN Assessments a ON s.StudentID = a.StudentID
            JOIN CareerRecommendations cr ON a.AssessmentID = cr.AssessmentID
            JOIN CareerPaths cp ON cr.CareerID = cp.CareerID
            JOIN Opportunities o ON cp.CareerID = o.CareerID
            WHERE s.StudentID = ? AND o.Deadline >= CURDATE()
        `, [studentId]);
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
        res.status(500).json({ 
            success: false, 
            message: 'Error fetching opportunities' 
        });
    }
});

// POST /api/students/apply
router.post('/apply', authMiddleware, authorize('Student'), async (req, res) => {
    try {
        const { opportunityId, notes } = req.body;

        const [students] = await pool.query(
            'SELECT StudentID FROM Students WHERE UserID = ?',
            [req.user.userId]
        );

        if (students.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found' 
            });
        }

        const studentId = students[0].StudentID;

        // Check if already applied
        const [existing] = await pool.query(
            'SELECT * FROM OpportunityApplications WHERE StudentID = ? AND OpportunityID = ?',
            [studentId, opportunityId]
        );

        if (existing.length > 0) {
            return res.status(400).json({
                success: false,
                message: 'Already applied to this opportunity'
            });
        }

        // Check deadline
        const [opportunity] = await pool.query(
            'SELECT Deadline FROM Opportunities WHERE OpportunityID = ?',
            [opportunityId]
        );

        if (opportunity.length > 0 && opportunity[0].Deadline < new Date()) {
            return res.status(400).json({
                success: false,
                message: 'Opportunity deadline has passed'
            });
        }

        // Insert application
        await pool.query(
            'INSERT INTO OpportunityApplications (OpportunityID, StudentID) VALUES (?, ?)',
            [opportunityId, studentId]
        );

        res.json({
            success: true,
            message: 'Application submitted successfully'
        });

    } catch (error) {
        console.error('Error applying for opportunity:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error submitting application' 
        });
    }
});

// POST /api/students/submit-assessment
router.post('/submit-assessment', authMiddleware, authorize('Student'), async (req, res) => {
    try {
        const { score, resultSummary, assessmentType, recommendations } = req.body;

        const [students] = await pool.query(
            'SELECT StudentID FROM Students WHERE UserID = ?',
            [req.user.userId]
        );

        if (students.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found' 
            });
        }

        const studentId = students[0].StudentID;

        // Insert assessment
        const [assessmentResult] = await pool.query(`
            INSERT INTO Assessments (StudentID, Score, MaxScore, ResultSummary, AssessmentType, AssessmentDate, CompletedAt)
            VALUES (?, ?, 100, ?, ?, NOW(), NOW())
        `, [studentId, score, resultSummary, assessmentType]);

        const assessmentId = assessmentResult.insertId;

        // Insert career recommendations
        for (const rec of recommendations) {
            await pool.query(`
                INSERT INTO CareerRecommendations (AssessmentID, CareerID, ConfidenceScore, CreatedAt)
                VALUES (?, ?, ?, NOW())
            `, [assessmentId, rec.careerID, rec.score]);
        }

        res.json({
            success: true,
            message: 'Assessment submitted successfully',
            assessmentId: assessmentId
        });

    } catch (error) {
        console.error('Error submitting assessment:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error submitting assessment' 
        });
    }
});

// POST /api/students/book-session
router.post('/book-session', authMiddleware, authorize('Student'), async (req, res) => {
    try {
        const { counselorId, sessionDateTime, notes } = req.body;

        const [students] = await pool.query(
            'SELECT StudentID FROM Students WHERE UserID = ?',
            [req.user.userId]
        );

        if (students.length === 0) {
            return res.status(404).json({ 
                success: false, 
                message: 'Student not found' 
            });
        }

        const studentId = students[0].StudentID;

        // Check counselor availability (max 5 sessions per day)
        const sessionDate = sessionDateTime.split(' ')[0];
        const [existingSessions] = await pool.query(`
            SELECT COUNT(*) as count
            FROM CounselingSessions
            WHERE CounselorID = ? 
              AND DATE(SessionDate) = ? 
              AND Status = 'Scheduled'
        `, [counselorId, sessionDate]);

        if (existingSessions[0].count >= 5) {
            return res.status(400).json({
                success: false,
                message: 'Counselor unavailable - maximum sessions reached for this date. Please choose another date or counselor.'
            });
        }

        // Book the session
        await pool.query(`
            INSERT INTO CounselingSessions (StudentID, CounselorID, SessionDate, Status, Notes)
            VALUES (?, ?, ?, 'Scheduled', ?)
        `, [studentId, counselorId, sessionDateTime, notes || null]);

        res.json({
            success: true,
            message: 'Session booked successfully! Your counselor will be notified.'
        });

    } catch (error) {
        console.error('Error booking session:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Error booking session' 
        });
    }
});

module.exports = router;
