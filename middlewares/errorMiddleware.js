function notFound(req, res, next){
    res.status(404).json({
        status: "error",
        message: `Route not found: ${req.method} ${req.originalUrl}`,
        data: null,
    });
}

function errorHandler(err, req, res, next){
    console.error("Error: ", err);
    const statusCode = res.statusCode && res.statusCode !== 200 ? res.statusCode : 500;

    res.status(statusCode).json({
        status: "error",
        message: err.message || "Server error",
        data: null,
    });
}

module.exports = {notFound, errorHandler};