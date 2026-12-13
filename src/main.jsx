import WeeklyAvailability from './pages/WeeklyAvailability.jsx';
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import AuthGate from './AuthGate.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Students from './pages/Students.jsx';
import Teachers from './pages/Teachers.jsx';
import Vehicles from './pages/Vehicles.jsx';
import Programs from './pages/Programs.jsx';
import Schedule from './pages/Schedule.jsx';
import DAT from './pages/DAT.jsx';
import Attendance from './pages/Attendance.jsx';
import Reports from './pages/Reports.jsx';
import TeacherPortal from './pages/TeacherPortal.jsx';
import Accounts from './pages/Accounts.jsx';
import Notifications from './pages/Notifications.jsx';
import './style.css';
import './management.css';
import './scheduler.css';
import './attendance.css';
import './layout.css';

const pages = [
  ['dashboard','Tổng quan',Dashboard], ['students','Quản lý học viên',Students], ['teachers','Quản lý giáo viên',Teachers], ['vehicles','Quản lý phương tiện',Vehicles], ['programs','Chương trình đào tạo',Programs], ['schedule','Lịch đào tạo',Schedule], ['weekly','Smart Schedule tuần',WeeklyAvailability], ['dat','Quản lý DAT',DAT], ['attendance','Chấm công',Attendance], ['reports','Báo cáo thống kê',Reports], ['accounts','Tài khoản giáo viên',Accounts], ['notifications','Thông báo email',Notifications]
];
function App({ profile, logout, authError }) {
  const [page, setPage] = useState('dashboard');
  if (profile.role === 'teacher') return <TeacherPortal profile={profile} logout={logout} />;
  const allowed = pages.filter(p => p[0] !== 'accounts' || profile.role === 'admin');
  const [, title, Page] = allowed.find(p => p[0] === page) || allowed[0];
  return <div className="app"><aside className="sidebar"><div className="brand"><div className="logo">VH</div><div><h2>Việt Hưng</h2><small>Training Management</small></div></div>
    <div className="menu-label">QUẢN LÝ HỆ THỐNG</div><nav>{allowed.map(([key,label,Component]) => <button type="button" key={key} aria-current={key === page ? 'page' : undefined} className={`nav-item dt-nav ${key === page ? 'active' : ''}`} onClick={() => setPage(key)}>{label}{!Component && <small> · Sắp có</small>}</button>)}</nav><div className="sidebar-footer">Việt Hưng v1.3.0</div></aside>
    <main className="main"><header className="header"><div><h1>{title}</h1><p>Quản lý hoạt động đào tạo lái xe</p></div><div className="user"><div className="avatar">{profile.role === 'admin' ? 'AD' : 'KT'}</div><div><strong>{profile.name}</strong><small>{profile.role === 'admin' ? 'Quản trị viên' : 'Kỹ thuật viên'}</small></div><button className="logout-button" onClick={logout}>Đăng xuất</button></div></header>
      {authError && <p className="dt-error" role="alert">{authError}</p>}
      {Page ? <Page key={page} profile={profile} /> : <section className="panel"><h2>{title}</h2><p>Module này sẽ được xây dựng ở giai đoạn tiếp theo.</p></section>}
    </main></div>;
}
createRoot(document.getElementById('root')).render(<React.StrictMode><AuthGate>{(profile, logout, authError) => <App key={profile.id} profile={profile} logout={logout} authError={authError} />}</AuthGate></React.StrictMode>);
