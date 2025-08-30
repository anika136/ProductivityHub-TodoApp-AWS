const express = require('express');
const bcrypt = require('bcrypt');
const session = require('express-session');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');
const { body, validationResult } = require('express-validator');
const moment = require('moment');
const path = require('path');

const db = require('./database/db');
const { authenticateToken, generateToken } = require('./middleware/auth');

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet({
    contentSecurityPolicy: false,
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100
});
app.use(limiter);

// Session configuration
app.use(session({
    secret: process.env.SESSION_SECRET || 'your-session-secret-change-in-production',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 24 * 60 * 60 * 1000 }
}));

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Set EJS as view engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Helper function
app.locals.moment = moment;

// PUBLIC ROUTES
app.get('/', (req, res) => {
    if (req.session.token) {
        return res.redirect('/dashboard');
    }
    res.render('landing');
});

app.get('/login', (req, res) => {
    if (req.session.token) {
        return res.redirect('/dashboard');
    }
    res.render('auth/login', { error: null });
});

app.get('/register', (req, res) => {
    if (req.session.token) {
        return res.redirect('/dashboard');
    }
    res.render('auth/register', { error: null });
});

// REGISTER POST
app.post('/register', async (req, res) => {
    try {
        const { email, username, password, confirmPassword } = req.body;

        if (password !== confirmPassword) {
            return res.render('auth/register', { error: 'Passwords do not match' });
        }

        if (password.length < 6) {
            return res.render('auth/register', { error: 'Password must be at least 6 characters' });
        }

        const existingUser = await db.getUserByEmail(email);
        if (existingUser) {
            return res.render('auth/register', { error: 'Email already registered' });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const user = await db.createUser(email, username, hashedPassword);
        
        const token = generateToken(user);
        req.session.token = token;

        res.redirect('/dashboard');
    } catch (error) {
        console.error('Registration error:', error);
        res.render('auth/register', { error: 'Registration failed. Please try again.' });
    }
});

// LOGIN POST
app.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        const user = await db.getUserByEmail(email);
        if (!user) {
            return res.render('auth/login', { error: 'Invalid email or password' });
        }

        const isValidPassword = await bcrypt.compare(password, user.password);
        if (!isValidPassword) {
            return res.render('auth/login', { error: 'Invalid email or password' });
        }

        const token = generateToken(user);
        req.session.token = token;

        res.redirect('/dashboard');
    } catch (error) {
        console.error('Login error:', error);
        res.render('auth/login', { error: 'Login failed. Please try again.' });
    }
});

// LOGOUT
app.post('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

// PROTECTED ROUTES
app.use(authenticateToken);

// DASHBOARD
app.get('/dashboard', async (req, res) => {
    try {
        const todos = await db.getTodosByUser(req.user.id);
        const todoLists = await db.getTodoListsByUser(req.user.id);
        
        const totalTodos = todos.length;
        const completedTodos = todos.filter(t => t.completed).length;
        const todayTodos = todos.filter(t => {
            return moment(t.due_date).isSame(moment(), 'day');
        });
        const overdueTodos = todos.filter(t => {
            return moment(t.due_date).isBefore(moment()) && !t.completed;
        });

        res.render('dashboard', {
            user: req.user,
            todos,
            todoLists,
            stats: {
                total: totalTodos,
                completed: completedTodos,
                today: todayTodos.length,
                overdue: overdueTodos.length
            }
        });
    } catch (error) {
        console.error('Dashboard error:', error);
        res.status(500).send('Error loading dashboard');
    }
});


// Add these routes after the dashboard route and before API routes

// Todos page
app.get('/todos', async (req, res) => {
    try {
        const todos = await db.getTodosByUser(req.user.id);
        const todoLists = await db.getTodoListsByUser(req.user.id);
        res.render('todos/index', { todos, todoLists, user: req.user });
    } catch (error) {
        console.error('Todos error:', error);
        res.status(500).send('Error loading todos');
    }
});

// Projects page
app.get('/projects', (req, res) => {
    res.render('projects/index', { user: req.user });
});

// Notes page
app.get('/notes', (req, res) => {
    res.render('notes/index', { user: req.user });
});

// Calendar page
app.get('/calendar', (req, res) => {
    res.render('calendar/index', { user: req.user });
});

// API ROUTES
app.get('/api/todos', async (req, res) => {
    try {
        const todos = await db.getTodosByUser(req.user.id);
        res.json(todos);
    } catch (error) {
        res.status(500).json({ error: 'Failed to fetch todos' });
    }
});

app.post('/api/todos', async (req, res) => {
    try {
        const { title, description, listId, priority, dueDate, tags } = req.body;
        const todo = await db.createTodo(req.user.id, listId, title, description, priority, dueDate, tags);
        res.status(201).json(todo);
    } catch (error) {
        res.status(500).json({ error: 'Failed to create todo' });
    }
});
app.post('/api/todos', async (req, res) => {
    try {
        const { title, description, listId, priority, dueDate, tags } = req.body;
        const todo = await db.createTodo(req.user.id, listId, title, description, priority, dueDate, tags);
        res.status(201).json(todo);
    } catch (error) {
        res.status(500).json({ error: 'Failed to create todo' });
    }
});

// ADD THESE TWO NEW ROUTES HERE:
app.put('/api/todos/:id', async (req, res) => {
    try {
        const result = await db.updateTodo(req.params.id, req.user.id, req.body);
        res.json(result);
    } catch (error) {
        console.error('Update todo error:', error);
        res.status(500).json({ error: 'Failed to update todo' });
    }
});

app.delete('/api/todos/:id', async (req, res) => {
    try {
        const result = await db.deleteTodo(req.params.id, req.user.id);
        res.json(result);
    } catch (error) {
        console.error('Delete todo error:', error);
        res.status(500).json({ error: 'Failed to delete todo' });
    }
});

// Health check (this should already be there)
app.get('/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date() });
});
// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'OK', timestamp: new Date() });
});

// Start server
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Productivity Platform running on http://0.0.0.0:${PORT}`);
});