import { useState, useMemo } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { GraduationCap, X, ChevronRight, Building2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useDisabledPages, isUnder } from '../../hooks/useDisabledPages';
import { NAV_LINKS } from '../../constants';

// Paths each role is allowed to see
const ROLE_LINKS = {
  admin:   null, // null = all
  teacher: ['/teacher-dashboard', '/timetable', '/attendance', '/quick-attendance', '/gradebook', '/classes', '/students', '/subjects', '/online-classes', '/homework', '/exams', '/announcements', '/events', '/messaging', '/parent-messages', '/diary'],
  student: ['/student-dashboard', '/announcements', '/online-classes', '/messaging', '/diary'],
  parent:  ['/parent-dashboard', '/announcements', '/parent-messages', '/parent-fee-ledger', '/online-classes', '/messaging', '/diary', '/meetings', '/approvals'],
};

const itemCls = (active) => [
  'w-full flex items-center gap-3 h-10 px-3 rounded-lg text-[13.5px] font-medium transition-colors',
  active
    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-white',
].join(' ');

const childCls = (active) => [
  'flex items-center h-8 px-3 rounded-md text-[13px] transition-colors',
  active
    ? 'text-indigo-700 font-semibold bg-indigo-50/70 dark:text-indigo-300 dark:bg-indigo-500/10'
    : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800/60',
].join(' ');

// Section headings shown above the first item of each block.
const SECTIONS = { Home: 'Overview', People: 'Manage', Reports: 'Insights' };

export default function Sidebar({ open, onClose }) {
  const { user }     = useAuth();
  const { pathname } = useLocation();

  const isSuperAdmin = user?.is_super_admin === true;
  const isAdmin      = user?.role === 'admin' && !isSuperAdmin;
  const allowedPaths = user ? ROLE_LINKS[user.role] : [];
  const disabledPages = useDisabledPages();

  const pathActive = (to) =>
    to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(to + '/');

  const visibleItems = useMemo(() => {
    // Super admins have no tenant schema, so none of the school-scoped nav applies.
    if (isSuperAdmin) return [{ label: 'Schools', to: '/super-admin', icon: Building2 }];
    const allowed = (to) => !isUnder(to, disabledPages) && (allowedPaths === null || allowedPaths.includes(to));
    return NAV_LINKS
      .filter(item => !(isAdmin && item.adminSkip))
      .map(item => item.group
        ? { ...item, children: item.children.filter(c => allowed(c.to) && (isAdmin || !c.adminOnly)) }
        : item)
      .filter(item => item.group ? item.children.length > 0 : allowed(item.to));
  }, [isSuperAdmin, isAdmin, allowedPaths, disabledPages]);

  // One group open at a time; follows the current page.
  const currentGroup = visibleItems.find(i => i.group && i.children.some(c => pathActive(c.to)))?.label ?? null;
  const [openGroup, setOpenGroup] = useState(currentGroup);

  return (
    <>
      {open && <div className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden" onClick={onClose} />}

      <aside className={[
        'fixed top-0 left-0 z-50 h-screen w-64 flex flex-col',
        'bg-white dark:bg-slate-950 border-r border-slate-200 dark:border-slate-800',
        'transition-transform duration-300 ease-in-out',
        open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
      ].join(' ')}>

        <div className="flex items-center gap-3 px-5 h-14 shrink-0 border-b border-slate-200 dark:border-slate-800">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
            <GraduationCap size={17} className="text-white" />
          </div>
          <p className="flex-1 text-[15px] font-bold tracking-tight text-slate-900 dark:text-white">SchoolMS</p>
          <button onClick={onClose} aria-label="Close menu" className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X size={16} />
          </button>
        </div>

        <nav aria-label="Main" className="flex-1 overflow-y-auto sidebar-scroll pb-4 px-3 space-y-0.5">
          {visibleItems.map((item) => {
            const Icon = item.icon;
            const heading = SECTIONS[item.label];
            const expanded = openGroup === item.label;
            return (
              <div key={item.to || item.label}>
                {heading && (
                  <p className="px-3 pt-5 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">{heading}</p>
                )}
                {!item.group ? (
                  <NavLink to={item.to} end={item.to === '/'} onClick={onClose}
                    className={({ isActive }) => itemCls(isActive)}>
                    <Icon size={17} className="shrink-0" />
                    <span>{item.to === '/' ? 'Dashboard' : item.label}</span>
                  </NavLink>
                ) : (
                  <>
                    <button aria-expanded={expanded}
                      onClick={() => setOpenGroup(expanded ? null : item.label)}
                      className={itemCls(currentGroup === item.label)}>
                      <Icon size={17} className="shrink-0" />
                      <span className="flex-1 text-left">{item.label}</span>
                      <ChevronRight size={14} className={`shrink-0 opacity-50 transition-transform ${expanded ? 'rotate-90' : ''}`} />
                    </button>
                    {expanded && (
                      <div className="mt-0.5 mb-1 ml-5 pl-2 border-l border-slate-200 dark:border-slate-800 space-y-0.5">
                        {item.children.map(child => (
                          <NavLink key={child.to} to={child.to} onClick={onClose}
                            className={() => childCls(pathActive(child.to))}>
                            {child.label}
                          </NavLink>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
