const Ticket = require("../models/Ticket");

const { slaHours, buildSlaTimer } = Ticket;

const withSubject = (ticket) => {
  const data = typeof ticket?.toObject === "function" ? ticket.toObject() : ticket;

  if (!data) {
    return data;
  }

  const normalizedTitle = (data.title ?? data.subject ?? "").trim();

  return {
    ...data,
    title: normalizedTitle,
    subject: normalizedTitle,
  };
};

// ✅ Create Ticket
exports.createTicket = async (req, res) => {
  try {
    const {
      user,
      title,
      subject,
      description,
      category,
      priority = "Low",
      assignedTo = null,
      attachments = [],
      status = assignedTo ? "Assigned" : "Open",
      comments = [],
    } = req.body;

    const normalizedTitle = (title ?? subject ?? "").trim();
    const normalizedDescription = String(description ?? "").trim();

    if (!normalizedTitle || !normalizedDescription) {
      return res
        .status(400)
        .json({ message: "Subject / Title and Description are required" });
    }

    const slaTimer = buildSlaTimer(priority);

    const ticket = await Ticket.createTicket({
      title: normalizedTitle,
      subject: normalizedTitle,
      description: normalizedDescription,
      user,
      category,
      priority,
      assignedTo,
      attachments,
      status,
      comments,
      slaTimer,
    });

    res.status(201).json({
      message: "✅ Ticket Created",
      data: withSubject(ticket),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ✅ Get All Tickets
exports.getTickets = async (req, res) => {
  try {
    const tickets = await Ticket.getTickets();
    res.json(tickets.map(withSubject));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ✅ Get Single Ticket
exports.getTicketById = async (req, res) => {
  try {
    const ticket = await Ticket.getTicketById(req.params.id);

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    res.json(withSubject(ticket));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ✅ Update Ticket
exports.updateTicket = async (req, res) => {
  try {
    const update = { ...req.body };

    if (typeof update.subject === "string" && !update.title) {
      update.title = update.subject;
    }

    if (typeof update.subject === "string") {
      update.subject = update.subject.trim();
    }

    if (typeof update.title === "string") {
      update.title = update.title.trim();
    }

    if (update.title || update.subject) {
      const normalizedTitle = String(update.title ?? update.subject).trim();
      update.title = normalizedTitle;
      update.subject = normalizedTitle;
    }

    if (typeof update.description === "string") {
      update.description = update.description.trim();
    }

    if (update.priority && slaHours[update.priority]) {
      update.slaTimer = buildSlaTimer(update.priority);
    }

    const ticket = await Ticket.updateTicket(req.params.id, update);

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    res.json({
      message: "✅ Ticket Updated",
      data: withSubject(ticket),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ✅ Add Comment
exports.addTicketComment = async (req, res) => {
  try {
    const { sender, message } = req.body;

    if (!sender || !message) {
      return res.status(400).json({ message: "sender and message are required" });
    }

    const ticket = await Ticket.getTicketById(req.params.id);

    if (!ticket) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    const updatedTicket = await Ticket.addComment(req.params.id, {
      sender,
      message,
    });

    res.json({
      message: "✅ Comment Added",
      data: withSubject(updatedTicket),
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};

// ✅ Delete Ticket
exports.deleteTicket = async (req, res) => {
  try {
    const deleted = await Ticket.deleteTicket(req.params.id);

    if (!deleted) {
      return res.status(404).json({ message: "Ticket not found" });
    }

    res.json({ message: "🗑️ Ticket Deleted" });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
};