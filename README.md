# Student Management & Feedback System (SMF) 🚀

[![React](https://img.shields.io/badge/React-18-blue?logo=react)](https://react.dev) [![Node](https://img.shields.io/badge/Node-20-green?logo=node.js)](https://nodejs.org) [![MongoDB](https://img.shields.io/badge/MongoDB-7.0-brightgreen?logo=mongodb)](https://mongodb.com) [![Expo](https://img.shields.io/badge/Expo-51-orange?logo=expo)](https://expo.dev)

Comprehensive **full-stack university system** for feedback, counseling, analytics & admin.

## 🎯 Features (DFD-aligned)
| Module | Features |
|--------|----------|
| **Feedback** | P1 Submit → P2 Auto-route (category/dept) → P3 Respond → P4 Resolve/Notify → P5 Escalate (HOD→Dean), anonymous, priority inference, status history. |
| **Counseling** | Sessions (book/accept/reject/complete/reschedule), resources, crisis contacts 24/7. |
| **Dashboards** | Role-specific: Admin/System (logs/routing), DeanFaculty (faculty metrics), DeanStudents (welfare), HOD/Lecturer (dept/escalations), QA (university), Admissions/Counseling/SRC/Finance. Charts/resolution rates/trends. |
| **Analytics** | Metrics (total/pending/resolution avg time/monthly), reports (dept/faculty/top categories), system logs/org structure. |
| **Notifications** | In-app real-time polling + Expo push (feedback responses/appointments/escalations). |
| **Admin** | Role mgmt, routing rules, JWT auth, middleware protection. |
| **Mobile** | Expo tabs: Feedback/Counseling/Notifications/Profile/Chatbot/Submit. |

## 🏗️ Tech Stack
```
Backend: Node/Express/MongoDB/NLPjs/JWT/Bcrypt/Multer
Frontend: React 18/Vite/Lucide Icons/TailwindCSS (inline)
Mobile: React Native/Expo/TS/Reanimated
Shared: Role-based auth, seed data (50+ users/roles)
```

## 📦 Quick Setup
```bash
git clone <repo>
cd SMF
# Backend + Seed + Admin served
cd server && npm i && npm run seed && npm run dev  # localhost:5000

# Mobile (new terminal)
cd ../mobile-app && npx expo start  # QR/Expo Go
```

**Test Users** (seed creates):
| Role | Email | Pass |
|------|-------|------|
| Admin | admin@university.edu | Admin@123 |
| Dean Eng | dean.eng@university.edu | Dean@123 |
| HOD CS | hod.cs@university.edu | Hod@123 |
| QA | qa@university.edu | Staff@123 |
| Student | alice.j@student.university.edu | Student@123 |

## 🚀 Test Core Flow
1. **Login Admin** → System Dashboard (logs/routing rules).
2. **Feedback** (student): Submit → Auto-routes HOD → Respond → Resolve → Notify.
3. **Escalate** unresolved → Dean level.
4. **Counseling**: Book → Accept → Complete → Push notify.
5. **Dashboards**: Switch roles → Filtered metrics/charts.

## 📁 Structure
```
SMF/
├── server/          # Express APIs/models/services/seed
├── client-admin/    # React dashboards/pages/services/hooks (README.md)
├── mobile-app/      # Expo mobile (README.md)
├── TODO.md          # Progress tracker ✅
└── vercel.json      # Deploy config
```

## 🛠️ Sub-Projects
- **[Client-Admin README](client-admin/README.md)**: Dashboard details.
- **[Mobile README](mobile-app/README.md)**: Expo setup.

## 🔧 Deployment
```
# Vercel: backend+admin (server.js serves static)
vercel --prod

# Expo Mobile
eas build --platform all
```

## 📈 Screenshots
*(Add after deploy: dashboards/feedback flow/mobile tabs)*

Production-ready! Contributions welcome. MIT License.
