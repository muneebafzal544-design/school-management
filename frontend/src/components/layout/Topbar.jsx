import { useNavigate } from 'react-router-dom';
import { Menu, Sun, Moon, Search, LogOut } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import NotificationBell from './NotificationBell';

const iconBtn = 'h-9 w-9 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors';

export default function Topbar({ onMenuClick, onSearch }) {
  const { isDark, toggleTheme } = useTheme();
  const { user, signOut }       = useAuth();
  const navigate                = useNavigate();

  const isSuperAdmin = user?.is_super_admin === true;
  const role = isSuperAdmin ? 'Super Admin' : user?.is_owner ? 'Owner' : user?.role;
  const showBell = user && !isSuperAdmin && (user.role === 'admin' || user.role === 'teacher');

  const handleSignOut = () => { signOut(); navigate('/login', { replace: true }); };

  return (
    <header className="sticky top-0 z-30 h-14 flex items-center gap-3 px-4 sm:px-6 bg-white/90 dark:bg-slate-950/90 backdrop-blur border-b border-slate-200 dark:border-slate-800">
      <button onClick={onMenuClick} aria-label="Open menu" className={`${iconBtn} lg:hidden`}>
        <Menu size={20} />
      </button>

      {!isSuperAdmin && (
        <button onClick={onSearch}
          className="hidden sm:flex items-center gap-2 h-9 w-full max-w-sm px-3 rounded-lg bg-slate-100 dark:bg-slate-900 border border-transparent hover:border-slate-300 dark:hover:border-slate-700 text-slate-500 text-sm">
          <Search size={15} />
          <span className="flex-1 text-left">Search students, pages…</span>
          <kbd className="text-[11px] px-1.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950">Ctrl K</kbd>
        </button>
      )}

      <div className="ml-auto flex items-center gap-1">
        {!isSuperAdmin && (
          <button onClick={onSearch} aria-label="Search" className={`${iconBtn} sm:hidden`}><Search size={18} /></button>
        )}
        {showBell && <NotificationBell />}
        <button onClick={toggleTheme} aria-label={isDark ? 'Light mode' : 'Dark mode'} className={iconBtn}>
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
        </button>
        {user && (
          <>
            <div className="hidden sm:flex items-center gap-2.5 pl-3 ml-2 border-l border-slate-200 dark:border-slate-800">
              <div className="h-8 w-8 rounded-full bg-indigo-600 text-white text-[13px] font-semibold flex items-center justify-center">
                {(user.name || 'U')[0].toUpperCase()}
              </div>
              <div className="leading-tight">
                <p className="text-[13px] font-semibold text-slate-800 dark:text-slate-100 max-w-36 truncate">{user.name}</p>
                <p className="text-[11px] text-slate-500 capitalize">{role}</p>
              </div>
            </div>
            <button onClick={handleSignOut} aria-label="Sign out" title="Sign out" className={iconBtn}>
              <LogOut size={17} />
            </button>
          </>
        )}
      </div>
    </header>
  );
}
