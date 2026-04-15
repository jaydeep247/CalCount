const { Pool } = require("pg");

let pool;

const getPool = () => {
  if (!pool) {
    pool = process.env.DATABASE_URL
      ? new Pool({ connectionString: process.env.DATABASE_URL })
      : new Pool({
          host: process.env.PGHOST || "localhost",
          port: Number(process.env.PGPORT || 5432),
          user: process.env.PGUSER || "postgres",
          password: process.env.PGPASSWORD || "Jaydeep123",
          database: process.env.PGDATABASE || "calcount",
        });

    pool.on("error", (error) => {
      console.error("❌ PostgreSQL pool error:", error.message);
    });
  }

  return pool;
};

const initializeDatabase = async () => {
  const client = await getPool().connect();

  try {
    await client.query(`
      CREATE SEQUENCE IF NOT EXISTS ticket_number_seq START WITH 1001 INCREMENT BY 1;
    `);

    await client.query(`
      CREATE TABLE IF NOT EXISTS tickets (
        id BIGSERIAL PRIMARY KEY,
        ticket_id TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        subject TEXT,
        description TEXT NOT NULL,
        user_name TEXT NOT NULL,
        category TEXT NOT NULL CHECK (category IN ('API', 'Billing', 'Server', 'Other')),
        priority TEXT NOT NULL DEFAULT 'Low' CHECK (priority IN ('Low', 'Medium', 'High', 'Critical')),
        status TEXT NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Assigned', 'In Progress', 'Escalated', 'Resolved', 'Closed', 'On Hold')),
        assigned_to TEXT,
        attachments JSONB NOT NULL DEFAULT '[]'::jsonb,
        comments JSONB NOT NULL DEFAULT '[]'::jsonb,
        sla_timer TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_tickets_created_at ON tickets (created_at DESC);
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets (status);
    `);

    await client.query(`
      CREATE INDEX IF NOT EXISTS idx_tickets_priority ON tickets (priority);
    `);

    const { rows } = await client.query(`
      SELECT COALESCE(MAX(CAST(SUBSTRING(ticket_id FROM 5) AS INTEGER)), 1000) AS max_ticket_number
      FROM tickets
      WHERE ticket_id ~ '^TCK-[0-9]+$';
    `);

    const nextTicketNumber = Number(rows[0]?.max_ticket_number ?? 1000) + 1;

    await client.query("SELECT setval('ticket_number_seq', $1, false)", [nextTicketNumber]);
  } finally {
    client.release();
  }
};

const connectDB = async () => {
  try {
    await initializeDatabase();
    console.log("✅ PostgreSQL Connected");
  } catch (error) {
    console.error("❌ DB Error:", error.message);
    process.exit(1);
  }
};

module.exports = connectDB;
module.exports.getPool = getPool;
module.exports.initializeDatabase = initializeDatabase;