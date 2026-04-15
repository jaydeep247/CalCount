const { randomInt } = require("crypto");
const { getPool } = require("../config/db");

const slaHours = {
  Low: 72,
  Medium: 48,
  High: 24,
  Critical: 12,
};

const TICKET_ID_PREFIX = "TCK-";

const toIsoString = (value) => {
  if (!value) {
    return null;
  }

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const normalizeComment = (comment = {}) => ({
  id: comment.id || `c_${Date.now()}_${randomInt(1000, 9999)}`,
  sender: comment.sender === "user" ? "user" : "agent",
  message: String(comment.message ?? "").trim(),
  createdAtISO: comment.createdAtISO || new Date().toISOString(),
});

const normalizeCommentList = (comments = []) => comments.map(normalizeComment);

const buildSlaTimer = (priority) => {
  return new Date(Date.now() + slaHours[priority] * 60 * 60 * 1000);
};

const rowToTicket = (row) => {
  if (!row) {
    return null;
  }

  const title = (row.title ?? row.subject ?? "").trim();

  return {
    id: row.ticket_id,
    ticketId: row.ticket_id,
    title,
    subject: title,
    description: row.description,
    user: row.user_name,
    category: row.category,
    priority: row.priority,
    status: row.status,
    assignedTo: row.assigned_to,
    attachments: Array.isArray(row.attachments) ? row.attachments : [],
    comments: Array.isArray(row.comments) ? row.comments : [],
    createdAt: toIsoString(row.created_at),
    updatedAt: toIsoString(row.updated_at),
    createdAtISO: toIsoString(row.created_at),
    updatedAtISO: toIsoString(row.updated_at),
    slaTimer: toIsoString(row.sla_timer),
  };
};

const nextTicketId = async () => {
  const { rows } = await getPool().query("SELECT nextval('ticket_number_seq') AS ticket_number");
  return `${TICKET_ID_PREFIX}${rows[0].ticket_number}`;
};

const createTicket = async (ticket) => {
  const pool = getPool();
  const ticketId = await nextTicketId();
  const comments = normalizeCommentList(ticket.comments);

  const { rows } = await pool.query(
    `
      INSERT INTO tickets (
        ticket_id,
        title,
        subject,
        description,
        user_name,
        category,
        priority,
        status,
        assigned_to,
        attachments,
        comments,
        sla_timer
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12)
      RETURNING *
    `,
    [
      ticketId,
      ticket.title,
      ticket.subject ?? ticket.title,
      ticket.description,
      ticket.user,
      ticket.category,
      ticket.priority,
      ticket.status,
      ticket.assignedTo,
      JSON.stringify(ticket.attachments ?? []),
      JSON.stringify(comments),
      ticket.slaTimer ?? null,
    ]
  );

  return rowToTicket(rows[0]);
};

const getTickets = async () => {
  const { rows } = await getPool().query("SELECT * FROM tickets ORDER BY created_at DESC");
  return rows.map(rowToTicket);
};

const getTicketById = async (ticketId) => {
  const { rows } = await getPool().query("SELECT * FROM tickets WHERE ticket_id = $1 LIMIT 1", [ticketId]);
  return rowToTicket(rows[0]);
};

const updateTicket = async (ticketId, update) => {
  const fields = [];
  const values = [];
  const addField = (column, value) => {
    values.push(value);
    fields.push(`${column} = $${values.length}`);
  };

  if (Object.prototype.hasOwnProperty.call(update, "title")) {
    addField("title", update.title);
  }

  if (Object.prototype.hasOwnProperty.call(update, "subject")) {
    addField("subject", update.subject);
  }

  if (Object.prototype.hasOwnProperty.call(update, "description")) {
    addField("description", update.description);
  }

  if (Object.prototype.hasOwnProperty.call(update, "user")) {
    addField("user_name", update.user);
  }

  if (Object.prototype.hasOwnProperty.call(update, "category")) {
    addField("category", update.category);
  }

  if (Object.prototype.hasOwnProperty.call(update, "priority")) {
    addField("priority", update.priority);
  }

  if (Object.prototype.hasOwnProperty.call(update, "status")) {
    addField("status", update.status);
  }

  if (Object.prototype.hasOwnProperty.call(update, "assignedTo")) {
    addField("assigned_to", update.assignedTo);
  }

  if (Object.prototype.hasOwnProperty.call(update, "attachments")) {
    addField("attachments", JSON.stringify(update.attachments ?? []));
  }

  if (Object.prototype.hasOwnProperty.call(update, "comments")) {
    addField("comments", JSON.stringify(normalizeCommentList(update.comments)));
  }

  if (Object.prototype.hasOwnProperty.call(update, "slaTimer")) {
    addField("sla_timer", update.slaTimer);
  }

  if (fields.length === 0) {
    return getTicketById(ticketId);
  }

  values.push(ticketId);

  const { rows } = await getPool().query(
    `
      UPDATE tickets
      SET ${fields.join(", ")}, updated_at = NOW()
      WHERE ticket_id = $${values.length}
      RETURNING *
    `,
    values
  );

  return rowToTicket(rows[0]);
};

const addComment = async (ticketId, comment) => {
  const pool = getPool();
  const normalizedComment = normalizeComment(comment);

  const { rows } = await pool.query(
    `
      UPDATE tickets
      SET comments = comments || $1::jsonb,
          updated_at = NOW()
      WHERE ticket_id = $2
      RETURNING *
    `,
    [JSON.stringify([normalizedComment]), ticketId]
  );

  return rowToTicket(rows[0]);
};

const deleteTicket = async (ticketId) => {
  const { rows } = await getPool().query(
    "DELETE FROM tickets WHERE ticket_id = $1 RETURNING ticket_id",
    [ticketId]
  );

  return rows.length > 0;
};

module.exports = {
  slaHours,
  buildSlaTimer,
  createTicket,
  getTickets,
  getTicketById,
  updateTicket,
  addComment,
  deleteTicket,
};