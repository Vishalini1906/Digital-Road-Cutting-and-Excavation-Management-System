# **Digital Road Cutting and Excavation Permission Management System**

A centralized digital portal for requesting, approving, and tracking road-cutting and excavation permits, designed for Ballari City Municipal Corporation, Karnataka.
It tracks every excavation from initial application and department routing through live GPS work monitoring, citizen complaint handling, and verified road restoration.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?logo=express)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)
![Mapbox](https://img.shields.io/badge/Mapbox_GL_JS-000000?logo=mapbox)

## **Contents**

- [Application Screenshots](#application-screenshots)
- [The Problem](#the-problem)
- [Features](#features)
- [System Architecture](#system-architecture)
- [Application Workflow](#application-workflow)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Testing](#testing)
- [Security](#security)
- [Future Scope](#future-scope)
- [Team](#team)

## **Application Screenshots**

### **Landing Page**
<img width="801" height="502" alt="Landing Page" src="https://github.com/user-attachments/assets/f9996d63-3f64-40ea-9d3c-82c3924df9e1" />

### **Login Page with Portal Selection**
<img width="941" height="448" alt="Login Page with Portal Selection" src="https://github.com/user-attachments/assets/f29300bc-e12d-4878-a86f-8bdafa854cfc" />

### **Applicant Dashboard**
<img width="928" height="448" alt="Applicant Dashboard" src="https://github.com/user-attachments/assets/5067e332-aa72-4084-bc99-5d64575b90cb" />

### **Active Sites Map of the Officials Portal and Dashboard**
<img width="953" height="509" alt="Officials Portal Active Sites Map" src="https://github.com/user-attachments/assets/3f7f9b65-6e07-4b04-8c1e-bd77bbc53bd3" />
<img width="953" height="459" alt="Officials Portal Dashboard" src="https://github.com/user-attachments/assets/133a4712-160b-42c7-a311-a9782c9f2eb9" />

## **The Problem**

Roads are cut again and again for water, drainage, electrical and telecom work. Our team's survey at the Ballari City Corporation found that this work is not tracked after permission is given. Nobody can see from one place which sites are open, which are delayed, or which roads are still waiting to be restored.

This system follows each permit from application to verified road restoration.

## **Features**

### **Applicants**
- Register, submit requests with a map location and documents, and track status
- Start, pause, resume and stop GPS tracking for approved work
- Report progress and upload restoration photographs

### **Municipal Officers and Department Heads**
- Approve, reject or return applications, with deadlines and work conditions
- Monitor sites on a map, with overdue work shown in red
- Handle complaints and verify restoration before closure

### **Super Admin**
- Create official accounts, manage departments and applicants
- View city-wide analytics and the excavation map

### **Citizens**
- Report and track road problems without an account

### **Departments Covered**

Road and Infrastructure · Water Supply · Underground Drainage · Electrical · Telecom and Utilities

## **System Architecture**

The system follows a three-tier client-server architecture. The React frontend sends requests to the Express backend, which checks identity and role, validates the data, and reads from or writes to Supabase. The browser never writes to the database directly.

![System Architecture](docs/diagrams/architecture.svg)

### **Architecture Workflow**

1. **User Interface:** Each role works through its own portal. Citizens use the public page without an account.
2. **Backend Processing:** Express handles API requests, applies the workflow rules and routes each case to a department.
3. **Authentication:** Passwords are hashed with `scrypt`, and signed session tokens are checked on every protected request.
4. **Data and Files:** Supabase PostgreSQL stores records, and Supabase Storage holds photographs and documents.
5. **Maps and Tracking:** Mapbox displays sites, and the browser Geolocation API supplies coordinates during work.
6. **Analytics:** Recharts draws the dashboard charts.

## **Application Workflow**

![Application Workflow](docs/diagrams/application-workflow.svg)

### **Workflow Steps**

1. **Apply:** The applicant submits the road, ward, dimensions, dates, map location and documents.
2. **Route:** The system creates a number such as `RC-2026-0001` and assigns a department.
3. **Review:** An official approves, rejects or asks for correction.
4. **Work:** The applicant starts, pauses and resumes work while location and progress are recorded.
5. **Restore:** Restoration photographs are uploaded for verification.
6. **Close:** The application closes only after an official approves the proof.

### **Complaint Workflow**

![Complaint Workflow](docs/diagrams/complaint-workflow.svg)

### **Map Marker Colours**

| Colour | Meaning |
|---|---|
| Green | Work in progress, within deadline |
| Red | Deadline crossed |
| Yellow | Not started, paused, awaiting restoration or under process |
| Grey | Closed or rejected |

## **Tech Stack**

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS |
| Backend | Express (TypeScript) |
| Database and storage | Supabase (PostgreSQL, Storage) |
| Maps and charts | Mapbox GL JS, Geolocation API, Recharts |
| Testing | Node.js test runner |

## **Getting Started**

### **Prerequisites**

- Node.js and npm
- A Supabase project
- A Mapbox access token (optional: without it, a simplified demo map is shown)

### **Installation**

```bash
git clone https://github.com/Vishalini1906/Digital-Road-Cutting-and-Excavation-Management-System.git
cd Digital-Road-Cutting-and-Excavation-Management-System
npm install
```

### **Configuration**

1. Run `supabase/schema.sql` in your Supabase project.
2. Copy `.env.example` to `.env` and fill in the values:

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Supabase project URL (server) |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side database key |
| `VITE_SUPABASE_URL` | Supabase project URL (browser) |
| `VITE_SUPABASE_ANON_KEY` | Public Supabase key |
| `VITE_MAPBOX_ACCESS_TOKEN` | Mapbox public token |
| `SESSION_SECRET` | Signs session tokens; set it so logins survive a server restart |
| `SUPER_ADMIN_PASSCODE` | Optional Super Admin override |

Never commit `.env`. The service-role key and session secret must stay on the server.

### **Run**

```bash
npm run dev
```

Open `http://localhost:3000`. Allow location access in the browser to use real GPS tracking.

### **Other Scripts**

| Command | Description |
|---|---|
| `npm run build` | Builds the frontend and bundles the server |
| `npm start` | Starts the built application (macOS and Linux syntax) |
| `npm run lint` | Runs the TypeScript compiler check |

## **Testing**

```bash
node --import tsx --test src/utils/*.test.ts
```

Nine unit tests on the core rules passed. They cover reference numbering, department routing, status transitions, marker colours, input validation, password handling and session tokens. End-to-end system tests are planned and not yet reported.

## **Security**

- Passwords are stored as salted `scrypt` hashes
- Session tokens are signed with HMAC-SHA256 and have an expiry
- Role-based access is checked on the server
- Row Level Security is enabled on database tables
- Uploads are limited to JPEG, PNG, WebP and PDF, up to 4 MB

Uploaded files are currently reachable through public links. Restrict this before any real use.

## **Future Scope**

- [ ] Email or OTP verification and SMS notifications
- [ ] Mobile app with background location tracking
- [ ] Online fee and deposit payment, permits with QR codes
- [ ] Kannada interface
- [ ] Reports on delays and contractor performance

## **Team**

- Vishalini M ([@Vishalini1906](https://github.com/Vishalini1906))
- Sanjeev K S
- Shri Raksha
- T G Varun Kumar

---

> *"Good roads connect cities; accountable governance keeps them intact."*
> Built to make every road excavation transparent, traceable, and properly restored.
