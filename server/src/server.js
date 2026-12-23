import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { User, Product, Category, Order, Cart } from './models.js';
import { seedIfEmpty } from './seedData.js';

const app = express();
const port = Number(process.env.PORT) || 5000;
const defaultOrigins = ['http://localhost:5173', 'http://127.0.0.1:5173'];
const configuredOrigins = process.env.CLIENT_URL
  ? process.env.CLIENT_URL.split(',').map((o) => o.trim()).filter(Boolean)
  : [];
const allowedOrigins = [...new Set([...defaultOrigins, ...configuredOrigins])];

app.disable('x-powered-by');
app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(null, false);
    },
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(
  '/api/auth',
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 60,
    standardHeaders: true,
    legacyHeaders: false,
  })
);

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const safeUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone || '',
  addresses: user.addresses || [],
});

const safeProduct = (p) => ({
  ...p.toObject(),
  id: String(p._id),
});

const serializeCart = (cart) => {
  if (!cart) return { items: [] };
  const items = (cart.items || [])
    .filter((item) => item.product && item.product.isActive !== false)
    .map((item) => ({
      product: safeProduct(item.product),
      quantity: item.quantity,
    }));
  return { _id: cart._id, user: cart.user, items };
};

const pickProductFields = (body) => {
  const allowed = {};
  if (typeof body.name === 'string') allowed.name = body.name.trim();
  if (typeof body.description === 'string') allowed.description = body.description.trim();
  if (typeof body.category === 'string') allowed.category = body.category.trim();
  if (typeof body.brand === 'string') allowed.brand = body.brand.trim();
  if (typeof body.tag === 'string') allowed.tag = body.tag.trim();
  if (typeof body.tone === 'string') allowed.tone = body.tone.trim();
  if (body.price !== undefined) allowed.price = Number(body.price);
  if (body.oldPrice !== undefined && body.oldPrice !== '') allowed.oldPrice = Number(body.oldPrice);
  if (body.stock !== undefined) allowed.stock = Math.max(0, Math.floor(Number(body.stock)));
  if (typeof body.isActive === 'boolean') allowed.isActive = body.isActive;
  if (Array.isArray(body.images)) {
    allowed.images = body.images.map((s) => String(s).trim()).filter(Boolean);
  } else if (typeof body.image === 'string' && body.image.trim()) {
    allowed.images = [body.image.trim()];
  }
  return allowed;
};

const auth = asyncRoute(async (req, res, next) => {
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return res.status(401).json({ message: 'Please sign in.' });
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(payload.sub).select('-passwordHash');
    if (!req.user) return res.status(401).json({ message: 'Account not found.' });
    next();
  } catch {
    return res.status(401).json({ message: 'Session expired. Please sign in again.' });
  }
});

const admin = (req, res, next) =>
  req.user?.role === 'admin'
    ? next()
    : res.status(403).json({ message: 'Admin access required.' });

const tokenFor = (user) => jwt.sign({ sub: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));

app.post(
  '/api/auth/register',
  asyncRoute(async (req, res) => {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = req.body.password;
    if (!name || !/^\S+@\S+\.\S+$/.test(email) || typeof password !== 'string' || password.length < 8) {
      return res
        .status(400)
        .json({ message: 'Enter a name, valid email and password of at least 8 characters.' });
    }
    if (await User.exists({ email })) {
      return res.status(409).json({ message: 'An account with this email already exists.' });
    }
    const user = await User.create({
      name,
      email,
      passwordHash: await bcrypt.hash(password, 12),
    });
    res.status(201).json({ token: tokenFor(user), user: safeUser(user) });
  })
);

app.post(
  '/api/auth/login',
  asyncRoute(async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      return res.status(401).json({ message: 'Email or password is incorrect.' });
    }
    res.json({ token: tokenFor(user), user: safeUser(user) });
  })
);

app.get('/api/auth/me', auth, (req, res) => res.json({ user: safeUser(req.user) }));

