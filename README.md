# 🏗️ Digital Road Cutting and Excavation Management System

A web-based platform designed to digitize and simplify road cutting and excavation permission management for **Ballari City**. The system connects citizens and municipal officials through a centralized platform for permit applications, public complaints, approval workflows, and project status tracking.

## 📌 About the Project

Traditional road excavation permission processes often involve paperwork, manual approvals, and limited transparency. This project aims to make the process faster, more organized, and accessible through a digital platform.

Citizens can submit excavation permit requests and report infrastructure-related issues, while officials can review applications, manage complaints, and monitor work progress.

## ✨ Key Features

### 👤 1. Citizen Module
- Register and log in securely.
- Submit road cutting and excavation permit applications.
- Upload supporting photographs.
- Submit complaints about improperly restored roads.
- Report damage to underground water and drainage pipelines.
- Track application and complaint status.

### 🏢 2. Officials Module
- View submitted permit applications.
- Approve or reject requests.
- Review citizen complaints.
- Update complaint and work progress statuses.
- Manage estimated completion timelines.
- Receive notifications about new requests and complaints.

### 🛡️ 3. Admin Module
- Manage users and officials.
- Monitor permit applications and complaints.
- Oversee the overall system.
- Manage administrative operations.

### 🗺️ 4. Map Integration
- Map-based location tagging.
- View excavation and complaint locations.
- Identify urgent infrastructure issues.
- Monitor work locations and their status.

## 🛠️ Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React.js, TypeScript |
| Styling | Tailwind CSS |
| Backend | Node.js, Express.js |
| Database | Supabase (PostgreSQL) |
| Maps | Mapbox |
| Build Tool | Vite |
| Package Manager | npm |

## ⚙️ Installation and Setup

### Prerequisites
- Node.js
- npm
- Supabase account
- Mapbox account

### 1. Clone the Repository

```bash
git clone https://github.com/Vishalini1906/Digital-Road-Cutting-and-Excavation-Management-System.git
```

### 2. Navigate to the Project

```bash
cd Digital-Road-Cutting-and-Excavation-Management-System
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project root and configure the required credentials:

```env
SUPABASE_URL=your_supabase_url
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
VITE_MAPBOX_ACCESS_TOKEN=your_mapbox_access_token
SUPER_ADMIN_PASSCODE=your_admin_passcode
```

**Important:** Replace the placeholders with your actual credentials. Never upload your `.env` file or expose secret keys on GitHub.

### 5. Run the Development Server

```bash
npm run dev
```

Open the local URL displayed in your terminal to access the application.

### 6. Build for Production

```bash
npm run build
```

## 🔄 System Workflow

1. Citizens register and log in.
2. Citizens submit excavation permit applications or infrastructure complaints.
3. Officials review the submitted requests.
4. Officials approve, reject, or update the requests.
5. Citizens track the progress through the application.
6. Admin monitors the overall system.

## 🎯 Project Objectives

- Digitize road cutting and excavation permission processes.
- Improve transparency between citizens and municipal authorities.
- Reduce manual paperwork and administrative delays.
- Enable faster reporting of road and underground utility damage.
- Improve monitoring of excavation activities across Ballari City.

## 🚀 Future Enhancements

- Real-time notifications through SMS and email.
- Advanced GIS-based monitoring.
- Automated identification of urgent complaints.
- Detailed analytics and report generation.
- Integration with additional municipal departments.

## 👩‍💻 Project Information

**Project Name:** Digital Road Cutting and Excavation Management System  
**Project Location:** Ballari, Karnataka, India  
**Category:** Smart City / E-Governance  
**Repository:** [GitHub Repository](https://github.com/Vishalini1906/Digital-Road-Cutting-and-Excavation-Management-System)

*Building a smarter, more transparent, and accountable urban infrastructure management system for Ballari City.*
