const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, "data");
const DATA_FILE = path.join(DATA_DIR, "reminders.json");

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.get("/", (_req, res) => {
  res.sendFile(path.join(__dirname, "app.html"));
});
app.use(express.static(__dirname));

function ensureStore() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) fs.writeFileSync(DATA_FILE, "[]", "utf8");
}

function readReminders() {
  ensureStore();
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeReminders(reminders) {
  ensureStore();
  fs.writeFileSync(DATA_FILE, JSON.stringify(reminders, null, 2), "utf8");
}

function normalizeReminder(input) {
  const priority = ["high", "medium", "low"].includes(input.priority) ? input.priority : "medium";
  const recurring = ["none", "daily", "weekly", "monthly"].includes(input.recurring) ? input.recurring : "none";
  return {
    id: input.id || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: String(input.title || "").trim().slice(0, 100),
    description: String(input.description || "").slice(0, 500),
    dueAt: String(input.dueAt || ""),
    category: String(input.category || "").slice(0, 40),
    priority,
    recurring,
    done: Boolean(input.done),
    createdAt: input.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "PulseRemind API" });
});

app.get("/api/reminders", (_req, res) => {
  res.json(readReminders());
});

app.post("/api/reminders", (req, res) => {
  const reminder = normalizeReminder(req.body || {});
  if (!reminder.title) return res.status(400).json({ error: "Title is required." });
  const reminders = readReminders();
  reminders.unshift(reminder);
  writeReminders(reminders);
  res.status(201).json(reminder);
});

app.put("/api/reminders/:id", (req, res) => {
  const { id } = req.params;
  const reminders = readReminders();
  const idx = reminders.findIndex((r) => r.id === id);
  if (idx === -1) return res.status(404).json({ error: "Reminder not found." });
  const updated = normalizeReminder({ ...reminders[idx], ...req.body, id });
  reminders[idx] = updated;
  writeReminders(reminders);
  res.json(updated);
});

app.delete("/api/reminders/:id", (req, res) => {
  const { id } = req.params;
  const reminders = readReminders();
  const next = reminders.filter((r) => r.id !== id);
  writeReminders(next);
  res.status(204).send();
});

app.post("/api/chat", async (req, res) => {
  const message = String(req.body?.message || "").trim();
  const reminders = Array.isArray(req.body?.reminders) ? req.body.reminders.slice(0, 40) : [];
  if (!message) return res.status(400).json({ error: "Message is required." });

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const active = reminders.filter((r) => !r.done).length;
    const overdue = reminders.filter((r) => {
      if (r.done || !r.dueAt) return false;
      const t = new Date(r.dueAt).getTime();
      return Number.isFinite(t) && t < Date.now();
    }).length;
    return res.json({
      reply:
        `AI key is not set yet. Quick coaching for now: you have ${active} active reminder(s)` +
        ` and ${overdue} overdue. Start with one 15-minute high-priority task, then clear one overdue item.`
    });
  }

  const context = reminders
    .map((r) => `- ${r.done ? "[Done]" : "[Active]"} ${r.title} | priority: ${r.priority} | due: ${r.dueAt || "none"}`)
    .join("\n");

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-4o-mini",
        temperature: 0.7,
        messages: [
          {
            role: "system",
            content:
              "You are PulseCoach, a concise and motivating reminder assistant. Give practical next actions in short bullet points. Keep replies under 120 words."
          },
          {
            role: "user",
            content: `User question: ${message}\n\nCurrent reminders:\n${context || "(none)"}`
          }
        ]
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      return res.status(502).json({ error: `AI provider error: ${errText}` });
    }

    const data = await response.json();
    const reply = data?.choices?.[0]?.message?.content?.trim() || "I could not generate a response.";
    return res.json({ reply });
  } catch (err) {
    return res.status(500).json({ error: `Chat failed: ${err.message}` });
  }
});

app.listen(PORT, () => {
  ensureStore();
  console.log(`PulseRemind server running at http://localhost:${PORT}`);
});
