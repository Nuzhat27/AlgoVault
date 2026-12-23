import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import './auth-navbar.css';

const PRACTICE_PATHS = ['/practice', '/revision', '/recall', '/flashcards', '/notes', '/focus'];

function Brand({ to }) {
  return <Link to={to} className="af-brand"><span className="af-brand-mark"><span /><span /><span /></span><span className="af-brand-copy"><strong>AlgoVault</strong><small>DSA COMMAND CENTER</small></span></Link>;
}

export default function AuthNavbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const inPractice = PRACTICE_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const logoutNow = () => { logout(); navigate('/login', { replace: true }); };

  return (
    <header className="af-navbar">
      <div className="af-navbar-inner">
        <Brand to={user ? '/dashboard' : '/'} />
        {!user ? (
          <nav className="af-nav af-public-nav">
            <span className="af-nav-context">Your interview workspace</span>
            <Link to="/login" className="af-signin">Sign in</Link>
            <Link to="/register" className="af-create">Create account</Link>
          </nav>
        ) : (
          <nav className="af-nav af-auth-nav">
            <NavLink to="/dashboard">Dashboard</NavLink>
            <NavLink to="/practice" className={({ isActive }) => (isActive || inPractice ? 'active' : '')}>Practice</NavLink>
            <NavLink to="/profile">Profile</NavLink>
            <button type="button" className="af-logout" onClick={logoutNow}>Logout <span>→</span></button>
          </nav>
        )}
      </div>
    </header>
  );
}
