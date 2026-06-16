const express = require('express');
const redis = require('redis');

const app = express();
const PORT = 3000;

// Middleware to parse incoming JSON data
app.use(express.json());

// Initialize Redis Client
const redisClient = redis.createClient({
    url: 'redis://localhost:6379'
});

redisClient.on('error', (err) => console.error('Redis Client Error:', err));
redisClient.on('connect', () => console.log('Connected safely to Redis Cache!'));

// Connect to Redis immediately using an IIFE
(async () => {
    await redisClient.connect();
})();

// Helper function to generate a random 6-character string
function generateShortCode() {
    return Math.random().toString(36).substring(2, 8);
}

// 1. FRONTEND: Serve the HTML, CSS, and Frontend JavaScript combined
app.get('/', (req, res) => {
    res.send(`
        <!DOCTYPE html>
        <html lang="en">
        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Redis URL Shortener</title>
            <style>
                body {
                    font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
                    background-color: #0f172a;
                    color: #f8fafc;
                    display: flex;
                    justify-content: center;
                    align-items: center;
                    height: 100vh;
                    margin: 0;
                }
                .container {
                    background-color: #1e293b;
                    padding: 30px;
                    border-radius: 12px;
                    box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
                    text-align: center;
                    max-width: 450px;
                    width: 100%;
                }
                h1 { color: #38bdf8; margin-bottom: 5px; }
                p.subtitle { color: #94a3b8; font-size: 14px; margin-bottom: 25px; }
                input[type="url"] {
                    width: 85%;
                    padding: 12px;
                    border: 2px solid #334155;
                    background-color: #0f172a;
                    color: #fff;
                    border-radius: 6px;
                    font-size: 16px;
                    outline: none;
                }
                input[type="url"]:focus { border-color: #38bdf8; }
                button {
                    margin-top: 15px;
                    background-color: #38bdf8;
                    color: #0f172a;
                    font-weight: bold;
                    border: none;
                    padding: 12px 25px;
                    font-size: 16px;
                    border-radius: 6px;
                    cursor: pointer;
                    width: 92%;
                }
                button:hover { background-color: #7dd3fc; }
                .result-box {
                    margin-top: 25px;
                    padding: 15px;
                    background-color: #334155;
                    border-radius: 6px;
                    display: none;
                    word-break: break-all;
                }
                .result-box a {
                    color: #4ade80;
                    font-weight: bold;
                    text-decoration: none;
                }
                .result-box a:hover { text-decoration: underline; }
            </style>
        </head>
        <body>

            <div class="container">
                <h1>URL Shortener</h1>
                <p class="subtitle">Combined Frontend & Redis Backend</p>
                <input type="url" id="longUrl" placeholder="Paste your long URL here..." required>
                <button onclick="shortenUrl()">Shorten URL</button>

                <div class="result-box" id="resultBox">
                    <p>Your short link (cached):</p>
                    <a id="shortLink" href="#" target="_blank"></a>
                </div>
            </div>

            <script>
                async function shortenUrl() {
                    const longUrlInput = document.getElementById('longUrl').value;
                    const resultBox = document.getElementById('resultBox');
                    const shortLink = document.getElementById('shortLink');

                    if (!longUrlInput) {
                        alert("Please enter a valid URL.");
                        return;
                    }

                    try {
                        // Sends request directly back to the same origin server hosting it
                        const response = await fetch('/shorten', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ longUrl: longUrlInput })
                        });

                        const data = await response.json();

                        if (response.ok) {
                            shortLink.href = data.shortUrl;
                            shortLink.innerText = data.shortUrl;
                            resultBox.style.display = 'block';
                        } else {
                            alert(data.error || "Something went wrong.");
                        }
                    } catch (error) {
                        console.error("Connection error:", error);
                        alert("Failed to communicate with backend API.");
                    }
                }
            </script>
        </body>
        </html>
    `);
});

// 2. BACKEND API: Endpoint to create and store URLs into Redis
app.post('/shorten', async (req, res) => {
    const { longUrl } = req.body;
    
    if (!longUrl) {
        return res.status(400).json({ error: 'URL is required' });
    }

    const shortCode = generateShortCode();

    try {
        // Storing key-value pairs directly in Redis cache memory
        await redisClient.set(shortCode, longUrl);
        res.json({ shortUrl: `http://localhost:${PORT}/${shortCode}` });
    } catch (error) {
        console.error("Redis Error:", error);
        res.status(500).json({ error: "Database storage failure." });
    }
});

// 3. BACKEND REDIRECTION: Route handler that reads keys straight from Redis
app.get('/:code', async (req, res) => {
    try {
        // Instant look-up via Redis caching mechanism
        const longUrl = await redisClient.get(req.params.code);

        if (longUrl) {
            const redirectUrl = longUrl.startsWith('http') ? longUrl : `https://${longUrl}`;
            return res.redirect(redirectUrl);
        } else {
            return res.status(404).send('<h1>URL Not Found or Expired from Cache</h1>');
        }
    } catch (error) {
        console.error("Redis Redirection Error:", error);
        res.status(500).send("Internal Server Error");
    }
});

// Launch Server Pipeline
app.listen(PORT, () => {
    console.log(`Application running at: http://localhost:${PORT}`);
});