app.put(
  '/api/auth/me',
  auth,
  asyncRoute(async (req, res) => {
    const updates = {};
    if (typeof req.body.name === 'string' && req.body.name.trim()) {
      updates.name = req.body.name.trim().slice(0, 100);
    }
    if (typeof req.body.phone === 'string') {
      updates.phone = req.body.phone.trim().slice(0, 40);
    }
    if (Array.isArray(req.body.addresses)) {
      updates.addresses = req.body.addresses.slice(0, 5).map((a) => ({
        name: String(a?.name || '').trim(),
        phone: String(a?.phone || '').trim(),
        address: String(a?.address || '').trim(),
        city: String(a?.city || '').trim(),
        postal: String(a?.postal || '').trim(),
      }));
    }
    const user = await User.findByIdAndUpdate(req.user._id, updates, {
      new: true,
      runValidators: true,
    }).select('-passwordHash');
    res.json({ user: safeUser(user) });
  })
);

app.get(
  '/api/products',
  asyncRoute(async (req, res) => {
    const { q, category, minPrice, maxPrice, sort = 'newest', page = 1, limit = 24 } = req.query;
    const filter = { isActive: true };
    if (q && String(q).trim()) {
      const escaped = String(q).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { category: { $regex: escaped, $options: 'i' } },
      ];
    }
    if (category && category !== 'All objects') {
      filter.category = String(category);
    }
    const priceFilter = {};
    if (minPrice !== undefined && minPrice !== '' && !Number.isNaN(Number(minPrice))) {
      priceFilter.$gte = Number(minPrice);
    }
    if (maxPrice !== undefined && maxPrice !== '' && !Number.isNaN(Number(maxPrice))) {
      priceFilter.$lte = Number(maxPrice);
    }
    if (Object.keys(priceFilter).length) {
      filter.price = priceFilter;
    }

    const sortBy =
      sort === 'price_asc'
        ? { price: 1 }
        : sort === 'price_desc'
          ? { price: -1 }
          : { createdAt: -1 };

    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 24));

    const [items, total] = await Promise.all([
      Product.find(filter)
        .sort(sortBy)
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit),
      Product.countDocuments(filter),
    ]);

    res.json({
      items: items.map(safeProduct),
      total,
      page: safePage,
      pages: Math.ceil(total / safeLimit),
    });
  })
);

app.get(
  '/api/products/:id',
  asyncRoute(async (req, res) => {
    const p = await Product.findOne({ _id: req.params.id, isActive: true });
    if (!p) return res.status(404).json({ message: 'Product not found.' });
    res.json(safeProduct(p));
  })
);

app.post(
  '/api/products',
  auth,
  admin,
  asyncRoute(async (req, res) => {
    const data = pickProductFields(req.body);
    if (!data.name || !data.category || !data.description || Number.isNaN(data.price) || data.price < 0) {
      return res.status(400).json({ message: 'Name, category, description, and valid price are required.' });
    }
    if (data.stock === undefined || Number.isNaN(data.stock)) data.stock = 10;
    if (!data.images?.length) data.images = ['photo-1578749556568-bc2c40e68b61'];
    const p = await Product.create(data);
    res.status(201).json(safeProduct(p));
  })
);

app.put(
  '/api/products/:id',
  auth,
  admin,
  asyncRoute(async (req, res) => {
    const data = pickProductFields(req.body);
    const p = await Product.findByIdAndUpdate(req.params.id, data, {
      new: true,
      runValidators: true,
    });
    if (!p) return res.status(404).json({ message: 'Product not found.' });
    res.json(safeProduct(p));
  })
);

app.delete(
  '/api/products/:id',
  auth,
  admin,
  asyncRoute(async (req, res) => {
    const p = await Product.findByIdAndUpdate(req.params.id, { isActive: false }, { new: true });
    if (!p) return res.status(404).json({ message: 'Product not found.' });
    res.json({ message: 'Product archived.' });
  })
);

