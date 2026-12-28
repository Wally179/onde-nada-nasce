const { Pool } = require('pg');
require('dotenv').config();

const LOCAL_DB_HOSTS = ['localhost', '127.0.0.1', '::1', 'db'];

// SSL é necessário em bancos na nuvem (ex.: Render), mas um PostgreSQL local
// não aceita SSL. DATABASE_SSL=true|false força o comportamento; sem ela,
// o SSL fica desligado só quando o banco está na própria máquina.
const shouldUseSsl = (connectionString) => {
  const flag = process.env.DATABASE_SSL;
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  try {
    const host = new URL(connectionString).hostname.replace(/^\[|\]$/g, '');
    return !LOCAL_DB_HOSTS.includes(host);
  } catch {
    return true;
  }
};

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({
  connectionString,
  ssl: shouldUseSsl(connectionString) ? { rejectUnauthorized: false } : false
});

const initDb = async () => {
  const client = await pool.connect();
  try {
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username VARCHAR(50) UNIQUE NOT NULL,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS saves (
        id SERIAL PRIMARY KEY,
        user_id INTEGER UNIQUE REFERENCES users(id),
        game_state JSONB NOT NULL,
        updated_at TIMESTAMP DEFAULT NOW()
      );
    `);

    // Memória dos personagens: gravada a cada conversa/ação, independente do save do orelhão.
    await client.query(`
      CREATE TABLE IF NOT EXISTS npc_memories (
        user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
        npc_id VARCHAR(60) NOT NULL,
        memory JSONB NOT NULL,
        updated_at TIMESTAMP DEFAULT NOW(),
        PRIMARY KEY (user_id, npc_id)
      );
    `);
    console.log('Database initialized successfully');
  } catch (err) {
    console.error('Error initializing database:', err);
  } finally {
    client.release();
  }
};

module.exports = {
  query: (text, params) => pool.query(text, params),
  initDb
};
