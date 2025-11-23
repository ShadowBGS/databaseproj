const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
require('dotenv').config();

const { testConnection } = require('./config/database');
const logger = require('./utils/logger');

// Import routes
const authRoutes = require('./routes/auth');
const studentRoutes = require('./routes/students');
const counselorRoutes = require('./routes/counselors');
const adminRoutes = require('./routes/admin');
const commonRoutes = require('./routes/common');

const app = express();
const PORT = process.env.PORT || 3000;

// Request logging middleware
app.use((req, res, next) => {
    logger.logRequest(req);
    if (req.body && Object.keys(req.body).length > 0) {
        logger.debug(`Request body: ${JSON.stringify(req.body)}`);
    }
    next();
});

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Serve static files (frontend)
app.use(express.static('public'));

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/students', studentRoutes);
app.use('/api/counselors', counselorRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api', commonRoutes); // Changed from /api/careers to /api to handle both /api/careers and /api/counselors/list
app.use('/api/careers', commonRoutes);

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.json({ 
        success: true, 
        message: 'Career Guidance System API is running',
        timestamp: new Date().toISOString()
    });
});

// 404 handler for API routes
app.use('/api/*', (req, res) => {
    res.status(404).json({ 
        success: false, 
        message: 'API endpoint not found' 
    });
});

// Start server
async function startServer() {
    try {
        // Test database connection
        await testConnection();

        app.listen(PORT, () => {
            logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
            logger.info('  Career Guidance System - Server');
            logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
            logger.info(`Server running on: http://localhost:${PORT}`);
            logger.info(`API available at: http://localhost:${PORT}/api`);
            logger.info(`Frontend at: http://localhost:${PORT}`);
            logger.info('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
        });
    } catch (error) {
        logger.logError(error, 'Failed to start server');
        process.exit(1);
    }
}

startServer();

module.exports = app;
