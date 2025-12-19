# Decentralised Trading Simulator (Full-Stack)

A full-stack trading simulator with JWT authentication, real-time price updates via Socket.IO, and MongoDB persistence.

## Features

### Backend
- ✅ **Express.js** REST API
- ✅ **MongoDB** database with Mongoose
- ✅ **JWT Authentication** (register/login)
- ✅ **Socket.IO** for real-time market price updates
- ✅ **bcrypt** password hashing
- ✅ Protected API endpoints

### Frontend
- ✅ **React + Vite**
- ✅ **Tailwind CSS** styling
- ✅ **React Router** for navigation
- ✅ **Socket.IO Client** for real-time updates
- ✅ **Axios** for API calls
- ✅ **AuthContext** for state management

## Prerequisites

- Node.js (v16+)
- MongoDB (running on localhost:27017)

## Setup Instructions

### 1. Install MongoDB

**macOS (using Homebrew):**
```bash
brew tap mongodb/brew
brew install mongodb-community
brew services start mongodb-community
```

**Or use MongoDB Atlas (cloud):**
- Sign up at https://www.mongodb.com/cloud/atlas
- Create a free cluster
- Update `backend/.env` with your connection string

### 2. Install Dependencies

**Backend:**
```bash
cd backend
npm install
```

**Frontend:**
```bash
cd ..
npm install
```

### 3. Start the Application

**Terminal 1 - Backend:**
```bash
cd backend
npm run dev
```
Server runs on: http://localhost:5000

**Terminal 2 - Frontend:**
```bash
npm run dev
```
Frontend runs on: http://localhost:5173

## Usage

1. **Register**: Go to http://localhost:5173/register and create an account
2. **Login**: Sign in with your credentials
3. **Dashboard**: Access the protected dashboard with:
   - Real-time BTC price updates (Socket.IO)
   - Place buy/sell orders
   - View order history
   - Generate fake trades

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - Login user

### Trading (Protected)
- `GET /api/wallet` - Get wallet balance
- `GET /api/orders` - Get user orders
- `POST /api/orders` - Create new order
- `GET /api/trades` - Get user trades
- `POST /api/trades/fake` - Generate fake trade

### Socket.IO Events
- `market:update` - Real-time price updates (every 2 seconds)

## Project Structure

```
trading-simulator/
├── backend/
│   ├── src/
│   │   ├── models/           # MongoDB models
│   │   ├── routes/           # API routes
│   │   ├── controllers/      # Route controllers
│   │   ├── middleware/       # Auth middleware
│   │   ├── config/          # DB & market simulator
│   │   └── server.js        # Main server file
│   ├── package.json
│   └── .env
├── src/
│   ├── components/          # Reusable components
│   ├── pages/              # Login, Register, Dashboard
│   ├── context/            # AuthContext
│   └── App.jsx
└── package.json
```

## Technologies Used

### Backend
- Express.js
- Socket.IO
- MongoDB + Mongoose
- JWT (jsonwebtoken)
- bcryptjs
- CORS

### Frontend
- React 19
- Vite
- Tailwind CSS
- Socket.IO Client
- Axios
- React Router

## Notes

- This is a **demo application** - not for real trading
- Wallet balance is fixed at 1000 USDT (simulated)
- Market prices simulate ±1% random walk every 2 seconds
- No real blockchain integration
- All data stored in MongoDB

## Environment Variables

Create `backend/.env`:
```
PORT=5000
MONGODB_URI=mongodb://localhost:27017/trading-simulator
JWT_SECRET=your-super-secret-jwt-key-change-this-in-production
NODE_ENV=development
```

## Troubleshooting

### MongoDB Connection Error
- Ensure MongoDB is running: `brew services list`
- Check connection string in `.env`

### Port Already in Use
- Kill process: `lsof -ti:5000 | xargs kill -9`
- Change PORT in `backend/.env`

### CORS Errors
- Verify frontend URL in `backend/src/server.js`
- Check axios headers in frontend

## License

MIT
