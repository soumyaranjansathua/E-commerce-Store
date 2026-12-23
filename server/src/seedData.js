import { Category, Product } from './models.js';

export const seedCategories = [
  {
    name: 'Homeware',
    slug: 'homeware',
    description: 'Thoughtful ceramics, glassware, and table pieces for every day.',
    image: 'photo-1490312278390-ab64016e0aa9',
  },
  {
    name: 'Textiles',
    slug: 'textiles',
    description: 'Softened linen and natural weaves made to be lived in.',
    image: 'photo-1600369671236-e74521d4b6ad',
  },
  {
    name: 'Objects',
    slug: 'objects',
    description: 'Small grounding pieces cast in warm, tactile materials.',
    image: 'photo-1578500494198-246f612d3b3d',
  },
  {
    name: 'Living',
    slug: 'living',
    description: 'Quiet scents and details for slower days at home.',
    image: 'photo-1602874801007-bd458bb1b8b6',
  },
];

export const seedProducts = [
  {
    name: 'Ritual ceramic cup',
    category: 'Homeware',
    price: 32,
    oldPrice: 40,
    tag: 'Bestseller',
    tone: 'clay',
    stock: 18,
    brand: 'Forme',
    images: ['photo-1514228742587-6b1558fcca3d'],
    description: 'A quietly beautiful cup, shaped by hand and made to become part of your everyday ritual.',
  },
  {
    name: 'Still life vase',
    category: 'Homeware',
    price: 68,
    tag: 'New',
    tone: 'sand',
    stock: 12,
    brand: 'Forme',
    images: ['photo-1578500494198-246f612d3b3d'],
    description: 'Sculptural, simple, and made for the branches you bring home.',
  },
  {
    name: 'Everyday linen throw',
    category: 'Textiles',
    price: 118,
    tone: 'olive',
    stock: 9,
    brand: 'Forme',
    images: ['photo-1600369671236-e74521d4b6ad'],
    description: 'Washed European flax linen with a relaxed hand and a little weight.',
  },
  {
    name: 'Sunday serving bowl',
    category: 'Homeware',
    price: 54,
    tone: 'cream',
    stock: 15,
    brand: 'Forme',
    images: ['photo-1578749556568-bc2c40e68b61'],
    description: 'A generous, gently irregular bowl for shared meals and second helpings.',
  },
  {
    name: 'Terra incense holder',
    category: 'Objects',
    price: 28,
    tone: 'rose',
    stock: 24,
    brand: 'Forme',
    images: ['photo-1578500494198-246f612d3b3d'],
    description: 'A small grounding object cast in warm, tactile stoneware.',
  },
  {
    name: 'Field notes candle',
    category: 'Living',
    price: 42,
    tone: 'ochre',
    stock: 20,
    brand: 'Forme',
    images: ['photo-1602874801007-bd458bb1b8b6'],
    description: 'Cedar, fig leaf and a little smoke. Poured slowly into reusable ceramic.',
  },
  {
    name: 'Soft form carafe',
    category: 'Homeware',
    price: 76,
    tone: 'blue',
    stock: 11,
    brand: 'Forme',
    images: ['photo-1572116469696-31de0f17cc34'],
    description: 'A hand-finished glass carafe that makes the ordinary table feel special.',
  },
  {
    name: 'Gather linen napkins',
    category: 'Textiles',
    price: 48,
    tone: 'green',
    stock: 16,
    brand: 'Forme',
    images: ['photo-1600210492486-724fe5c67fb0'],
    description: 'A set of four, cut from softened flax linen and ready for every day.',
  },
];

export async function seedIfEmpty() {
  const categoryCount = await Category.countDocuments();
  if (categoryCount === 0) {
    for (const cat of seedCategories) {
      await Category.updateOne({ slug: cat.slug }, { $setOnInsert: cat }, { upsert: true });
    }
  }
  const productCount = await Product.countDocuments();
  if (productCount === 0) {
    await Product.insertMany(seedProducts);
    console.log(`Seeded ${seedProducts.length} initial products and ${seedCategories.length} categories.`);
  }
}

export async function seedCatalog() {
  for (const cat of seedCategories) {
    await Category.updateOne({ slug: cat.slug }, { $set: cat }, { upsert: true });
  }
  let created = 0;
  for (const prod of seedProducts) {
    const exists = await Product.exists({ name: prod.name });
    if (!exists) {
      await Product.create(prod);
      created += 1;
    }
  }
  console.log(`Categories synced (${seedCategories.length}); ${created} new products created.`);
}

