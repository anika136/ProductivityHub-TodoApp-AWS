const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const fs = require('fs');

class Database {
    constructor() {
        this.db = new sqlite3.Database(path.join(__dirname, 'productivity.db'));
        this.init();
    }

    init() {
        const schemaPath = path.join(__dirname, 'init.sql');
        const schema = fs.readFileSync(schemaPath, 'utf8');
        
        this.db.exec(schema, (err) => {
            if (err) {
                console.error('Database initialization error:', err);
            } else {
                console.log('Database initialized successfully');
            }
        });
    }

    // User operations
    createUser(email, username, hashedPassword) {
        return new Promise((resolve, reject) => {
            const stmt = this.db.prepare('INSERT INTO users (email, username, password) VALUES (?, ?, ?)');
            stmt.run([email, username, hashedPassword], function(err) {
                if (err) reject(err);
                else resolve({ id: this.lastID, email, username });
            });
            stmt.finalize();
        });
    }

    getUserByEmail(email) {
        return new Promise((resolve, reject) => {
            this.db.get('SELECT * FROM users WHERE email = ?', [email], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });
    }

    getUserById(id) {
        return new Promise((resolve, reject) => {
            this.db.get('SELECT * FROM users WHERE id = ?', [id], (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });
    }

    // Todo operations
    getTodosByUser(userId) {
        return new Promise((resolve, reject) => {
            this.db.all(`
                SELECT t.*, tl.name as list_name, tl.color as list_color 
                FROM todos t 
                LEFT JOIN todo_lists tl ON t.list_id = tl.id 
                WHERE t.user_id = ? 
                ORDER BY t.created_at DESC
            `, [userId], (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    }

    createTodo(userId, listId, title, description, priority, dueDate, tags) {
        return new Promise((resolve, reject) => {
            const stmt = this.db.prepare(`
                INSERT INTO todos (user_id, list_id, title, description, priority, due_date, tags) 
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `);
            stmt.run([userId, listId, title, description, priority, dueDate, tags], function(err) {
                if (err) reject(err);
                else resolve({ id: this.lastID });
            });
            stmt.finalize();
        });
    }

    updateTodo(todoId, userId, updates) {
        return new Promise((resolve, reject) => {
            const fields = Object.keys(updates).map(key => `${key} = ?`).join(', ');
            const values = Object.values(updates);
            values.push(todoId, userId);

            const query = `UPDATE todos SET ${fields}, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?`;
            this.db.run(query, values, function(err) {
                if (err) reject(err);
                else resolve({ changes: this.changes });
            });
        });
    }

    deleteTodo(todoId, userId) {
        return new Promise((resolve, reject) => {
            this.db.run('DELETE FROM todos WHERE id = ? AND user_id = ?', [todoId, userId], function(err) {
                if (err) reject(err);
                else resolve({ changes: this.changes });
            });
        });
    }

    // Todo Lists operations
    getTodoListsByUser(userId) {
        return new Promise((resolve, reject) => {
            this.db.all('SELECT * FROM todo_lists WHERE user_id = ?', [userId], (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    }

    createTodoList(userId, name, description, color) {
        return new Promise((resolve, reject) => {
            const stmt = this.db.prepare('INSERT INTO todo_lists (user_id, name, description, color) VALUES (?, ?, ?, ?)');
            stmt.run([userId, name, description, color], function(err) {
                if (err) reject(err);
                else resolve({ id: this.lastID });
            });
            stmt.finalize();
        });
    }
}

module.exports = new Database();