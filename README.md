# EduProctor - Online Examination System

A secure, full-stack examination platform built for high-integrity assessments.

## Tech Stack
- **Frontend**: React.js, Vite, Tailwind CSS, Framer Motion
- **Backend/Database**: Firebase (Firestore, Auth, Security Rules)
- **Utilities**: jsPDF (PDF results), PapaParse (CSV Import), Lucide React (Icons), Recharts (Analytics)

## Core Features

### 🛡️ Secure Proctoring Engine
- **Tab Switch Detection**: Automatically logs and warns students when they leave the exam tab.
- **Fullscreen Enforcement**: Forces students into fullscreen mode; detects exits.
- **Action Blocking**: Disables right-click, copy, paste, and common keyboard shortcuts.
- **Auto-Submission**: Submits exam automatically if violations exceed threshold or timer ends.
- **Activity Logging**: Real-time auditing of suspicious behavior for admins.

### 🎓 Student Module
- **Dashboard**: View active exams and personal performance history.
- **Exam Interface**: Randomized questions, mark for review, navigation panel, and auto-saving.
- **Results**: Detailed breakdown of score, correct/incorrect answers, and PDF certificate download.

### ⚙️ Admin Module
- **System Overview**: High-level statistics and activity charts.
- **Content Management**: Full CRUD for Exams and Questions.
- **Bulk Import**: Support for uploading MCQ questions via CSV files.
- **Auditing**: Dedicated portal to review proctor logs and student violations.

## Setup & Run

1. **Authentication**: Uses Firebase Auth. Role selection is available on the Registration page for ease of testing.
2. **Database**: Firestore is used for all data. Security rules are already deployed to ensure data integrity.
3. **CSV Import Format**:
   - `text`: Question text
   - `option_a`, `option_b`, `option_c`, `option_d`: MCQ options
   - `correct_option`: a, b, c, or d

## Project Goal
This system provides a comprehensive solution for distance learning assessments, ensuring that exams are conducted fairly while providing a professional dashboard experience for both students and administrators.
