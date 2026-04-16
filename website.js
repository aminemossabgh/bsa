require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const path = require('path');

if (!process.env.SESSION_SECRET) {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('SESSION_SECRET environment variable is required');
  }
  console.warn('WARNING: SESSION_SECRET is not set. Falling back to a development secret.');
  process.env.SESSION_SECRET = 'development-secret';
}

const loadUser = require('./middleware/loadUser');
const notifService = require('./services/notifications');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Pass io to notification service
notifService.setIO(io);

// ─── View engine ──────────────────────────────────────────────────────────────
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ─── Middleware ────────────────────────────────────────────────────────────────
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
  store: new SQLiteStore({ db: 'sessions.db', dir: './prisma' }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 1000 * 60 * 60 * 24,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax'
  }
}));

app.use(loadUser);

// ─── Routes ───────────────────────────────────────────────────────────────────
app.use('/auth',          require('./routes/auth'));
app.use('/dashboard',     require('./routes/dashboard'));
app.use('/catalog',       require('./routes/catalog'));
app.use('/requests',      require('./routes/requests'));
app.use('/collections',   require('./routes/collections'));
app.use('/notifications', require('./routes/notifications'));
app.use('/admin',         require('./routes/admin'));
app.use('/reports',       require('./routes/reports'));

// Root redirect
app.get('/', (req, res) => {
  if (req.session && req.session.userId) return res.redirect('/dashboard');
  res.redirect('/auth/login');
});

// ─── Socket.IO ────────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  socket.on('join', (userId) => {
    socket.join(`user_${userId}`);
  });
});

// ─── 404 handler ──────────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).render('shared/error', {
    user: res.locals.user,
    title: '404 Not Found',
    message: 'The page you are looking for does not exist.'
  });
});

// ─── Error handler ────────────────────────────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('shared/error', {
    user: res.locals.user,
    title: 'Server Error',
    message: 'Something went wrong. Please try again.'
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Smart Inventory running on http://localhost:${PORT}`));

module.exports = { app, io };
