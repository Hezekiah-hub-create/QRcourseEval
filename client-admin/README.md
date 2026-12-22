# Client-Admin Dashboard (React/Vite) 🖥️

[![Vite](https://img.shields.io/badge/Vite-5.4-green?logo=vite)](https://vitejs.dev) [![React](https://img.shields.io/badge/React-18-blue?logo=react)](https://react.dev) [![Lucide](https://img.shields.io/badge/Lucide-Icons-yellow?logo=simpleicons)](https://lucide.dev)

**Advanced role-based admin panel** for SMF supporting 13 roles (Admin/Deans/HODs/Lecturers/QA/Admissions/Counseling/SRC/Finance/Staff/Students).

## ✨ Core Features
| Category | Details |
|----------|---------|
| **Dashboards** | Role-custom: System Admin (logs/routing), Faculty Dean (metrics), HOD (escalations), Dean Students (welfare), Finance/SRC/QA. Interactive charts/tables. |
| **Feedback Workflow** | P1 Submit, P2 Auto-route, P3 Respond (internal/public), P4 Resolve (notify student), P5 Escalate (HOD→Dean). History/responses/badges. |
| **Analytics** | Resolution rates/avg time, trends (monthly/by dept/faculty), top categories, system logs/org tree (faculties/depts/HODs/lecturers). |
| **Counseling** | Sessions (CRUD), resources, crisis contacts integration w/ mobile. |
| **Notifications** | Real-time polling (feedback/appointments), unread count, mark read/all, role-filtered. |
| **Management** | Settings (profile/password), roles/permissions (admin), routing rules config. |
| **UI/UX** | Collapsible responsive sidebar, status/priority badges, search/filter/export, mobile tables/charts. |

## 🚀 Quick Setup
```bash
npm install
npm run dev          # localhost:5173
npm run build        # dist/ production
npm run lint         # ESLint/Prettier
npm run preview      # Prod preview
```

## 👥 Test Credentials (Backend Seed)
| Role | Email | Password | Key Features |
|------|-------|----------|--------------|
| **Admin** | admin@university.edu | Admin@123 | System logs/routing/users |
| **Dean Faculty (Eng)** | dean.eng@university.edu | Dean@123 | Faculty metrics/escalations |
| **HOD CS** | hod.cs@university.edu | Hod@123 | Dept feedback/escalations |
| **QA Officer** | qa@university.edu | Staff@123 | University reports |
| **Student** | alice.j@student.university.edu | Student@123 | My feedback |

## 📁 Project Structure
```
client-admin/
├── src/
│   ├── pages/                 # Main views
│   │   ├── dashboards/        # Admin/Faculty/Staff/DeanStudents/SRC/Finance (role-specific)
│   │   ├── feedback/          # Detail/Assigned/List (P3-P5 actions/forms)
│   │   ├── notifications/     # List/read (real-time)
│   │   ├── analytics/         # Reports/trends/org structure
│   │   ├── appointments/      # Counseling sessions
│   │   └── settings/          # Profile/password/roles
│   ├── services/              # API clients
│   │   ├── feedbackService.js # CRUD/workflow (getFeedback/respond/resolve/escalate)
│   │   ├── analyticsService.js# Stats/reports/logs
│   │   ├── counselingService.js# Sessions/resources
│   │   ├── authService.js     # Login/JWT
│   │   └── userService.js     # Profile/users
│   ├── hooks/                 # Custom hooks
│   │   ├── useDashboardData.js# Stats + recent feedback
│   │   ├── useNotifications.js# Polling/unread/mark read
│   │   └── useUser.js         # Auth state
│   ├── components/            # Reusable UI
│   │   ├── Sidebar.jsx        # Role-menu/collapsible
│   │   ├── Topbar.jsx         # User/notifs
│   │   ├── Charts.jsx         # Metrics visuals
│   │   └── StatusBadge.jsx    # Priority/status colors
│   ├── context/               # State
│   │   └── AuthContext.jsx    # JWT/user/role
│   └── utils/                 # Helpers
│       └── chartUtils.js      # Data formatting
└── vite.config.js             # Proxy to backend API
```

## 🔌 Backend API Integration
Services use `/api/*` endpoints w/ JWT from localStorage:
```js
// Example feedbackService.js
export const submitFeedback = async (payload) => {
  const token = localStorage.getItem('token')
  return fetch('/api/feedback', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
}
```
- **Proxy**: vite.config.js proxies to backend (localhost:5000).
- **Auth**: AuthContext manages token/user/role from backend login.

## 📱 Responsive Design
- **Collapsible Sidebar**: Role-filtered menu (icons/labels).
- **Mobile Tables**: Scroll/hide columns.
- **Charts**: Responsive Recharts/Canvas.
- **Badges**: Dynamic status/priority colors.

## 🛠️ Scripts & Dev
| Command | Purpose |
|---------|---------|
| `npm run dev` | Dev server + hot reload |
| `npm run build` | Production bundle (dist/) |
| `npm run lint` | Code quality (ESLint/Prettier) |
| `npm run preview` | Serve built app locally |
| `npm test` | Unit tests (add Jest) |

## 📊 Sample Code: Role Dashboard Hook
```js
// hooks/useDashboardData.js
export const useDashboardData = () => {
  const [stats, setStats] = useState(null)
  useEffect(() => {
    Promise.all([
      analyticsService.getDashboardStats(),
      feedbackService.getFeedback({ limit: 100 })
    ]).then(([stats, feedback]) => {
      setStats(stats)
      setFeedbackList(feedback)
    })
  }, [])
}
```

## 🎨 Tech Stack
- **Build**: Vite (fast HMR/Bundling)
- **UI**: React 18, Lucide Icons, Tailwind (inline styles)
- **State**: React Context (Auth)
- **Charts**: Custom canvas/Recharts utils
- **HTTP**: Native fetch + auth headers
- **Code Quality**: ESLint/Prettier

## 🚀 Production
1. `npm run build` → `dist/`
2. Backend server.js serves static `../client-admin/dist`
3. Vercel/Netlify for SPA hosting.

**MIT License** • [Contribute](https://github.com/) • Questions? Backend team.
