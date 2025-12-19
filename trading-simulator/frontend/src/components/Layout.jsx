import { Outlet } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from '../Footer';

/**
 * Layout Component
 * Wraps all protected pages with navbar and footer
 */
function Layout() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100">
      <Navbar />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Outlet />
        <Footer />
      </div>
    </div>
  );
}

export default Layout;
