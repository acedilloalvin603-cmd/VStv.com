const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const EventEmitter = require('events');
const realTimeEvents = new EventEmitter();

// Ensure uploads directory exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Multer storage configuration
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});
const upload = multer({ storage });

// Video upload multer config
const videoStorage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadsDir),
    filename: (req, file, cb) => {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'video-' + uniqueSuffix + path.extname(file.originalname));
    }
});
const videoUpload = multer({
    storage: videoStorage,
    limits: { fileSize: 2 * 1024 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        if (file.mimetype.startsWith('video/')) cb(null, true);
        else cb(new Error('Only video files are allowed'), false);
    }
});

const app = express();
const port = 3000;

// Middleware
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname)));
app.use('/uploads', express.static(uploadsDir));

// Database Setup
const db = new sqlite3.Database('./vstv.db', (err) => {
    if (err) {
        console.error('Error opening database', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        initializeDatabase();
    }
});

function initializeDatabase() {
    db.serialize(() => {
        // Categories
        db.run(`CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE,
            icon TEXT,
            count INTEGER
        )`);

        // Channels
        db.run(`CREATE TABLE IF NOT EXISTS channels (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT UNIQUE,
            subs TEXT,
            videos INTEGER,
            verified BOOLEAN
        )`);

        // Videos
        db.run(`CREATE TABLE IF NOT EXISTS videos (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT,
            description TEXT,
            tags TEXT,
            duration TEXT,
            quality TEXT,
            views INTEGER,
            rating INTEGER,
            daysAgo INTEGER,
            channel TEXT,
            category TEXT,
            thumb TEXT,
            comments INTEGER
        )`, () => {
            // Migration for existing tables
            db.all("PRAGMA table_info(videos)", (err, rows) => {
                if (rows) {
                    const columns = rows.map(r => r.name);
                    if (!columns.includes('description')) db.run("ALTER TABLE videos ADD COLUMN description TEXT");
                    if (!columns.includes('tags')) db.run("ALTER TABLE videos ADD COLUMN tags TEXT");
                    if (!columns.includes('video_file')) db.run("ALTER TABLE videos ADD COLUMN video_file TEXT");
                }
            });
        });

        // Users
        db.run(`CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            name TEXT,
            email TEXT,
            password TEXT,
            provider TEXT,
            avatar TEXT,
            bio TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`, () => {
            db.all("PRAGMA table_info(users)", (err, rows) => {
                if (rows) {
                    const columns = rows.map(r => r.name);
                    if (!columns.includes('password')) db.run("ALTER TABLE users ADD COLUMN password TEXT");
                    if (!columns.includes('created_at')) db.run("ALTER TABLE users ADD COLUMN created_at DATETIME");
                    if (!columns.includes('avatar')) db.run("ALTER TABLE users ADD COLUMN avatar TEXT");
                    if (!columns.includes('bio')) db.run("ALTER TABLE users ADD COLUMN bio TEXT");
                }
            });
        });

        // Comments
        db.run(`CREATE TABLE IF NOT EXISTS user_comments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            video_id INTEGER,
            text TEXT,
            author TEXT,
            time TEXT,
            parent_id INTEGER
        )`);

        // Interactions
        db.run(`CREATE TABLE IF NOT EXISTS likes (video_id INTEGER, user_id TEXT, PRIMARY KEY(video_id, user_id))`);
        db.run(`CREATE TABLE IF NOT EXISTS dislikes (video_id INTEGER, user_id TEXT, PRIMARY KEY(video_id, user_id))`);
        db.run(`CREATE TABLE IF NOT EXISTS favorites (video_id INTEGER, user_id TEXT, PRIMARY KEY(video_id, user_id))`);
        db.run(`CREATE TABLE IF NOT EXISTS watch_later (video_id INTEGER, user_id TEXT, PRIMARY KEY(video_id, user_id))`);
        db.run(`CREATE TABLE IF NOT EXISTS subscriptions (channel_name TEXT, user_id TEXT, PRIMARY KEY(channel_name, user_id))`);
        db.run(`CREATE TABLE IF NOT EXISTS friends (friend_name TEXT, user_id TEXT, PRIMARY KEY(friend_name, user_id))`);

        // Actions tracking
        db.run(`CREATE TABLE IF NOT EXISTS actions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            action_name TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        // Verifications table
        db.run(`CREATE TABLE IF NOT EXISTS verifications (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT,
            channel_name TEXT,
            category TEXT,
            subscribers INTEGER,
            reason TEXT,
            links TEXT,
            status TEXT DEFAULT 'pending',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        // AI Conversation Memory
        db.run(`CREATE TABLE IF NOT EXISTS ai_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id TEXT,
            role TEXT,
            content TEXT,
            timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
        )`);

        seedDatabase();
    });
}

function seedDatabase() {
    db.get("SELECT count(*) as count FROM categories", (err, row) => {
        if (row.count > 0) return; // Already seeded

        const CATEGORIES = [
            { name: 'Action', icon: 'fa-bolt', count: 2841 },
            { name: 'Adventure', icon: 'fa-mountain', count: 1923 },
            { name: 'Animation', icon: 'fa-wand-sparkles', count: 3105 },
            { name: 'Comedy', icon: 'fa-face-laugh', count: 4521 },
            { name: 'Documentary', icon: 'fa-camera', count: 1654 },
            { name: 'Drama', icon: 'fa-masks-theater', count: 3890 },
            { name: 'Fantasy', icon: 'fa-hat-wizard', count: 2156 },
            { name: 'Horror', icon: 'fa-ghost', count: 1789 },
            { name: 'Music', icon: 'fa-music', count: 5234 },
            { name: 'Romance', icon: 'fa-heart', count: 2978 },
            { name: 'Sci-Fi', icon: 'fa-rocket', count: 1432 },
            { name: 'Sports', icon: 'fa-futbol', count: 3456 },
            { name: 'Thriller', icon: 'fa-skull', count: 2167 },
            { name: 'Travel', icon: 'fa-plane', count: 987 },
            { name: 'Gaming', icon: 'fa-gamepad', count: 6543 },
            { name: 'Cooking', icon: 'fa-utensils', count: 1876 },
            { name: 'Fitness', icon: 'fa-dumbbell', count: 2345 },
            { name: 'Education', icon: 'fa-graduation-cap', count: 4123 },
            { name: 'Technology', icon: 'fa-microchip', count: 3789 },
            { name: 'Nature', icon: 'fa-leaf', count: 1234 },
            { name: 'Art', icon: 'fa-palette', count: 876 },
            { name: 'Lifestyle', icon: 'fa-sun', count: 3456 },
            { name: 'Vlogs', icon: 'fa-video', count: 7890 },
            { name: 'Tutorials', icon: 'fa-chalkboard', count: 5678 },
        ];

        const CHANNELS = [
            { name: 'StudioVS', subs: '1.2M', videos: 856, verified: true },
            { name: 'PrimeClips', subs: '943K', videos: 432, verified: true },
            { name: 'NeonWave', subs: '756K', videos: 289, verified: true },
            { name: 'PixelForge', subs: '621K', videos: 567, verified: false },
            { name: 'SkylineMedia', subs: '589K', videos: 345, verified: true },
            { name: 'EchoVision', subs: '478K', videos: 234, verified: false },
            { name: 'NovaStream', subs: '412K', videos: 678, verified: true },
            { name: 'VortexTV', subs: '367K', videos: 189, verified: false },
            { name: 'LunarFilms', subs: '298K', videos: 156, verified: true },
            { name: 'ArcticStudio', subs: '245K', videos: 423, verified: false },
            { name: 'EmberWorks', subs: '198K', videos: 312, verified: true },
            { name: 'CosmicReel', subs: '167K', videos: 98, verified: false },
        ];

        const VIDEO_TITLES = [
            'Epic Mountain Expedition - Full Documentary', 'Urban Night Photography Masterclass', 'The Art of Japanese Cooking - Episode 12',
            'Deep Sea Exploration: Unseen Creatures', 'Building a Smart Home From Scratch', 'Electronic Music Production Tutorial',
            'Ancient Civilizations: Lost Cities Revealed', 'Extreme Sports Compilation 2026', 'Behind the Scenes: Movie Magic',
            'The Science of Climate Change', 'Street Food Around the World - Tokyo', 'Advanced Yoga Flow for Flexibility',
            'Cinematic Drone Footage Collection', 'Digital Art Speed Paint - Fantasy Landscape', 'Car Restoration: Classic Mustang Project',
            'Underwater Cave Diving Adventures', 'Modern Architecture Walking Tour', 'Wildlife Safari: African Savanna',
            'Gourmet Desserts: French Patisserie', 'The Future of Space Travel', 'Acoustic Guitar Sessions: Live Performance',
            'Hiking Patagonia: Trail Guide', 'Robotics Engineering Challenge', 'Sunset Timelapse Collection Worldwide',
            'Traditional Blacksmithing Techniques', 'VR Gaming: Next Level Experience', 'Ocean Wave Sounds for Relaxation',
            'Skateboarding Tricks Compilation', 'DIY Woodworking: Custom Furniture', 'Northern Lights Photography Guide',
            'Cooking Italian: Authentic Pasta Recipes', 'Base Jumping: Edge of Limits', 'Electric Vehicle Road Trip 2026',
            'Abstract Animation Experiments', 'Mountain Biking Downhill Extreme', 'Astrophotography for Beginners',
            'Surf Documentary: Pacific Waves', 'Mechanical Watch Restoration', 'Parkour Through the City',
            'Tropical Island Exploration Vlog', 'Studio Recording Session: Live Band', 'Wilderness Survival Tips',
            'Custom PC Build: Ultimate Gaming Rig', 'Farmers Market Tour & Cooking', 'Ice Climbing Expedition Norway',
            'Street Art Around the Globe', 'Formula 1: Behind the Speed', 'Virtual Reality World Tour',
            'Professional Barista Techniques', 'Rock Climbing: El Capitan Challenge', 'Japanese Garden Design Principles',
            'Motocross Championship Highlights', 'Sound Design for Film & Media', 'Volcano Exploration Documentary',
            'Fashion Week: Backstage Access', 'AI and Machine Learning Explained', 'Paragliding Over Alpine Peaks',
            'Mediterranean Cuisine Secrets', 'BMX Freestyle Championship', 'Ceramic Pottery Masterclass',
        ];

        CATEGORIES.forEach(c => db.run("INSERT INTO categories (name, icon, count) VALUES (?, ?, ?)", [c.name, c.icon, c.count]));
        CHANNELS.forEach(c => db.run("INSERT INTO channels (name, subs, videos, verified) VALUES (?, ?, ?, ?)", [c.name, c.subs, c.videos, c.verified]));

        const qualities = ['4K', '1080p', '720p', '1080p', '720p', '4K'];
        const durations = ['5:23', '12:45', '8:17', '23:01', '15:34', '31:22', '7:56', '18:43', '10:12', '45:30', '6:48', '20:15', '14:33', '9:27', '36:18'];

        function generateThumbColor(seed) {
            const hues = [142, 160, 180, 200, 220, 260, 280, 320, 340, 120, 100, 80];
            const h = hues[seed % hues.length];
            const s = 30 + (seed * 7) % 40;
            const l = 18 + (seed * 3) % 15;
            return `hsl(${h}, ${s}%, ${l}%)`;
        }

        for (let i = 0; i < 60; i++) {
            const idx = i % VIDEO_TITLES.length;
            const views = Math.floor(Math.random() * 900000) + 1000;
            const rating = Math.floor(Math.random() * 25) + 75;
            const daysAgo = Math.floor(Math.random() * 90) + 1;
            const channelIdx = Math.floor(Math.random() * CHANNELS.length);

            db.run(`INSERT INTO videos (title, duration, quality, views, rating, daysAgo, channel, category, thumb, comments)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [VIDEO_TITLES[idx], durations[Math.floor(Math.random() * durations.length)], qualities[Math.floor(Math.random() * qualities.length)],
                views, rating, daysAgo, CHANNELS[channelIdx].name, CATEGORIES[Math.floor(Math.random() * CATEGORIES.length)].name,
                generateThumbColor(i), Math.floor(Math.random() * 200)]);
        }
    });
}

// API Endpoints
app.get('/api/categories', (req, res) => {
    db.all("SELECT * FROM categories", [], (err, rows) => res.json(rows));
});

app.get('/api/channels', (req, res) => {
    db.all("SELECT * FROM channels", [], (err, rows) => res.json(rows));
});

app.get('/api/videos', (req, res) => {
    db.all("SELECT * FROM videos", [], (err, rows) => res.json(rows));
});

app.get('/api/videos/:id', (req, res) => {
    db.get("SELECT * FROM videos WHERE id = ?", [req.params.id], (err, row) => res.json(row));
});

// Video upload with actual file
app.post('/api/videos/upload', videoUpload.single('video'), (req, res) => {
    if (!req.body.title) return res.status(400).json({ error: 'Title is required' });
    const { title, description, category, tags, channel, duration, quality, thumb } = req.body;
    const videoFile = req.file ? `/uploads/${req.file.filename}` : null;
    
    db.run(`INSERT INTO videos (title, description, tags, duration, quality, views, rating, daysAgo, channel, category, thumb, comments, video_file)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [title, description || '', tags || '', duration || '3:45', quality || '1080p', 0, 0, 0, channel, category || '', thumb || 'hsl(200, 30%, 15%)', 0, videoFile],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ id: this.lastID, success: true, videoFile });
        });
});

app.post('/api/videos', (req, res) => {
    const { title, description, category, tags, channel, duration, quality, thumb } = req.body;
    console.log(`[VIDEO UPLOAD] Starting upload for: "${title}" by "${channel}"`);

    // Auto-categorization logic
    const CATEGORIES_NAMES = [
        'Action', 'Adventure', 'Animation', 'Comedy', 'Documentary', 'Drama', 'Fantasy', 'Horror', 'Music', 'Romance', 'Sci-Fi', 'Sports', 'Thriller', 'Travel', 'Gaming', 'Cooking', 'Fitness', 'Education', 'Technology', 'Nature', 'Art', 'Lifestyle', 'Vlogs', 'Tutorials'
    ];
    
    let categoriesSet = new Set();
    if (category) categoriesSet.add(category);
    
    const combinedText = ((title || "") + " " + (description || "")).toLowerCase();
    CATEGORIES_NAMES.forEach(catName => {
        if (combinedText.includes(catName.toLowerCase())) {
            categoriesSet.add(catName);
        }
    });

    const categoriesString = Array.from(categoriesSet).join(',');

    db.run(`INSERT INTO videos (title, description, tags, duration, quality, views, rating, daysAgo, channel, category, thumb, comments)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [title, description, tags, duration || '3:45', quality || '1080p', 0, 0, 0, channel, categoriesString, thumb || 'hsl(200, 30%, 15%)', 0],
        function(err) {
            if (err) {
                console.error(`[VIDEO UPLOAD] Error: ${err.message}`);
                return res.status(500).json({ error: err.message });
            }
            console.log(`[VIDEO UPLOAD] Success! New video ID: ${this.lastID}`);
            res.json({ id: this.lastID, success: true });
        });
});

app.post('/api/register', (req, res) => {
    const { username, email, password } = req.body;
    const id = 'user_' + Math.floor(Math.random() * 1000000);
    
    db.get("SELECT * FROM users WHERE email = ?", [email], (err, row) => {
        if (row) return res.status(400).json({ error: 'Email already exists' });
        
        db.run("INSERT INTO users (id, name, email, password, provider) VALUES (?, ?, ?, ?, ?)",
            [id, username, email, password, 'internal'],
            (err) => {
                if (err) return res.status(500).json({ error: err.message });
                res.json({ success: true, user: { id, name: username, email, provider: 'internal' } });
            });
    });
});

app.post('/api/login', (req, res) => {
    const { email, password, provider, id, name } = req.body;
    
    if (provider === 'google') {
        db.run("INSERT OR REPLACE INTO users (id, name, email, provider) VALUES (?, ?, ?, ?)", 
            [id, name, email, provider], 
            (err) => res.json({ success: true }));
    } else {
        db.get("SELECT * FROM users WHERE email = ? AND password = ?", [email, password], (err, row) => {
            if (row) {
                res.json({ success: true, user: { id: row.id, name: row.name, email: row.email, provider: row.provider } });
            } else {
                res.status(401).json({ error: 'Invalid credentials' });
            }
        });
    }
});

app.post('/api/user/update', (req, res) => {
    const { userId, name, avatar, bio } = req.body;
    db.run("UPDATE users SET name = ?, avatar = ?, bio = ? WHERE id = ?",
        [name, avatar, bio, userId],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true, user: { id: userId, name, avatar, bio } });
        });
});

app.get('/api/user/:name', (req, res) => {
    db.get("SELECT id, name, email, avatar, bio, provider FROM users WHERE name = ?", [req.params.name], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        res.json(row || { error: 'User not found' });
    });
});

app.get('/api/comments/:video_id', (req, res) => {
    db.all("SELECT * FROM user_comments WHERE video_id = ?", [req.params.video_id], (err, rows) => res.json(rows));
});

app.post('/api/comments', (req, res) => {
    const { video_id, text, author, time, parent_id } = req.body;
    if (!video_id || !text || !author) {
        return res.status(400).json({ error: 'Missing required fields' });
    }
    db.run("INSERT INTO user_comments (video_id, text, author, time, parent_id) VALUES (?, ?, ?, ?, ?)",
        [video_id, text, author, time || 'Just now', parent_id || null],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            const newComment = { id: this.lastID, video_id, text, author, time: time || 'Just now', parent_id };
            realTimeEvents.emit('update', { type: 'new_comment', data: newComment });
            res.json({ id: this.lastID, success: true });
        });
});

app.delete('/api/comments/:id', (req, res) => {
    const { id } = req.params;
    db.run("DELETE FROM user_comments WHERE id = ?", [id], function(err) {
        if (err) return res.status(500).json({ error: err.message });
        realTimeEvents.emit('update', { type: 'delete_comment', data: { id } });
        res.json({ success: true, changes: this.changes });
    });
});

app.get('/api/realtime', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const onUpdate = (payload) => {
        res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    realTimeEvents.on('update', onUpdate);
    req.on('close', () => {
        realTimeEvents.removeListener('update', onUpdate);
    });
});

app.get('/api/interactions/:user_id', (req, res) => {
    const userId = req.params.user_id;
    const items = [
        { key: 'likes', table: 'likes', col: 'video_id' },
        { key: 'dislikes', table: 'dislikes', col: 'video_id' },
        { key: 'favorites', table: 'favorites', col: 'video_id' },
        { key: 'watch_later', table: 'watch_later', col: 'video_id' },
        { key: 'subscriptions', table: 'subscriptions', col: 'channel_name' },
        { key: 'friends', table: 'friends', col: 'friend_name' }
    ];

    const interactions = {};
    let completed = 0;

    items.forEach(item => {
        db.all(`SELECT ${item.col} FROM ${item.table} WHERE user_id = ?`, [userId], (err, rows) => {
            if (err) {
                console.error(`Error fetching ${item.key}:`, err.message);
                interactions[item.key] = [];
            } else {
                interactions[item.key] = rows ? rows.map(r => r[item.col]) : [];
            }
            completed++;
            if (completed === items.length) {
                res.json(interactions);
            }
        });
    });
});

const ALLOWED_INTERACTIONS = ['likes', 'dislikes', 'favorites', 'subscriptions', 'friends', 'watch_later'];

app.post('/api/interactions/toggle', (req, res) => {
    const { type, id, user_id, active } = req.body;
    
    if (!ALLOWED_INTERACTIONS.includes(type)) {
        return res.status(400).json({ error: 'Invalid interaction type' });
    }

    const table = type;
    const col = type === 'subscriptions' ? 'channel_name' : type === 'friends' ? 'friend_name' : 'video_id';
    
    if (active) {
        db.run(`INSERT OR IGNORE INTO ${table} (${col}, user_id) VALUES (?, ?)`, [id, user_id], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true });
        });
    } else {
        db.run(`DELETE FROM ${table} WHERE ${col} = ? AND user_id = ?`, [id, user_id], (err) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true });
        });
    }
});

// Endpoint to handle button clicks
app.post('/button-click', (req, res) => {
  const { action } = req.body;

  if (!action) {
    return res.status(400).json({ error: 'Action is required' });
  }

  const query = 'INSERT INTO actions (action_name) VALUES (?)';
  db.run(query, [action], function (err) {
    if (err) {
      console.error('Error inserting action:', err.message);
      return res.status(500).json({ error: 'Database error' });
    }

    res.status(200).json({ message: 'Action recorded', id: this.lastID });
  });
});

// Endpoint to handle file uploads
app.post('/upload', upload.single('profilePicture'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }

  const filePath = `/uploads/${req.file.filename}`;
  res.status(200).json({ message: 'File uploaded successfully', filePath });
});

app.post('/api/verify', (req, res) => {
    const { user_id, channel_name, category, subscribers, reason, links } = req.body;
    if (!user_id || !channel_name) return res.status(400).json({ error: 'Missing required fields' });

    db.run(`INSERT INTO verifications (user_id, channel_name, category, subscribers, reason, links) VALUES (?, ?, ?, ?, ?, ?)`,
        [user_id, channel_name, category, subscribers, reason, links],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true, id: this.lastID });
        });
});

// AI Memory Endpoints
app.post('/api/ai/save', (req, res) => {
    const { user_id, role, content } = req.body;
    db.run(`INSERT INTO ai_messages (user_id, role, content) VALUES (?, ?, ?)`,
        [user_id || 'guest', role, content],
        function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true });
        });
});

app.get('/api/ai/history/:user_id', (req, res) => {
    db.all(`SELECT role, content, timestamp FROM ai_messages WHERE user_id = ? ORDER BY timestamp ASC`,
        [req.params.user_id],
        (err, rows) => {
            if (err) return res.status(500).json({ error: err.message });
            res.json(rows);
        });
});

app.listen(port, () => {
    console.log(`VStv backend listening at http://localhost:${port}`);
});
