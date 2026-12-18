import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/auth-session';

/**
 * Navbar Component
 * Navigation bar with links to all pages
 * Highlights active link automatically using NavLink
 */
function Navbar() {
  const { user, logout } = useAuth();

  const handleLogout = () => {
    logout();
  };

  // NavLink automatically adds 'active' class to the active link
  const navLinkClass = ({ isActive }) =>
    `px-4 py-2 rounded-md transition-colors ${
      isActive
        ? 'bg-blue-600 text-white'
        : 'text-gray-700 hover:bg-gray-200'
    }`;

  return (
    <nav className="bg-white shadow-md mb-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center h-16">
          {/* Logo / Brand */}
          <div className="flex-shrink-0">
            <h2 className="text-xl font-bold text-gray-900">Trading Sim</h2>
          </div>

          {/* Navigation Links */}
          <div className="flex space-x-4">
            <NavLink to="/dashboard" className={navLinkClass}>
              Dashboard
            </NavLink>
            <NavLink to="/trade-history" className={navLinkClass}>
              Trade History
            </NavLink>
            <NavLink to="/about" className={navLinkClass}>
              About
            </NavLink>
          </div>

          {/* User Info & Logout */}
          <div className="flex items-center space-x-4">
            <span className="text-sm text-gray-600">{user?.email}</span>
            <button
              onClick={handleLogout}
              className="px-4 py-2 text-sm bg-red-100 text-red-700 rounded-md hover:bg-red-200 transition-colors"
            >
              Logout
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
}

export default Navbar;
