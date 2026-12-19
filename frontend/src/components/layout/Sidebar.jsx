import { useState, useMemo } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { GraduationCap, X, Sun, Moon, ChevronDown, LogOut, Search, Building2 } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { NAV_LINKS } from '../../constants';
import NotificationBell from './NotificationBell';

// Paths each role is allowed to see
const ROLE_LINKS = {
  admin:   null, // null = all
  teacher: ['/teacher-dashboard', '/timetable', '/attendance', '/quick-attendance', '/gradebook', '/classes', '/students', '/subjects', '/online-classes', '/homework', '/exams', '/announcements', '/events', '/messaging', '/parent-messages', '/diary'],
  student: ['/student-dashboard', '/online-classes', '/messaging', '/diary'],
  parent:  ['/parent-dashboard', '/parent-messages', '/parent-fee-ledger', '/online-classes', '/messaging', '/diary', '/meetings', '/approvals'],
};

const itemCls = (active) => [
  'w-full flex items-center gap-3 min-h-11 px-3 rounded-xl text-sm transition-colors',
  active ? 'bg-white/10 text-white font-semibold' : 'text-[#B7CAC4] font-medium hover:bg-white/5 hover:text-white',
].join(' ');

const childCls = (active) => [
  'flex items-center gap-2.5 min-h-9 px-3 rounded-lg text-[13px] transition-colors',
  active ? 'bg-white/10 text-white font-semibold' : 'text-[#93ABA4] hover:bg-white/5 hover:text-white',
].join(' ');

export default function Sidebar({ open, onClose, onSearch }) {
  const { isDark, toggleTheme } = useTheme();
  const { user, signOut }       = useAuth();
  const navigate                = useNavigate();
  const { pathname }            = useLocation();

  const isSuperAdmin = user?.is_super_admin === true;
  const isAdmin      = user?.role === 'admin' && !isSuperAdmin;
  const allowedPaths = user ? ROLE_LINKS[user.role] : [];

  const pathActive = (to) =>
    to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(to + '/');

  const visibleItems = useMemo(() => {
    // Super admins have no tenant schema, so none of the school-scoped nav applies.
    if (isSuperAdmin) return [{ label: 'Schools', to: '/super-admin', icon: Building2 }];
    const allowed = (to) => allowedPaths === null || allowedPaths.includes(to);
    return NAV_LINKS
      .filter(item => !(isAdmin && item.adminSkip))
      .map(item => item.group
        ? { ...item, children: item.children.filter(c => allowed(c.to) && (isAdmin || !c.adminOnly)) }
        : item)
      .filter(item => item.group ? item.children.length > 0 : allowed(item.to));
  }, [isSuperAdmin, isAdmin, allowedPaths]);

  // One group open at a time; follows the current page.
  const currentGroup = visibleItems.find(i => i.group && i.children.some(c => pathActive(c.to)))?.label ?? null;
  const [openGroup, setOpenGroup] = useState(currentGroup);

  const handleSignOut = () => { signOut(); navigate('/login', { replace: true }); };
  const showNotifications = user && !isSuperAdmin && (user.role === 'admin' || user.role === 'teacher');
  const roleLabel = isSuperAdmin ? 'Super Admin' : user?.is_owner ? 'Owner' : user?.role;

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={onClose} />}

      <aside className={[
        'fixed top-0 left-0 z-50 h-screen w-64 flex flex-col bg-[#12251F]',
        'transition-transform duration-300 ease-in-out',
        open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
      ].join(' ')}>

        <div className="flex items-center justify-between gap-3 px-5 h-16 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center">
              <GraduationCap size={18} className="text-white" />
            </div>
            <p className="text-base font-bold text-white">SchoolMS</p>
          </div>
          <button onClick={onClose} aria-label="Close menu" className="lg:hidden p-2 rounded-lg text-[#B7CAC4] hover:bg-white/10">
            <X size={16} />
          </button>
        </div>

        {!isSuperAdmin && (
          <div className="px-3 pb-2 shrink-0">
            <button onClick={onSearch}
              className="w-full flex items-center gap-2.5 min-h-10 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-[#93ABA4] transition-colors">
              <Search size={14} />
              <span className="flex-1 text-left text-[13px]">Search</span>
              <kbd className="px-1.5 py-0.5 rounded border border-white/15 text-[11px]">Ctrl K</kbd>
            </button>
          </div>
        )}

        <nav aria-label="Main" className="flex-1 overflow-y-auto sidebar-scroll py-2 px-3 space-y-1">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            if (!item.group) {
              return (
                <NavLink key={item.to} to={item.to} end={item.to === '/'} onClick={onClose}
                  className={({ isActive }) => itemCls(isActive)}>
                  <Icon size={18} className="shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            }
            const expanded = openGroup === item.label;
            return (
              <div key={item.label}>
                <button aria-expanded={expanded}
                  onClick={() => setOpenGroup(expanded ? null : item.label)}
                  className={itemCls(currentGroup === item.label)}>
                  <Icon size={18} className="shrink-0" />
                  <span className="flex-1 text-left">{item.label}</span>
                  <ChevronDown size={14} className={`shrink-0 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </button>
                {expanded && (
                  <div className="mt-1 ml-5 pl-2 border-l border-white/10 space-y-0.5">
                    {item.children.map(child => (
                      <NavLink key={child.to} to={child.to} onClick={onClose}
                        className={() => childCls(pathActive(child.to))}>
                        {child.label}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-white/10 p-3">
          <div className="flex items-center gap-2">
            {user && (
              <>
                <div className="w-9 h-9 rounded-xl bg-white/10 text-white font-bold text-sm flex items-center justify-center shrink-0">
                  {(user.name || 'U')[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[13px] font-semibold text-white truncate">{user.name}</p>
                  <p className="text-[11px] text-[#93ABA4] capitalize truncate">{roleLabel}</p>
                </div>
              </>
            )}
            {showNotifications && <NotificationBell />}
            <button onClick={toggleTheme} aria-label={isDark ? 'Light mode' : 'Dark mode'} title={isDark ? 'Light mode' : 'Dark mode'}
              className="p-2 rounded-lg text-[#B7CAC4] hover:bg-white/10">
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            {user && (
              <button onClick={handleSignOut} aria-label="Sign out" title="Sign out"
                className="p-2 rounded-lg text-[#B7CAC4] hover:bg-white/10">
                <LogOut size={16} />
              </button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