app.get(
  '/api/categories',
  asyncRoute(async (req, res) => res.json(await Category.find().sort('name')))
);

app.get(
  '/api/cart',
  auth,
  asyncRoute(async (req, res) => {
    const c = await Cart.findOne({ user: req.user._id }).populate('items.product');
    res.json(serializeCart(c));
  })
);

app.post(
  '/api/cart/items',
  auth,
  asyncRoute(async (req, res) => {
    const quantity = Math.max(1, Math.min(99, Math.floor(Number(req.body.quantity) || 1)));
    const p = await Product.findOne({ _id: req.body.productId, isActive: true });
    if (!p) return res.status(404).json({ message: 'Product unavailable.' });
    if (p.stock <= 0) return res.status(400).json({ message: `${p.name} is currently out of stock.` });

    let c = await Cart.findOne({ user: req.user._id });
    if (!c) c = new Cart({ user: req.user._id, items: [] });

    const item = c.items.find((i) => i.product.equals(p._id));
    if (item) {
      item.quantity = Math.min(p.stock, item.quantity + quantity);
    } else {
      c.items.push({ product: p._id, quantity: Math.min(quantity, p.stock) });
    }
    await c.save();
    await c.populate('items.product');
    res.json(serializeCart(c));
  })
);

app.patch(
  '/api/cart/items/:productId',
  auth,
  asyncRoute(async (req, res) => {
    const quantity = Number(req.body.quantity);
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 99) {
      return res.status(400).json({ message: 'Quantity must be between 0 and 99.' });
    }
    const c = await Cart.findOne({ user: req.user._id });
    if (!c) return res.status(404).json({ message: 'Cart not found.' });

    if (quantity === 0) {
      c.items = c.items.filter((i) => !i.product.equals(req.params.productId));
    } else {
      const p = await Product.findOne({ _id: req.params.productId, isActive: true });
      if (!p || quantity > p.stock) {
        return res.status(400).json({ message: 'Requested quantity is unavailable.' });
      }
      const item = c.items.find((i) => i.product.equals(req.params.productId));
      if (item) item.quantity = quantity;
      else c.items.push({ product: p._id, quantity });
    }
    await c.save();
    await c.populate('items.product');
    res.json(serializeCart(c));
  })
);

app.delete(
  '/api/cart/items/:productId',
  auth,
  asyncRoute(async (req, res) => {
    const c = await Cart.findOne({ user: req.user._id });
    if (c) {
      c.items = c.items.filter((i) => !i.product.equals(req.params.productId));
      await c.save();
      await c.populate('items.product');
    }
    res.json(serializeCart(c));
  })
);

app.post(
  '/api/orders',
  auth,
  asyncRoute(async (req, res) => {
    const { paymentMethod = 'COD' } = req.body;
    if (paymentMethod !== 'COD') {
      return res.status(400).json({ message: 'Cash on delivery is the available payment method.' });
    }

    const rawAddress = req.body.shippingAddress || {};
    const shippingAddress = {};
    for (const k of ['name', 'email', 'phone', 'address', 'city', 'postal']) {
      const val = String(rawAddress[k] || '').trim();
      if (!val) {
        return res.status(400).json({ message: `${k} is required in the shipping address.` });
      }
      shippingAddress[k] = val;
    }

    const cart = await Cart.findOne({ user: req.user._id }).populate('items.product');
    const validLines = (cart?.items || []).filter((line) => line.product && line.product.isActive);
    if (!validLines.length) {
      return res.status(400).json({ message: 'Your cart is empty.' });
    }

    let subtotal = 0;
    const items = [];
    const decremented = [];

    try {
      for (const line of validLines) {
        const p = await Product.findOneAndUpdate(
          { _id: line.product._id, isActive: true, stock: { $gte: line.quantity } },
          { $inc: { stock: -line.quantity } },
          { new: true }
        );
        if (!p) {
          throw Object.assign(
            new Error(`${line.product.name} no longer has enough stock.`),
            { statusCode: 409 }
          );
        }
        decremented.push({ productId: p._id, quantity: line.quantity });
        subtotal += p.price * line.quantity;
        items.push({
          product: p._id,
          name: p.name,
          image: p.images?.[0] || '',
          price: p.price,
          quantity: line.quantity,
        });
      }

      const defaultShippingFee = Number(process.env.SHIPPING_FEE ?? 8);
      const shippingFee = subtotal >= 100 ? 0 : Number.isNaN(defaultShippingFee) ? 8 : defaultShippingFee;

      const order = await Order.create({
        user: req.user._id,
        items,
        shippingAddress,
        subtotal,
        shippingFee,
        totalAmount: subtotal + shippingFee,
        paymentMethod,
      });

      cart.items = [];
      await cart.save();
      res.status(201).json(order);
    } catch (err) {
      for (const dec of decremented) {
        await Product.updateOne({ _id: dec.productId }, { $inc: { stock: dec.quantity } }).catch(() => {});
      }
      if (err.statusCode) {
        return res.status(err.statusCode).json({ message: err.message });
      }
      throw err;
    }
  })
);

