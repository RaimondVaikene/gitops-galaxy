const express = require('express');
const cors = require('cors');
const os = require('os');
const pino = require('pino');
const client = require('prom-client');
const app = express();

// ----------------------------------------------------
// 1. JSON LOGGER SEADISTAMINE
// ----------------------------------------------------
const logger = pino({
    level: process.env.LOG_LEVEL || 'info',
    messageKey: 'message',
    timestamp: () => `,"@timestamp":"${new Date().toISOString()}"`,
});

// ----------------------------------------------------
// 2. PROMETHEUSE MÕÕDIKUD JA ENDPOINT
// ----------------------------------------------------
const register = new client.Registry();
register.setDefaultLabels({
    app: 'diagnostic-backend-api'
});
client.collectDefaultMetrics({ register });

const httpRequestDurationMicroseconds = new client.Histogram({
    name: 'http_request_duration_seconds',
    help: 'Duration of HTTP requests in seconds',
    labelNames: ['method', 'route', 'code'],
    buckets: [0.001, 0.01, 0.1, 0.5, 1, 5]
});
register.registerMetric(httpRequestDurationMicroseconds);

const httpErrorsTotal = new client.Counter({
    name: 'http_errors_total',
    help: 'Total number of HTTP errors (5xx) encountered',
    labelNames: ['method', 'route', 'code']
});
register.registerMetric(httpErrorsTotal);

const activeSessionsGauge = new client.Gauge({
    name: 'app_active_sessions_total',
    help: 'Current number of simulated active user sessions'
});
register.registerMetric(activeSessionsGauge);

// Middleware
app.use(cors());
app.use(express.json());

app.use((req, res, next) => {
    const end = httpRequestDurationMicroseconds.startTimer();
    res.on('finish', () => {
        const route = req.path;
        const code = res.statusCode;
        end({ method: req.method, route: route, code: code });

        if (code >= 500) {
            httpErrorsTotal.inc({ method: req.method, route: route, code: code });
            logger.error({ route, code, method: req.method }, `Server error: HTTP ${code}`);
        } else {
            logger.info({ route, code, method: req.method }, `Request processed successfully`);
        }
    });
    next();
});


app.get('/metrics', async (req, res) => {
    try {

        if (req.headers.accept && req.headers.accept.includes('application/json')) {
            res.json({
                hostname: os.hostname(),
                platform: os.platform(),
                uptime: {
                    raw: os.uptime(),
                    formatted: formatUptime(os.uptime())
                },
                memory: {
                    total: (os.totalmem() / (1024 * 1024 * 1024)).toFixed(2) + ' GB',
                    free: (os.freemem() / (1024 * 1024 * 1024)).toFixed(2) + ' GB',
                    used: ((os.totalmem() - os.freemem()) / (1024 * 1024 * 1024)).toFixed(2) + ' GB',
                    usagePercent: (((os.totalmem() - os.freemem()) / os.totalmem()) * 100).toFixed(2) + '%'
                },
                cpu: {
                    model: os.cpus()[0].model,
                    cores: os.cpus().length,
                    loadAverage: os.loadavg()
                },
                timestamp: new Date().toISOString()
            });
        } else {

            activeSessionsGauge.set(Math.floor(Math.random() * 500));
            res.set('Content-Type', register.contentType);
            res.end(await register.metrics());
        }
    } catch (error) {
        logger.error({ error: error.message }, 'Error retrieving metrics');
        res.status(500).end(error.message);
    }
});

app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: os.uptime()
    });
});

app.get('/', (req, res) => {
    res.json({
        message: 'Diagnostic Backend API',
        endpoints: { metrics: '/metrics', health: '/health' }
    });
});

function formatUptime(seconds) {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = Math.floor(seconds % 60);
    if (days > 0) return `${days}d ${hours}h ${minutes}m ${secs}s`;
    if (hours > 0) return `${hours}h ${minutes}m ${secs}s`;
    if (minutes > 0) return `${minutes}m ${secs}s`;
    return `${secs}s`;
}

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';

app.listen(PORT, HOST, () => {
    logger.info(`🚀 Diagnostic Backend Server running on ${HOST}:${PORT}`);
});// test
// tes22t
//test3333// fix polling test
