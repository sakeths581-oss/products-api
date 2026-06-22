// src/middleware/errorHandler.js

/**
 * Central error handler.
 * Express identifies this as an error handler because it has 4 parameters.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  const status = err.status || err.statusCode || 500;
  const message =
    process.env.NODE_ENV === "production" && status === 500
      ? "Internal server error"
      : err.message || "Something went wrong";

  console.error(`[${new Date().toISOString()}] ${status} — ${message}`, err.stack);

  res.status(status).json({
    success: false,
    error: message,
  });
}

module.exports = errorHandler;
