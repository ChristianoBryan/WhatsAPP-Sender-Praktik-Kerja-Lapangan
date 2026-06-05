const mysql = require('mysql2/promise');

const database = mysql.createPool({
  host: '127.0.0.1',
  user: 'root',
  password: '',
  database: 'whatsapp_sender',
  waitForConnections: true,
  connectionLimit: 10
});

module.exports = database;
