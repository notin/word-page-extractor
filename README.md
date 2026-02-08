# Word Page Extractor

A Next.js application that extracts a page range from a Word document (.docx) and saves it as a new file. **The original document is never modified.**

## Features

- Upload a Word document (.docx)
- Specify start and end page numbers
- Create a new Word document containing only the selected pages
- View the full file path where the new document was saved
- Output saved to `output/` folder in the project directory

## Prerequisites

- Node.js 18+ 
- npm or yarn

## Getting Started

### 1. Install dependencies

```bash
cd word-page-extractor
npm install
```

### 2. Run the development server

```bash
npm run dev
```

### 3. Open in browser

Navigate to [http://localhost:3000](http://localhost:3000)

### 4. Extract pages

1. Click **Choose File** and select a .docx file
2. Enter the **Start Page** (e.g., 2)
3. Enter the **End Page** (e.g., 5)
4. Click **Extract Pages**
5. The new document location will be displayed on success

## Output Location

Extracted documents are saved to:

```
<project-root>/output/<original-filename>_pages_<start>-<end>.docx
```

Example: If you extract pages 2–5 from `report.docx`, the output will be:

```
output/report_pages_2-5.docx
```

The full absolute path is shown in the UI after extraction.

## How It Works

- Page extraction relies on **explicit page breaks** in the document (Insert → Page Break in Word)
- Documents without explicit page breaks may not split correctly
- The app uses the Open XML structure of .docx files to preserve formatting

## Tech Stack

- Next.js 14 (App Router)
- TypeScript
- Tailwind CSS
- JSZip (for .docx zip handling)
- @xmldom/xmldom (for XML parsing)

## Scripts

| Command    | Description                    |
| ---------- | ------------------------------ |
| `npm run dev`   | Start development server       |
| `npm run build` | Build for production           |
| `npm run start` | Start production server        |
| `npm run lint`  | Run ESLint                     |
