import axios from 'axios';

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

export const api = axios.create({
  baseURL,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('forme-token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function getErrorMessage(error, fallback = 'Something went wrong. Please try again.') {
  if (error?.response?.data?.message) return error.response.data.message;
  if (error?.code === 'ERR_NETWORK' || error?.code === 'ECONNABORTED') {
    return 'Cannot reach the store server. Make sure the backend is running on port 5000.';
  }
  return error?.message || fallback;
}

export const authApi = {
  register: (data) => api.post('/auth/register', data).then((r) => r.data),
  login: (data) => api.post('/auth/login', data).then((r) => r.data),
  me: () => api.get('/auth/me').then((r) => r.data),
  updateProfile: (data) => api.put('/auth/me', data).then((r) => r.data),
};

export const productsApi = {
  list: (params) => api.get('/products', { params }).then((r) => r.data),
  get: (id) => api.get(`/products/${id}`).then((r) => r.data),
  create: (data) => api.post('/products', data).then((r) => r.data),
  update: (id, data) => api.put(`/products/${id}`, data).then((r) => r.data),
  remove: (id) => api.delete(`/products/${id}`).then((r) => r.data),
};

export const categoriesApi = {
  list: () => api.get('/categories').then((r) => r.data),
};

export const cartApi = {
  get: () => api.get('/cart').then((r) => r.data),
  addItem: (productId, quantity = 1) => api.post('/cart/items', { productId, quantity }).then((r) => r.data),
  updateItem: (productId, quantity) => api.patch(`/cart/items/${productId}`, { quantity }).then((r) => r.data),
  removeItem: (productId) => api.delete(`/cart/items/${productId}`).then((r) => r.data),
};

export const ordersApi = {
  create: (shippingAddress, paymentMethod = 'COD') =>
    api.post('/orders', { shippingAddress, paymentMethod }).then((r) => r.data),
  my: () => api.get('/orders/my').then((r) => r.data),
  get: (id) => api.get(`/orders/${id}`).then((r) => r.data),
  adminList: () => api.get('/admin/orders').then((r) => r.data),
  updateStatus: (id, status) => api.patch(`/admin/orders/${id}/status`, { status }).then((r) => r.data),
};

