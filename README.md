# Resume Analyzer

An AI-powered resume analyzer built with React + Vite. It compares your resume against a job description, identifies missing skills, and generates an improved resume — all directly in the browser using the Gemini API.

## Features

- **Resume Analysis** — Paste your resume once, save it locally, and reuse it across multiple job descriptions
- **ATS Match Score** — Get a match score (0–100) showing how well your resume fits the job
- **Missing Skills Detection** — Identifies skills in the job description that are absent from your resume
- **Skill Questionnaire** — Answer whether you know each missing skill and at what level (Beginner / Intermediate / Pro)
- **Improved Resume Generation** — Generates a polished, professional resume based on your answers
- **Score Comparison** — Shows original vs improved match score side by side
- **History** — All past analyses are saved in localStorage with virtual scrolling for performance
- **Saved Resumes** — Save, copy, and download improved resumes anytime

## Tech Stack

- **React 19** with Vite
- **Gemini API** (`gemini-3-flash-preview`) — called directly from the browser
- **react-markdown** — renders analysis and improved resume output
- **localStorage** — persists resume, history, and saved resumes

## Project Structure

```
Resume/
├── public/
│   ├── favicon.png
│   ├── icon.png
│   └── manifest.json
├── src/
│   ├── App.jsx       # Main app logic and UI
│   ├── App.css       # Styles
│   └── main.jsx      # React entry point
├── index.html
├── vite.config.js
└── .env
```

## Getting Started

### 1. Clone and install

```bash
npm install
```

### 2. Set up environment variables

Create a `.env` file in the `Resume/` folder:

```env
VITE_GEMINI_KEY=your_gemini_api_key_here
```

Get your API key from [Google AI Studio](https://aistudio.google.com/app/apikey).

### 3. Run the dev server

```bash
npm run dev
```

### 4. Build for production

```bash
npm run build
```

## Usage

1. Paste your full resume and click **Save Resume**
2. Paste a job description and click **Check / Analyze**
3. Review the match score and missing skills
4. Answer the skill questions in the modal
5. Click **Generate Improved Resume** to get an AI-enhanced version
6. Save or download the improved resume

## Notes

- All API calls are made client-side — no backend server is required
- Resume and history data are stored in `localStorage` (browser only, not synced)
- The `Server/` folder contains an older Express backend that is no longer used
