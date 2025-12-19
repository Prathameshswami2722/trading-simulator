import Footer from '../Footer';

/**
 * About Page
 * Information about the application with disclaimer
 */
function AboutPage() {
  return (
    <div>
      <header className="text-center mb-8">
        <h1 className="text-4xl font-bold text-gray-900 mb-4">
          About Trading Simulator
        </h1>
      </header>

      <div className="max-w-3xl mx-auto">
        <div className="bg-white rounded-lg shadow-md p-8 mb-8">
          <h2 className="text-2xl font-bold text-gray-900 mb-4">
            Decentralised Trading Simulator (Basic Demo)
          </h2>
          
          <div className="space-y-4 text-gray-700">
            <p>
              This is a full-stack trading simulator built with modern web technologies
              to demonstrate cryptocurrency trading concepts in a safe, simulated environment.
            </p>

            <h3 className="text-xl font-semibold text-gray-900 mt-6">Features</h3>
            <ul className="list-disc list-inside space-y-2 ml-4">
              <li>Real-time price updates using Socket.IO</li>
              <li>Place simulated buy and sell orders</li>
              <li>Track order history</li>
              <li>View trade history</li>
              <li>JWT authentication for secure access</li>
              <li>MongoDB data persistence</li>
            </ul>

            <h3 className="text-xl font-semibold text-gray-900 mt-6">Technology Stack</h3>
            <ul className="list-disc list-inside space-y-2 ml-4">
              <li><strong>Frontend:</strong> React 19, Vite, Tailwind CSS, Socket.IO Client</li>
              <li><strong>Backend:</strong> Node.js, Express, Socket.IO, MongoDB</li>
              <li><strong>Authentication:</strong> JWT (JSON Web Tokens), bcrypt</li>
              <li><strong>Real-time:</strong> Socket.IO for live price updates</li>
            </ul>

            <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 mt-8">
              <div className="flex">
                <div className="flex-shrink-0">
                  <svg className="h-5 w-5 text-yellow-400" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                </div>
                <div className="ml-3">
                  <p className="text-sm text-yellow-700 font-medium">
                    Important Disclaimer
                  </p>
                  <p className="mt-1 text-sm text-yellow-700">
                    This is a basic UI demo — no blockchain or real trading involved.
                    No real money, cryptocurrencies, or financial transactions occur in this application.
                    This is purely for educational and demonstration purposes.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        <Footer />
      </div>
    </div>
  );
}

export default AboutPage;
