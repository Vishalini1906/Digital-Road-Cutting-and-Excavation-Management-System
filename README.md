# Digital Road Cutting and Excavation Permission Management System

A web application for requesting, approving and tracking road-cutting work, designed for Ballari City Municipal Corporation, Karnataka.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?logo=express)
![Supabase](https://img.shields.io/badge/Supabase-3FCF8E?logo=supabase&logoColor=white)
![Mapbox](https://img.shields.io/badge/Mapbox_GL_JS-000000?logo=mapbox)

> **Note:** This is an academic prototype. It is not an official service of the corporation and has not been piloted there.

## Contents

- [The Problem](#the-problem)
- [Features](#features)
- [System Architecture](#system-architecture)
- [Application Workflow](#application-workflow)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Testing](#testing)
- [Security](#security)
- [Roadmap](#roadmap)
- [Team](#team)

## The Problem

Roads are cut again and again for water, drainage, electrical and telecom work. Our team's survey at the Ballari City Corporation found that this work is not tracked after permission is given. Nobody can see from one place which sites are open, which are delayed, or which roads are still waiting to be restored.

This system follows each permit from application to verified road restoration.

## Features

**Applicants**
- Register, submit requests with a map location and documents, and track status
- Start, pause, resume and stop GPS tracking for approved work
- Report progress and upload restoration photographs

**Municipal officers and department heads**
- Approve, reject or return applications, with deadlines and work conditions
- Monitor sites on a map, with overdue work shown in red
- Handle complaints and verify restoration before closure

**Super Admin**
- Create official accounts, manage departments and applicants
- View city-wide analytics and the excavation map

**Citizens**
- Report and track road problems without an account

### Departments covered

Road and Infrastructure · Water Supply · Underground Drainage · Electrical · Telecom and Utilities

## System Architecture

The system follows a three-tier client-server architecture. The React frontend sends requests to the Express backend, which checks identity and role, validates the data, and reads from or writes to Supabase. The browser never writes to the database directly.

```mermaid
flowchart TB

    U(["APPLICANTS · OFFICIALS · SUPER ADMIN · CITIZENS"])

    subgraph APP["PRESENTATION LAYER"]
        direction TB
        FE["React 19 + TypeScript<br/>Landing Page and Three Portals"]
    end

    subgraph CORE["APPLICATION LAYER"]
        direction TB
        BE["Express REST API<br/>Authentication, Validation,<br/>Workflow Rules, Routing"]
    end

    subgraph DATA["DATA LAYER · SUPABASE"]
        direction LR
        DB[("PostgreSQL<br/>Database")]
        ST[("Storage<br/>Photos and Documents")]
    end

    subgraph SERVICES["BROWSER SERVICES & LIBRARIES"]
        direction LR
        MAP["Mapbox GL JS<br/>Maps and Search"]
        GPS["Geolocation API<br/>GPS Coordinates"]
        CH["Recharts<br/>Dashboard Charts"]
    end

    U --> FE
    FE <-->|API Requests| BE
    FE --- MAP
    FE --- GPS
    FE --- CH
    BE <-->|Records| DB
    BE <-->|Files| ST

    classDef user fill:#172554,stroke:#60A5FA,color:#FFFFFF,stroke-width:2px
    classDef frontend fill:#123B5D,stroke:#38BDF8,color:#FFFFFF,stroke-width:2px
    classDef backend fill:#164E45,stroke:#34D399,color:#FFFFFF,stroke-width:2px
    classDef service fill:#272B36,stroke:#A78BFA,color:#FFFFFF,stroke-width:1.5px

    class U user
    class FE frontend
    class BE backend
    class DB,ST,MAP,GPS,CH service
```

### Architecture Workflow

1. **User Interface:** Each role works through its own portal. Citizens use the public page without an account.
2. **Backend Processing:** Express handles API requests, applies the workflow rules and routes each case to a department.
3. **Authentication:** Passwords are hashed with `scrypt`, and signed session tokens are checked on every protected request.
4. **Data and Files:** Supabase PostgreSQL stores records, and Supabase Storage holds photographs and documents.
5. **Maps and Tracking:** Mapbox displays sites, and the browser Geolocation API supplies coordinates during work.
6. **Analytics:** Recharts draws the dashboard charts.

## Application Workflow

```mermaid
flowchart TB

    A(["Applicant registers and logs in"]) --> B["Submit application<br/>details, map location, documents"]
    B --> C["Reference number generated<br/>and department assigned"]
    C --> D{"Official review"}

    D -->|Correction required| E["Applicant corrects<br/>and resubmits"]
    E --> D
    D -->|Rejected| X(["Rejected"])
    D -->|Approved| F["Deadline and work<br/>conditions set"]

    F --> G["Start work<br/>GPS tracking and progress updates"]
    G <-->|Pause / Resume| P["Work paused"]
    G --> H["Upload restoration<br/>photographs"]
    P --> H
    H --> I{"Restoration verified?"}
    I -->|No| G
    I -->|Yes| J(["Application closed"])

    classDef start fill:#172554,stroke:#60A5FA,color:#FFFFFF,stroke-width:2px
    classDef step fill:#123B5D,stroke:#38BDF8,color:#FFFFFF,stroke-width:2px
    classDef work fill:#164E45,stroke:#34D399,color:#FFFFFF,stroke-width:2px
    classDef check fill:#272B36,stroke:#A78BFA,color:#FFFFFF,stroke-width:1.5px
    classDef stop fill:#5B1A1A,stroke:#F87171,color:#FFFFFF,stroke-width:2px

    class A,J start
    class B,C,E,F step
    class G,P,H work
    class D,I check
    class X stop
```

### Workflow Steps

1. **Apply:** The applicant submits the road, ward, dimensions, dates, map location and documents.
2. **Route:** The system creates a number such as `RC-2026-0001` and assigns a department.
3. **Review:** An official approves, rejects or asks for correction.
4. **Work:** The applicant starts, pauses and resumes work while location and progress are recorded.
5. **Restore:** Restoration photographs are uploaded for verification.
6. **Close:** The application closes only after an official approves the proof.

### Complaint Workflow

```mermaid
flowchart LR
    A["Submitted"] --> B["Assigned"] --> C["Under<br/>Investigation"] --> D["Action In<br/>Progress"] --> E["Resolved"] --> F(["Closed"])

    classDef step fill:#123B5D,stroke:#38BDF8,color:#FFFFFF,stroke-width:2px
    class A,B,C,D,E,F step
```

### Map marker colours

| Colour | Meaning |
|---|---|
| Green | Work in progress, within deadline |
| Red | Deadline crossed |
| Yellow | Not started, paused, awaiting restoration or under process |
| Grey | Closed or rejected |

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS |
| Backend | Express (TypeScript) |
| Database and storage | Supabase (PostgreSQL, Storage) |
| Maps and charts | Mapbox GL JS, Geolocation API, Recharts |
| Testing | Node.js test runner |

## Getting Started

### Prerequisites

- Node.js and npm
- A Supabase project
- A Mapbox access token (optional: without it, a simplified demo map is shown)

### Installation

```bash
git clone https://github.com/Vishalini1906/Digital-Road-Cutting-and-Excavation-Management-System.git
cd Digital-Road-Cutting-and-Excavation-Management-System
npm install
```

### Configuration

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

### Run

```bash
npm run dev
```

Open `http://localhost:3000`. Allow location access in the browser to use real GPS tracking.

### Other scripts

| Command | Description |
|---|---|
| `npm run build` | Builds the frontend and bundles the server |
| `npm start` | Starts the built application (macOS and Linux syntax) |
| `npm run lint` | Runs the TypeScript compiler check |

## Testing

```bash
node --import tsx --test src/utils/*.test.ts
```

Nine unit tests on the core rules passed on 22 December 2026. They cover reference numbering, department routing, status transitions, marker colours, input validation, password handling and session tokens. End-to-end system tests are planned and not yet reported.

## Security

- Passwords are stored as salted `scrypt` hashes
- Session tokens are signed with HMAC-SHA256 and have an expiry
- Role-based access is checked on the server
- Row Level Security is enabled on database tables
- Uploads are limited to JPEG, PNG, WebP and PDF, up to 4 MB

Uploaded files are currently reachable through public links. Restrict this before any real use.

## Roadmap

- [ ] Email or OTP verification and SMS notifications
- [ ] Supabase Realtime for instant updates
- [ ] Mobile app with background location tracking
- [ ] Online fee and deposit payment, permits with QR codes
- [ ] Kannada interface
- [ ] Reports on delays and contractor performance

## Team

Department of CSE (Data Science), Ballari Institute of Technology & Management (2026–2027)

- Vishalini M ([@Vishalini1906](https://github.com/Vishalini1906))
- Sanjeev K S
- Shri Raksha
- T G Varun Kumar

**Guide:** Mrs. Parvathi K, Assistant Professor

---

<p align="center">
  <em>"Every road we open should be a road we return, restored."</em><br/>
  Built to make excavation work visible, accountable and complete.
</p>
