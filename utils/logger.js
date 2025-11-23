const winston = require('winston');
const path = require('path');
const fs = require('fs');

// Get current date for folder name (YYYY-MM-DD)
const getCurrentDateFolder = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

// Create logs directory structure
const logsBaseDir = path.join(__dirname, '..', 'logs');
const dailyLogsDir = path.join(logsBaseDir, getCurrentDateFolder());

// Ensure directories exist
if (!fs.existsSync(logsBaseDir)) {
    fs.mkdirSync(logsBaseDir, { recursive: true });
}
if (!fs.existsSync(dailyLogsDir)) {
    fs.mkdirSync(dailyLogsDir, { recursive: true });
}

// Custom format with timestamp
const logFormat = winston.format.combine(
    winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
    winston.format.errors({ stack: true }),
    winston.format.printf(({ timestamp, level, message, stack }) => {
        if (stack) {
            return `[${timestamp}] ${level.toUpperCase()}: ${message}\n${stack}`;
        }
        return `[${timestamp}] ${level.toUpperCase()}: ${message}`;
    })
);

// Console format with colors
const consoleFormat = winston.format.combine(
    winston.format.colorize(),
    winston.format.timestamp({ format: 'HH:mm:ss' }),
    winston.format.printf(({ timestamp, level, message }) => {
        return `[${timestamp}] ${level}: ${message}`;
    })
);

// Create Winston logger
const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: logFormat,
    transports: [
        // Error logs
        new winston.transports.File({
            filename: path.join(dailyLogsDir, 'error.log'),
            level: 'error',
            maxsize: 5242880, // 5MB
            maxFiles: 5
        }),
        // Combined logs (all levels)
        new winston.transports.File({
            filename: path.join(dailyLogsDir, 'combined.log'),
            maxsize: 5242880, // 5MB
            maxFiles: 5
        }),
        // Info logs
        new winston.transports.File({
            filename: path.join(dailyLogsDir, 'info.log'),
            level: 'info',
            maxsize: 5242880, // 5MB
            maxFiles: 5
        }),
        // Console output
        new winston.transports.Console({
            format: consoleFormat
        })
    ]
});

// Helper methods for structured logging
logger.logRequest = (req) => {
    logger.info(`${req.method} ${req.url} - IP: ${req.ip}`);
};

logger.logError = (error, context = '') => {
    logger.error(`${context ? context + ': ' : ''}${error.message}`, { stack: error.stack });
};

logger.logAuth = (username, success, reason = '') => {
    const message = `Auth attempt - User: ${username}, Success: ${success}${reason ? ', Reason: ' + reason : ''}`;
    if (success) {
        logger.info(message);
    } else {
        logger.warn(message);
    }
};

logger.logDatabase = (query, duration) => {
    logger.debug(`DB Query executed in ${duration}ms: ${query.substring(0, 100)}...`);
};

module.exports = logger;