app.get(
  '/api/orders/my',
  auth,
  asyncRoute(async (req, res) =>
    res.json(await Order.find({ user: req.user._id }).sort({ createdAt: -1 }))
  )
);

app.get(
  '/api/orders/:id',
  auth,
  asyncRoute(async (req, res) => {
    const filter =
      req.user.role === 'admin' ? { _id: req.params.id } : { _id: req.params.id, user: req.user._id };
    const order = await Order.findOne(filter);
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    res.json(order);
  })
);

app.get(
  '/api/admin/orders',
  auth,
  admin,
  asyncRoute(async (req, res) =>
    res.json(await Order.find().populate('user', 'name email').sort({ createdAt: -1 }))
  )
);

app.patch(
  '/api/admin/orders/:id/status',
  auth,
  admin,
  asyncRoute(async (req, res) => {
    const valid = ['confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'];
    if (!valid.includes(req.body.status)) {
      return res.status(400).json({ message: 'Invalid order status.' });
    }
    const order = await Order.findByIdAndUpdate(
      req.params.id,
      { orderStatus: req.body.status },
      { new: true, runValidators: true }
    );
    if (!order) return res.status(404).json({ message: 'Order not found.' });
    res.json(order);
  })
);

app.use((req, res) => res.status(404).json({ message: 'Route not found.' }));

app.use((err, req, res, next) => {
  console.error(err);
  if (err.name === 'ValidationError' || err.name === 'CastError' || err.code === 11000) {
    return res
      .status(err.code === 11000 ? 409 : 400)
      .json({
        message:
          err.code === 11000 ? 'A record with that value already exists.' : err.message,
      });
  }
  res.status(500).json({ message: 'Something went wrong. Please try again.' });
});

if (!process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in server/.env');
}

mongoose
  .connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/forme-store')
  .then(async () => {
    await seedIfEmpty().catch((err) => console.warn('Initial seed skipped:', err.message));
    const server = app.listen(port, () => console.log(`Forme API listening on ${port}`));
    server.on('error', async (err) => {
      if (err.code === 'EADDRINUSE') {
        try {
          const response = await fetch(`http://127.0.0.1:${port}/api/health`);
          const health = await response.json();
          if (response.ok && health.status === 'ok') {
            console.log(`Forme API is already running on port ${port}; using the existing server.`);
            await mongoose.disconnect();
            process.exit(0);
          }
        } catch {}
        console.error(
          `Port ${port} is already in use by another process. Stop that process or set a different PORT in server/.env.`
        );
        await mongoose.disconnect();
        process.exit(1);
      }
      console.error('API server failed to start:', err.message);
      await mongoose.disconnect();
      process.exit(1);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
