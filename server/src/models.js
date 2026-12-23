import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
    phone: { type: String, trim: true, default: '' },
    addresses: [
      {
        name: String,
        phone: String,
        address: String,
        city: String,
        postal: String,
      },
    ],
  },
  { timestamps: true }
);

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    oldPrice: { type: Number, min: 0 },
    images: { type: [String], default: [] },
    category: { type: String, required: true, trim: true, index: true },
    stock: { type: Number, default: 0, min: 0 },
    brand: { type: String, trim: true, default: 'Forme' },
    tag: { type: String, trim: true, default: '' },
    tone: { type: String, trim: true, default: 'cream' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const categorySchema = new Schema({
  name: { type: String, required: true, unique: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  description: { type: String, default: '' },
  image: { type: String, default: '' },
});

const orderSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: [
      {
        product: { type: Schema.Types.ObjectId, ref: 'Product' },
        name: String,
        image: String,
        price: Number,
        quantity: Number,
      },
    ],
    shippingAddress: {
      name: String,
      email: String,
      phone: String,
      address: String,
      city: String,
      postal: String,
    },
    subtotal: { type: Number, required: true },
    shippingFee: { type: Number, default: 8 },
    totalAmount: { type: Number, required: true },
    paymentMethod: { type: String, enum: ['COD'], default: 'COD' },
    paymentStatus: { type: String, enum: ['pending', 'paid', 'refunded'], default: 'pending' },
    orderStatus: {
      type: String,
      enum: ['confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'],
      default: 'confirmed',
    },
  },
  { timestamps: true }
);

const cartSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', unique: true, required: true },
    items: [
      {
        product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
        quantity: { type: Number, min: 1, required: true },
      },
    ],
  },
  { timestamps: true }
);

export const User = model('User', userSchema);
export const Product = model('Product', productSchema);
export const Category = model('Category', categorySchema);
export const Order = model('Order', orderSchema);
export const Cart = model('Cart', cartSchema);
