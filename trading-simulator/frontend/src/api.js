import axios from 'axios';

export const backend = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';
export const publicApi = axios.create({ baseURL: backend + '/api', timeout: 9000 });
