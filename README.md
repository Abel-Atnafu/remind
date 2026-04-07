# PulseRemind Fullstack

Ecstatic reminder app with:
- Express backend API for reminders
- File-based persistence (`data/reminders.json`)
- AI productivity chatbot endpoint (`/api/chat`)

## Run

1. Install dependencies:
   - `npm install`
2. Copy env:
   - `copy .env.example .env` (Windows PowerShell)
3. Add your key in `.env`:
   - `OPENAI_API_KEY=...`
4. Start app:
   - `npm start`
5. Open:
   - [http://localhost:3000](http://localhost:3000)

## API

- `GET /api/health`
- `GET /api/reminders`
- `POST /api/reminders`
- `PUT /api/reminders/:id`
- `DELETE /api/reminders/:id`
- `POST /api/chat`

