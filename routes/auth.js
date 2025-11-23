const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/database');
const logger = require('../utils/logger');

// POST /api/auth/login
router.post('/login', async (req, res) => {
    logger.info('Login request received', { username: req.body.username });
    
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            logger.warn('Login validation failed: Missing credentials');
            return res.status(400).json({ 
                success: false, 
                message: 'Username and password are required' 
            });
        }
        // Get user from database (check username, or email from Students/Counselors)
        const [users] = await pool.query(
            `SELECT u.* FROM Users u
             WHERE u.IsActive = TRUE AND (
                u.Username = ?
                OR EXISTS (SELECT 1 FROM Students s WHERE s.UserID = u.UserID AND s.Email = ?)
                OR EXISTS (SELECT 1 FROM Counselors c WHERE c.UserID = u.UserID AND c.Email = ?)
             )`,
            [username, username, username]
        );

        if (users.length === 0) {
            logger.logAuth(username, false, 'User not found or inactive');
            return res.status(401).json({ 
                success: false, 
                message: 'Invalid username or password' 
            });
        }

        const user = users[0];

        // Verify password
        const isPasswordValid = await bcrypt.compare(password, user.PasswordHash);

        if (!isPasswordValid) {
            logger.logAuth(username, false, 'Invalid password');
            return res.status(401).json({ 
                success: false, 
                message: 'Invalid username or password' 
            });
        }

        // Get additional user details based on type
        let userDetails = {};
        if (user.Role === 'Student') {
            const [students] = await pool.query(
                'SELECT * FROM Students WHERE UserID = ?',
                [user.UserID]
            );
            userDetails = students[0];
        } else if (user.Role === 'Counselor') {
            const [counselors] = await pool.query(
                'SELECT * FROM Counselors WHERE UserID = ?',
                [user.UserID]
            );
            userDetails = counselors[0];
        }
        // Generate JWT token
        const token = jwt.sign(
            { 
                userId: user.UserID, 
                username: user.Username, 
                Role: user.Role 
            },
            process.env.JWT_SECRET,
            { expiresIn: process.env.JWT_EXPIRES_IN }
        );

        logger.logAuth(username, true);

        res.json({
            success: true,
            message: 'Login successful',
            token,
            user: {
                userId: user.UserID,
                username: user.Username,
                Role: user.Role,
                details: userDetails
            }
        });

    } catch (error) {
        logger.logError(error, 'Login error');
        res.status(500).json({ 
            success: false, 
            message: 'Server error during login' 
        });
    }
});

// POST /api/auth/register-student
router.post('/register-student', async (req, res) => {
    try {
        const { 
            username, 
            password, 
            fullName, 
            matricNumber, 
            department, 
            email, 
            phone, 
            careerInterests 
        } = req.body;

        // Validate required fields
        if (!username || !password || !fullName || !matricNumber || !email) {
            return res.status(400).json({ 
                success: false, 
                message: 'All required fields must be provided' 
            });
        }

        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);

        // Call stored procedure
        const [result] = await pool.query(
            'CALL RegisterStudent(?, ?, ?, ?, ?, ?, ?, ?)',
            [username, hashedPassword, fullName, matricNumber, department, email, phone, careerInterests]
        );

        res.status(201).json({
            success: true,
            message: 'Student registered successfully',
            userId: result[0][0].UserID,
            studentId: result[0][0].StudentID
        });

    } catch (error) {
        logger.logError(error, 'Registration error');
        res.status(500).json({ 
            success: false, 
            message: 'Registration failed. Username or email may already exist.' 
        });
    }
});

module.exports = router;
