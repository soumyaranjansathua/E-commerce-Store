import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Link,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Heart,
  Leaf,
  Menu,
  Minus,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import {
  authApi,
  cartApi,
  categoriesApi,
  getErrorMessage,
  ordersApi,
  productsApi,
} from './services/api.js';

const DEFAULT_IMAGE = 'photo-1578749556568-bc2c40e68b61';
const DEFAULT_CATEGORIES = ['Homeware', 'Textiles', 'Objects', 'Living'];
const ORDER_STATUSES = ['confirmed', 'preparing', 'shipped', 'delivered', 'cancelled'];
const STATUS_LABELS = {
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  shipped: 'Shipped',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};
const SHIPPING_FEE = 8;
const FREE_SHIPPING_THRESHOLD = 100;

const img = (src, w = 800) => {
  const value = Array.isArray(src) ? src[0] : src;
  const resolved = value || DEFAULT_IMAGE;
  if (/^(https?:|data:|\/)/i.test(resolved)) return resolved;
  return `https://images.unsplash.com/${resolved}?auto=format&fit=crop&w=${w}&q=85`;
};

const money = (n) => `$${Number(n || 0).toFixed(2)}`;

const readStorage = (key, fallback) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

const normalizeProduct = (p) => {
  if (!p) return null;
  return {
    ...p,
    id: String(p.id || p._id),
    images: Array.isArray(p.images) && p.images.length ? p.images : p.image ? [p.image] : [DEFAULT_IMAGE],
    image: (Array.isArray(p.images) && p.images[0]) || p.image || DEFAULT_IMAGE,
    stock: typeof p.stock === 'number' ? p.stock : 10,
    tone: p.tone || 'cream',
  };
};

const cartFromServer = (data) => {
  const map = {};
  for (const line of data?.items || []) {
    if (line?.product) {
      const id = String(line.product.id || line.product._id);
      map[id] = line.quantity;
    }
  }
  return map;
};

const shippingFor = (subtotal) => (subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE);

function App() {
  const navigate = useNavigate();
  const location = useLocation();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');

  const [cart, setCart] = useState(() => readStorage('forme-cart', {}));
  const [saved, setSaved] = useState(() => readStorage('forme-saved', []));
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);

  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  const showToast = useCallback((message) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 2600);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatalogLoading(true);
    setCatalogError('');
    try {
      const [prodRes, catRes] = await Promise.all([
        productsApi.list({ limit: 100 }),
        categoriesApi.list().catch(() => []),
      ]);
      const items = (prodRes?.items || []).map(normalizeProduct).filter(Boolean);
      setProducts(items);
      if (Array.isArray(catRes) && catRes.length) {
        setCategories(catRes.map((c) => c.name));
      }
    } catch (err) {
      setCatalogError(getErrorMessage(err, 'Could not load products from the server.'));
    } finally {
      setCatalogLoading(false);
    }
  }, []);

  const loadServerCart = useCallback(async () => {
    try {
      const data = await cartApi.get();
      setCart(cartFromServer(data));
      localStorage.removeItem('forme-cart');
    } catch {
      // Keep current cart state if request fails transiently
    }
  }, []);

  const mergeGuestCartAndLoad = useCallback(async (guestCart) => {
    const entries = Object.entries(guestCart || {}).filter(([, q]) => q > 0);
    for (const [productId, quantity] of entries) {
      if (/^[a-f0-9]{24}$/i.test(productId)) {
        await cartApi.addItem(productId, quantity).catch(() => {});
      }
    }
    localStorage.removeItem('forme-cart');
    const data = await cartApi.get();
    setCart(cartFromServer(data));
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  useEffect(() => {
    const token = localStorage.getItem('forme-token');
    if (!token) {
      setAuthReady(true);
      return;
    }
    authApi
      .me()
      .then(async (res) => {
        setUser(res.user);
        await loadServerCart();
      })
      .catch(() => {
        localStorage.removeItem('forme-token');
        setUser(null);
      })
      .finally(() => setAuthReady(true));
  }, [loadServerCart]);

  useEffect(() => {
    if (!user) {
      localStorage.setItem('forme-cart', JSON.stringify(cart));
    }
  }, [cart, user]);

  useEffect(() => {
    localStorage.setItem('forme-saved', JSON.stringify(saved));
  }, [saved]);

  useEffect(() => {
    if (location.hash === '#story') {
      const timer = setTimeout(() => {
        document.getElementById('story')?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
      return () => clearTimeout(timer);
    }
    window.scrollTo(0, 0);
  }, [location.pathname, location.hash]);

  const productMap = useMemo(() => {
    const map = {};
    for (const p of products) map[p.id] = p;
    return map;
  }, [products]);

  const count = Object.values(cart).reduce((a, b) => a + b, 0);
  const subtotal = Object.entries(cart).reduce(
    (sum, [id, q]) => sum + (productMap[id]?.price || 0) * q,
    0
  );

  const add = async (id, quantity = 1) => {
    const product = productMap[id];
    if (product && product.stock <= 0) {
      showToast('This object is currently out of stock');
      return;
    }
    if (user) {
      try {
        const updated = await cartApi.addItem(id, quantity);
        setCart(cartFromServer(updated));
        showToast('Added to your bag');
      } catch (err) {
        showToast(getErrorMessage(err, 'Could not add item to bag'));
      }
      return;
    }
    setCart((c) => {
      const current = c[id] || 0;
      const maxStock = product ? product.stock : 99;
      return { ...c, [id]: Math.min(maxStock, current + quantity) };
    });
    showToast('Added to your bag');
  };

  const qty = async (id, n) => {
    const next = Math.max(0, Math.floor(n));
    if (user) {
      try {
        const updated =
          next === 0 ? await cartApi.removeItem(id) : await cartApi.updateItem(id, next);
        setCart(cartFromServer(updated));
      } catch (err) {
        showToast(getErrorMessage(err, 'Could not update bag'));
      }
      return;
    }
    setCart((c) => {
      const v = { ...c };
      if (next < 1) delete v[id];
      else v[id] = Math.min(productMap[id]?.stock ?? 99, next);
      return v;
    });
  };

  const toggleSave = (id) => {
    setSaved((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  };

  const handleAuthSuccess = async (res) => {
    const guestCart = { ...cart };
    localStorage.setItem('forme-token', res.token);
    setUser(res.user);
    await mergeGuestCartAndLoad(guestCart).catch(() => {});
    return res.user;
  };

  const logout = () => {
    localStorage.removeItem('forme-token');
    setUser(null);
    setCart({});
    localStorage.removeItem('forme-cart');
    showToast('Signed out');
    navigate('/');
  };

  const goSearch = (e) => {
    e?.preventDefault();
    const q = query.trim();
    setSearchOpen(false);
    navigate(q ? `/shop?q=${encodeURIComponent(q)}` : '/shop');
  };

  return (
    <>
      <div className="announcement">
        A little more considered. Complimentary shipping on orders over ${FREE_SHIPPING_THRESHOLD}{' '}
        <ArrowRight size={13} />
      </div>
      <header className="header">
        <button
          className="icon-btn mobile-menu"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>
        <Link className="wordmark" to="/">
          forme<span>.</span>
        </Link>
        <nav className={menuOpen ? 'nav open' : 'nav'}>
          <Link to="/shop" onClick={() => setMenuOpen(false)}>
            Shop all
          </Link>
          <Link to="/shop?category=Homeware" onClick={() => setMenuOpen(false)}>
            Homeware
          </Link>
          <Link to="/shop?category=Textiles" onClick={() => setMenuOpen(false)}>
            Textiles
          </Link>
          <Link to="/#story" onClick={() => setMenuOpen(false)}>
            Our story
          </Link>
        </nav>
        <div className="head-actions">
          <button
            className="icon-btn"
            aria-label="Search"
            onClick={() => setSearchOpen((open) => !open)}
          >
            <Search size={19} />
          </button>
          <Link
            className="icon-btn user-link"
            aria-label="Account"
            to={user ? '/account' : '/login'}
          >
            <UserRound size={19} />
          </Link>
          <Link className="bag-link" to="/cart">
            <ShoppingBag size={19} />
            <span>Bag</span>
            <b>{count}</b>
          </Link>
        </div>
      </header>

      {searchOpen && (
        <form className="search-bar" onSubmit={goSearch}>
          <Search size={18} />
          <input
            autoFocus
            placeholder="Search objects, materials, moments..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="submit" className="search-submit">
            Search <ArrowRight size={15} />
          </button>
          <button
            type="button"
            onClick={() => setSearchOpen(false)}
            className="icon-btn"
            aria-label="Close search"
          >
            <X size={18} />
          </button>
        </form>
      )}

      {catalogError && (
        <div className="api-banner" role="alert">
          <span>{catalogError}</span>
          <button type="button" onClick={loadCatalog}>
            Retry
          </button>
        </div>
      )}

      <Routes>
        <Route
          path="/"
          element={
            <Home
              products={products}
              loading={catalogLoading}
              add={add}
              saved={saved}
              toggleSave={toggleSave}
            />
          }
        />
        <Route
          path="/shop"
          element={
            <Shop
              products={products}
              categories={categories}
              loading={catalogLoading}
              add={add}
              saved={saved}
              toggleSave={toggleSave}
            />
          }
        />
        <Route
          path="/product/:id"
          element={
            <Detail
              products={products}
              loading={catalogLoading}
              add={add}
              saved={saved}
              toggleSave={toggleSave}
            />
          }
        />
        <Route
          path="/cart"
          element={<Cart cart={cart} productMap={productMap} qty={qty} subtotal={subtotal} />}
        />
        <Route
          path="/checkout"
          element={
            <Checkout
              cart={cart}
              productMap={productMap}
              subtotal={subtotal}
              user={user}
              authReady={authReady}
              onOrderPlaced={async () => {
                setCart({});
                localStorage.removeItem('forme-cart');
                await loadCatalog();
              }}
            />
          }
        />
        <Route path="/success/:id" element={<Success />} />
        <Route path="/login" element={<Auth onAuthSuccess={handleAuthSuccess} />} />
        <Route
          path="/account"
          element={
            <Account
              user={user}
              authReady={authReady}
              logout={logout}
              setUser={setUser}
              products={products}
              saved={saved}
              toggleSave={toggleSave}
              add={add}
              showToast={showToast}
            />
          }
        />
        <Route
          path="/admin"
          element={
            <Admin
              user={user}
              authReady={authReady}
              products={products}
              categories={categories}
              reloadProducts={loadCatalog}
              showToast={showToast}
            />
          }
        />
        <Route
          path="*"
          element={
            <Shop
              products={products}
              categories={categories}
              loading={catalogLoading}
              add={add}
              saved={saved}
              toggleSave={toggleSave}
            />
          }
        />
      </Routes>

      <Footer showToast={showToast} />
      <div className="toast" data-show={!!toast}>
        <Check size={16} />
        {toast}
      </div>
    </>
  );
}

function ProductCard({ p, add, saved, toggleSave, index = 0 }) {
  const isSaved = saved.includes(p.id);
  const outOfStock = p.stock <= 0;
  return (
    <article className="product-card" style={{ '--delay': `${index * 60}ms` }}>
      <div className={`product-photo ${p.tone || 'cream'}`}>
        <Link to={`/product/${p.id}`}>
          <img src={img(p.image, 700)} alt={p.name} loading="lazy" />
        </Link>
        {outOfStock ? (
          <span className="product-tag tag-muted">Sold out</span>
        ) : (
          p.tag && <span className="product-tag">{p.tag}</span>
        )}
        <button
          className={`save-btn ${isSaved ? 'is-saved' : ''}`}
          onClick={() => toggleSave(p.id)}
          aria-label={isSaved ? 'Remove from saved' : 'Save product'}
        >
          <Heart size={17} fill={isSaved ? 'currentColor' : 'none'} />
        </button>
        <button
          className="quick-add"
          onClick={() => add(p.id)}
          disabled={outOfStock}
        >
          {outOfStock ? 'Out of stock' : 'Quick add'} <Plus size={15} />
        </button>
      </div>
      <div className="product-meta">
        <div>
          <Link to={`/product/${p.id}`}>{p.name}</Link>
          <span>{p.category}</span>
        </div>
        <strong>{money(p.price)}</strong>
      </div>
    </article>
  );
}

function SectionTitle({ eyebrow, title, link = '/shop', linkText = 'Explore all' }) {
  return (
    <div className="section-title">
      <div>
        <span className="eyebrow">{eyebrow}</span>
        <h2>{title}</h2>
      </div>
      <Link className="text-link" to={link}>
        {linkText}
        <ArrowRight size={16} />
      </Link>
    </div>
  );
}

function Home({ products, loading, add, saved, toggleSave }) {
  const featured = products.slice(0, 4);
  return (
    <main>
      <section className="hero">
        <div className="hero-copy">
          <span className="eyebrow">
            <span className="eyebrow-dot" />
            Considered goods for slower days
          </span>
          <h1>
            Make room
            <br />
            for <em>meaning.</em>
          </h1>
          <p>
            Everyday objects, thoughtfully made.
            <br />
            Chosen to be kept, used and loved.
          </p>
          <Link className="button button-dark" to="/shop">
            Explore the collection <ArrowRight size={16} />
          </Link>
          <div className="hero-note">
            <span>01 / 04</span>
            <div />
            <span>Small things, lasting well.</span>
          </div>
        </div>
        <div className="hero-visual">
          <img
            src={img('photo-1600210492486-724fe5c67fb0', 1400)}
            alt="A calm, sunlit living space with considered homewares"
          />
          <div className="hero-caption">
            <span>At home, with Forme</span>
            <span>01 — Living slowly</span>
          </div>
          <div className="hero-stamp">
            <span>MADE TO</span>
            <b>stay</b>
            <span>A LITTLE LONGER</span>
          </div>
        </div>
        <a className="scroll-hint" href="#collection">
          <ArrowDown size={15} /> Scroll to explore
        </a>
      </section>

      <section className="benefits">
        <div>
          <Leaf />
          <span>Made with intention</span>
        </div>
        <div>
          <Truck />
          <span>Complimentary shipping over ${FREE_SHIPPING_THRESHOLD}</span>
        </div>
        <div>
          <ShieldCheck />
          <span>Quality that stays with you</span>
        </div>
        <div>
          <Sparkles />
          <span>Thoughtful, always</span>
        </div>
      </section>

      <section className="collection section-pad" id="collection">
        <SectionTitle eyebrow="A few favourites" title="The things we keep close" />
        {loading ? (
          <div className="loading-state">Gathering the collection...</div>
        ) : featured.length ? (
          <div className="product-grid">
            {featured.map((p, i) => (
              <ProductCard
                key={p.id}
                p={p}
                add={add}
                saved={saved}
                toggleSave={toggleSave}
                index={i}
              />
            ))}
          </div>
        ) : (
          <div className="loading-state">
            No products loaded yet. Make sure the backend server and MongoDB are running.
          </div>
        )}
        <div className="center-link">
          <Link className="button button-outline" to="/shop">
            See everything <ArrowRight size={16} />
          </Link>
        </div>
      </section>

      <section className="story" id="story">
        <div className="story-image">
          <img
            src={img('photo-1616486338812-3dadae4b4ace', 1100)}
            alt="Natural materials and quiet home details"
          />
          <span className="image-label">Objects with a point of view</span>
        </div>
        <div className="story-copy">
          <span className="eyebrow">A note on living well</span>
          <h2>
            Less, but with
            <br />
            <em>a little feeling.</em>
          </h2>
          <p>
            We believe the things around us should earn their place. Forme brings together useful,
            beautiful pieces made by people who care about how things are made — and how long they
            last.
          </p>
          <Link to="/shop" className="text-link">
            Explore our collection <ArrowRight size={16} />
          </Link>
          <div className="story-mark">F.</div>
        </div>
      </section>

      <section className="quote-band">
        <span>“</span>
        <p>
          Buy less. Choose well.
          <br />
          <em>Make it last.</em>
        </p>
        <small>— A good way to begin</small>
      </section>

      <section className="collection section-pad edit">
        <SectionTitle
          eyebrow="The everyday edit"
          title="A softer kind of everyday"
          linkText="Shop all objects"
        />
        <div className="editorial-grid">
          <Link to="/shop?category=Homeware" className="editorial-card">
            <img src={img('photo-1490312278390-ab64016e0aa9', 1000)} alt="Handcrafted homeware" />
            <div>
              <span>01 — Slow living</span>
              <h3>
                Objects for
                <br />
                coming home.
              </h3>
              <span className="round-arrow">
                <ArrowRight size={17} />
              </span>
            </div>
          </Link>
          <Link to="/shop?category=Textiles" className="editorial-card">
            <img src={img('photo-1600369671236-e74521d4b6ad', 1000)} alt="Soft linen textiles" />
            <div>
              <span>02 — Soft textures</span>
              <h3>
                Made to be
                <br />
                lived in.
              </h3>
              <span className="round-arrow">
                <ArrowRight size={17} />
              </span>
            </div>
          </Link>
        </div>
      </section>
    </main>
  );
}

function Shop({ products, categories, loading, add, saved, toggleSave }) {
  const [params, setParams] = useSearchParams();
  const category = params.get('category') || 'All objects';
  const search = params.get('q') || '';
  const maxPriceParam = params.get('maxPrice') || '';
  const [sort, setSort] = useState('Featured');

  const tabs = useMemo(() => {
    const names = new Set(['All objects', ...categories]);
    for (const p of products) if (p.category) names.add(p.category);
    return Array.from(names);
  }, [categories, products]);

  const setCategory = (next) => {
    const nextParams = new URLSearchParams(params);
    if (next === 'All objects') nextParams.delete('category');
    else nextParams.set('category', next);
    setParams(nextParams);
  };

  const setMaxPrice = (value) => {
    const nextParams = new URLSearchParams(params);
    if (!value) nextParams.delete('maxPrice');
    else nextParams.set('maxPrice', value);
    setParams(nextParams);
  };

  const clearFilters = () => setParams({});

  const list = useMemo(() => {
    const maxPrice = maxPriceParam ? Number(maxPriceParam) : null;
    const term = search.trim().toLowerCase();
    const filtered = products.filter((p) => {
      if (category !== 'All objects' && p.category !== category) return false;
      if (term && !p.name.toLowerCase().includes(term) && !p.category.toLowerCase().includes(term)) {
        return false;
      }
      if (maxPrice !== null && !Number.isNaN(maxPrice) && p.price > maxPrice) return false;
      return true;
    });
    if (sort === 'Price: low to high') return [...filtered].sort((x, y) => x.price - y.price);
    if (sort === 'Price: high to low') return [...filtered].sort((x, y) => y.price - x.price);
    if (sort === 'Recently added') {
      return [...filtered].sort(
        (x, y) => new Date(y.createdAt || 0).getTime() - new Date(x.createdAt || 0).getTime()
      );
    }
    return filtered;
  }, [products, category, search, maxPriceParam, sort]);

  return (
    <main className="shop-page">
      <div className="breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span> Shop
      </div>
      <div className="shop-heading">
        <div>
          <span className="eyebrow">A considered collection</span>
          <h1>
            {search
              ? `Search: “${search}”`
              : category === 'All objects'
                ? 'Objects to live with'
                : `The ${category.toLowerCase()} edit`}
          </h1>
          <p>Useful things, made with care and chosen to stay.</p>
        </div>
        <span className="shop-count">{list.length} thoughtfully chosen things</span>
      </div>

      <div className="shop-controls">
        <div className="category-tabs">
          {tabs.map((c) => (
            <button
              className={c === category ? 'active' : ''}
              onClick={() => setCategory(c)}
              key={c}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="shop-filters-right">
          <label className="sort-select">
            Price{' '}
            <select value={maxPriceParam} onChange={(e) => setMaxPrice(e.target.value)}>
              <option value="">Any price</option>
              <option value="35">Under $35</option>
              <option value="60">Under $60</option>
              <option value="100">Under $100</option>
            </select>
            <ChevronDown size={14} />
          </label>
          <label className="sort-select">
            Sort by{' '}
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              {['Featured', 'Recently added', 'Price: low to high', 'Price: high to low'].map(
                (x) => (
                  <option key={x}>{x}</option>
                )
              )}
            </select>
            <ChevronDown size={14} />
          </label>
        </div>
      </div>

      {loading ? (
        <div className="loading-state">Loading collection...</div>
      ) : list.length ? (
        <div className="product-grid shop-grid">
          {list.map((p, i) => (
            <ProductCard
              key={p.id}
              p={p}
              add={add}
              saved={saved}
              toggleSave={toggleSave}
              index={i}
            />
          ))}
        </div>
      ) : (
        <div className="empty-state">
          <Search size={27} />
          <h2>No objects found</h2>
          <p>Try a different search or browse the whole collection.</p>
          <button className="button button-outline" onClick={clearFilters}>
            Show all objects
          </button>
        </div>
      )}
    </main>
  );
}

function Detail({ products, loading, add, saved, toggleSave }) {
  const { id } = useParams();
  const [n, setN] = useState(1);
  const [openSection, setOpenSection] = useState('');
  const [fetched, setFetched] = useState(null);
  const [fetchError, setFetchError] = useState(false);

  const cached = products.find((x) => x.id === id);

  useEffect(() => {
    setN(1);
    setOpenSection('');
    setFetchError(false);
    setFetched(null);
    if (!cached && id) {
      productsApi
        .get(id)
        .then((p) => setFetched(normalizeProduct(p)))
        .catch(() => setFetchError(true));
    }
  }, [id, cached]);

  const p = cached || fetched;

  if (!p && (loading || (!fetchError && id))) {
    return (
      <main className="empty-state">
        <p>Loading product details...</p>
      </main>
    );
  }

  if (!p) {
    return (
      <main className="empty-state">
        <Search size={28} />
        <h2>Object not found.</h2>
        <p>This piece may no longer be available in our collection.</p>
        <Link className="button button-dark" to="/shop">
          Back to shop <ArrowRight size={16} />
        </Link>
      </main>
    );
  }

  const outOfStock = p.stock <= 0;
  const maxQty = Math.max(1, p.stock);
  const isSaved = saved.includes(p.id);
  const related = products.filter((x) => x.id !== p.id).slice(0, 4);

  return (
    <main className="detail-page">
      <div className="breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <Link to="/shop">Shop</Link>
        <span>/</span>
        {p.name}
      </div>
      <div className="detail-layout">
        <div className={`detail-photo ${p.tone || 'cream'}`}>
          <img src={img(p.image, 1200)} alt={p.name} />
          <span className="image-label">Made for the everyday</span>
        </div>
        <div className="detail-info">
          <span className="eyebrow">
            {p.category} · {p.brand || 'Forme'}
          </span>
          <h1>{p.name}</h1>
          <div className="detail-price">
            {money(p.price)} {p.oldPrice && <del>{money(p.oldPrice)}</del>}
          </div>
          <div className="rating">
            ★★★★★ <span>Thoughtfully chosen</span>
          </div>
          <p>{p.description}</p>
          <div className="detail-rule" />
          <div className="stock-line">
            <span className={`stock-dot ${outOfStock ? 'is-out' : ''}`} />
            {outOfStock
              ? 'Currently out of stock'
              : `${p.stock} in stock and ready to find a home`}
          </div>
          <div className="purchase-row">
            <div className="quantity">
              <button
                type="button"
                onClick={() => setN((v) => Math.max(1, v - 1))}
                aria-label="Decrease quantity"
                disabled={outOfStock}
              >
                <Minus size={14} />
              </button>
              <span>{n}</span>
              <button
                type="button"
                onClick={() => setN((v) => Math.min(maxQty, v + 1))}
                aria-label="Increase quantity"
                disabled={outOfStock}
              >
                <Plus size={14} />
              </button>
            </div>
            <button
              className="button button-dark add-button"
              onClick={() => add(p.id, n)}
              disabled={outOfStock}
            >
              {outOfStock ? 'Out of stock' : `Add to bag — ${money(p.price * n)}`}{' '}
              <ArrowRight size={16} />
            </button>
          </div>
          <button className="save-detail" onClick={() => toggleSave(p.id)}>
            <Heart size={17} fill={isSaved ? 'currentColor' : 'none'} />
            {isSaved ? 'Saved to your favourites' : 'Save for later'}
          </button>
          <div className="detail-rule" />

          <div className="accordion-item">
            <button
              type="button"
              className="accordion-line"
              onClick={() => setOpenSection((s) => (s === 'materials' ? '' : 'materials'))}
            >
              <span>Materials & making</span>
              {openSection === 'materials' ? <Minus size={16} /> : <Plus size={16} />}
            </button>
            {openSection === 'materials' && (
              <p className="accordion-body">
                Carefully finished in small batches using tactile, enduring materials designed to
                age gracefully with daily use.
              </p>
            )}
          </div>

          <div className="accordion-item">
            <button
              type="button"
              className="accordion-line"
              onClick={() => setOpenSection((s) => (s === 'delivery' ? '' : 'delivery'))}
            >
              <span>Delivery & returns</span>
              {openSection === 'delivery' ? <Minus size={16} /> : <Plus size={16} />}
            </button>
            {openSection === 'delivery' && (
              <p className="accordion-body">
                Orders ship within 2–3 business days. Complimentary shipping on orders over $
                {FREE_SHIPPING_THRESHOLD}; flat ${SHIPPING_FEE} below that. Cash on delivery is
                available at checkout.
              </p>
            )}
          </div>

          <div className="detail-foot">
            <Truck size={17} /> Free shipping over ${FREE_SHIPPING_THRESHOLD}
          </div>
        </div>
      </div>

      {related.length > 0 && (
        <section className="collection section-pad related">
          <SectionTitle eyebrow="In good company" title="You might like these too" />
          <div className="product-grid">
            {related.map((x, i) => (
              <ProductCard
                key={x.id}
                p={x}
                add={add}
                saved={saved}
                toggleSave={toggleSave}
                index={i}
              />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}

function Cart({ cart, productMap, qty, subtotal }) {
  const items = Object.entries(cart)
    .map(([id, q]) => ({ p: productMap[id], q }))
    .filter((x) => x.p && x.q > 0);
  const shipping = shippingFor(subtotal);

  return (
    <main className="cart-page">
      <div className="breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span> Your bag
      </div>
      <div className="cart-title">
        <div>
          <span className="eyebrow">A good choice</span>
          <h1>
            Your bag <span>({items.reduce((a, x) => a + x.q, 0)})</span>
          </h1>
        </div>
        <Link className="text-link" to="/shop">
          <ArrowLeft size={15} /> Keep browsing
        </Link>
      </div>
      {items.length ? (
        <div className="cart-layout">
          <div className="cart-items">
            <div className="cart-labels">
              <span>Object</span>
              <span>Quantity</span>
              <span>Total</span>
            </div>
            {items.map(({ p, q }) => (
              <div className="cart-item" key={p.id}>
                <Link to={`/product/${p.id}`} className="cart-image">
                  <img src={img(p.image, 300)} alt={p.name} />
                </Link>
                <div className="cart-item-info">
                  <Link to={`/product/${p.id}`}>{p.name}</Link>
                  <span>{p.category}</span>
                  <span className="cart-mobile-price">{money(p.price)}</span>
                </div>
                <div className="quantity">
                  <button onClick={() => qty(p.id, q - 1)} aria-label="Decrease quantity">
                    <Minus size={13} />
                  </button>
                  <span>{q}</span>
                  <button
                    onClick={() => qty(p.id, Math.min(p.stock || 99, q + 1))}
                    aria-label="Increase quantity"
                  >
                    <Plus size={13} />
                  </button>
                </div>
                <strong>{money(p.price * q)}</strong>
                <button
                  className="remove-btn"
                  onClick={() => qty(p.id, 0)}
                  aria-label="Remove item"
                >
                  <X size={15} />
                </button>
              </div>
            ))}
            <div className="cart-note">
              <Leaf size={17} /> Well chosen things, packed with care.
            </div>
          </div>
          <aside className="order-summary">
            <h2>Order summary</h2>
            <div>
              <span>Subtotal</span>
              <span>{money(subtotal)}</span>
            </div>
            <div>
              <span>Shipping</span>
              <span>{shipping === 0 ? 'Complimentary' : money(shipping)}</span>
            </div>
            <div className="summary-total">
              <strong>Total</strong>
              <strong>{money(subtotal + shipping)}</strong>
            </div>
            <small>Taxes included. Free shipping on orders over ${FREE_SHIPPING_THRESHOLD}.</small>
            <Link className="button button-dark checkout-btn" to="/checkout">
              Continue to checkout <ArrowRight size={16} />
            </Link>
            <div className="secure-note">
              <ShieldCheck size={15} /> Safe and simple checkout
            </div>
          </aside>
        </div>
      ) : (
        <div className="empty-state">
          <ShoppingBag size={28} />
          <h2>Your bag is taking a breath.</h2>
          <p>There are plenty of thoughtful things waiting to come home.</p>
          <Link className="button button-dark" to="/shop">
            Explore the collection <ArrowRight size={16} />
          </Link>
        </div>
      )}
    </main>
  );
}

function Checkout({ cart, productMap, subtotal, user, authReady, onOrderPlaced }) {
  const nav = useNavigate();
  const items = Object.entries(cart)
    .map(([id, q]) => ({ p: productMap[id], q }))
    .filter((x) => x.p && x.q > 0);
  const savedAddr = user?.addresses?.[0] || {};
  const [form, setForm] = useState({
    name: savedAddr.name || user?.name || '',
    email: user?.email || '',
    phone: savedAddr.phone || user?.phone || '',
    address: savedAddr.address || '',
    city: savedAddr.city || '',
    postal: savedAddr.postal || '',
  });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      const addr = user.addresses?.[0] || {};
      setForm((prev) => ({
        name: prev.name || addr.name || user.name || '',
        email: prev.email || user.email || '',
        phone: prev.phone || addr.phone || user.phone || '',
        address: prev.address || addr.address || '',
        city: prev.city || addr.city || '',
        postal: prev.postal || addr.postal || '',
      }));
    }
  }, [user]);

  if (!items.length) {
    return (
      <main className="empty-state checkout-empty">
        <ShoppingBag size={28} />
        <h2>Your bag is empty.</h2>
        <Link className="button button-dark" to="/shop">
          Find something lovely <ArrowRight size={16} />
        </Link>
      </main>
    );
  }

  if (authReady && !user) {
    return (
      <main className="empty-state checkout-empty">
        <UserRound size={28} />
        <h2>Sign in to place your order.</h2>
        <p>Your bag will be saved and carried right into your account.</p>
        <Link className="button button-dark" to="/login?next=/checkout">
          Sign in or create account <ArrowRight size={16} />
        </Link>
      </main>
    );
  }

  const shipping = shippingFor(subtotal);
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (Object.values(form).some((v) => !String(v).trim())) {
      setError('Please fill in each delivery detail.');
      return;
    }
    setSubmitting(true);
    try {
      const order = await ordersApi.create(form, 'COD');
      await onOrderPlaced();
      nav('/success/' + order._id);
    } catch (err) {
      setError(getErrorMessage(err, 'Could not place your order. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="checkout-page">
      <div className="breadcrumb">
        <Link to="/">Home</Link>
        <span>/</span>
        <Link to="/cart">Your bag</Link>
        <span>/</span> Checkout
      </div>
      <h1>A few details, then it’s yours.</h1>
      <form className="checkout-layout" onSubmit={submit}>
        <div className="checkout-form">
          <section>
            <div className="form-section-title">
              <span>01</span>
              <h2>Contact</h2>
            </div>
            <div className="form-grid">
              <label className="wide">
                Email address
                <input
                  name="email"
                  type="email"
                  value={form.email}
                  onChange={change}
                  required
                  placeholder="you@example.com"
                />
              </label>
              <label>
                Full name
                <input
                  name="name"
                  value={form.name}
                  onChange={change}
                  required
                  placeholder="Your name"
                />
              </label>
              <label>
                Phone number
                <input
                  name="phone"
                  value={form.phone}
                  onChange={change}
                  required
                  placeholder="(555) 000-0000"
                />
              </label>
            </div>
          </section>
          <section>
            <div className="form-section-title">
              <span>02</span>
              <h2>Where to?</h2>
            </div>
            <div className="form-grid">
              <label className="wide">
                Street address
                <input
                  name="address"
                  value={form.address}
                  onChange={change}
                  required
                  placeholder="House number and street"
                />
              </label>
              <label>
                City
                <input
                  name="city"
                  value={form.city}
                  onChange={change}
                  required
                  placeholder="Your city"
                />
              </label>
              <label>
                Postal code
                <input
                  name="postal"
                  value={form.postal}
                  onChange={change}
                  required
                  placeholder="00000"
                />
              </label>
            </div>
          </section>
          <section>
            <div className="form-section-title">
              <span>03</span>
              <h2>Payment</h2>
            </div>
            <label className="payment-option">
              <span className="radio-dot" />
              <span>
                <b>Cash on delivery</b>
                <small>Pay when your thoughtful things arrive.</small>
              </span>
              <span className="cod-mark">COD</span>
            </label>
          </section>
          {error && <p className="form-error">{error}</p>}
          <button className="button button-dark place-order" type="submit" disabled={submitting}>
            {submitting ? 'Placing your order...' : 'Place your order'} <ArrowRight size={16} />
          </button>
          <p className="terms-note">
            <ShieldCheck size={14} /> By placing your order, you agree to our simple terms.
          </p>
        </div>

        <aside className="order-summary checkout-summary">
          <h2>
            Your order <span>{items.reduce((a, x) => a + x.q, 0)} pieces</span>
          </h2>
          {items.map(({ p, q }) => (
            <div className="checkout-item" key={p.id}>
              <div className="checkout-thumb">
                <img src={img(p.image, 180)} alt={p.name} />
                <b>{q}</b>
              </div>
              <span>{p.name}</span>
              <strong>{money(p.price * q)}</strong>
            </div>
          ))}
          <div className="summary-break" />
          <div>
            <span>Subtotal</span>
            <span>{money(subtotal)}</span>
          </div>
          <div>
            <span>Shipping</span>
            <span>{shipping === 0 ? 'Complimentary' : money(shipping)}</span>
          </div>
          <div className="summary-total">
            <strong>Total</strong>
            <strong>{money(subtotal + shipping)}</strong>
          </div>
          <small>Taxes included.</small>
        </aside>
      </form>
    </main>
  );
}

function Success() {
  const { id } = useParams();
  return (
    <main className="success-page">
      <div className="success-icon">
        <Check size={28} />
      </div>
      <span className="eyebrow">Good things are on their way</span>
      <h1>Thank you, truly.</h1>
      <p>
        Your order <b>#{String(id).slice(-7).toUpperCase()}</b> is in good hands. We’ll get it ready
        with care.
      </p>
      <div className="success-card">
        <div>
          <span>Order status</span>
          <b>Confirmed</b>
        </div>
        <div>
          <span>Payment</span>
          <b>Cash on delivery</b>
        </div>
      </div>
      <Link className="button button-dark" to="/account">
        View your orders <ArrowRight size={16} />
      </Link>
      <Link className="success-back" to="/shop">
        Back to the collection
      </Link>
    </main>
  );
}

function Auth({ onAuthSuccess }) {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const nextPath = params.get('next') || '/account';
  const [register, setRegister] = useState(false);
  const [data, setData] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (register && !data.name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (data.password.length < 8) {
      setError('Use at least 8 characters for your password.');
      return;
    }
    setSubmitting(true);
    try {
      const res = register
        ? await authApi.register({
            name: data.name.trim(),
            email: data.email.trim(),
            password: data.password,
          })
        : await authApi.login({
            email: data.email.trim(),
            password: data.password,
          });
      await onAuthSuccess(res);
      nav(nextPath);
    } catch (err) {
      setError(getErrorMessage(err, 'Authentication failed. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="auth-page">
      <div className="auth-art">
        <img src={img('photo-1616486338812-3dadae4b4ace', 1000)} alt="Warm, considered living" />
        <div>
          <span>Welcome to Forme</span>
          <h2>
            Good things
            <br />
            start here.
          </h2>
        </div>
      </div>
      <div className="auth-panel">
        <span className="eyebrow">
          {register ? 'A place to keep your favourites' : 'Come on in'}
        </span>
        <h1>{register ? 'Create an account' : 'Welcome back.'}</h1>
        <p>
          {register
            ? 'Join us for thoughtful things and the occasional good note.'
            : 'Sign in to see your orders and saved pieces.'}
        </p>
        <form onSubmit={submit}>
          {register && (
            <label>
              Your name
              <input
                value={data.name}
                onChange={(e) => setData({ ...data, name: e.target.value })}
                required
                placeholder="How should we call you?"
              />
            </label>
          )}
          <label>
            Email address
            <input
              type="email"
              value={data.email}
              onChange={(e) => setData({ ...data, email: e.target.value })}
              required
              placeholder="you@example.com"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              minLength={8}
              value={data.password}
              onChange={(e) => setData({ ...data, password: e.target.value })}
              required
              placeholder="At least 8 characters"
            />
          </label>
          {error && <p className="form-error">{error}</p>}
          <button className="button button-dark auth-submit" disabled={submitting}>
            {submitting
              ? 'Please wait...'
              : register
                ? 'Create your account'
                : 'Sign in'}{' '}
            <ArrowRight size={16} />
          </button>
        </form>
        <p className="auth-switch">
          {register ? 'Already have an account?' : 'New to Forme?'}{' '}
          <button
            type="button"
            onClick={() => {
              setRegister((r) => !r);
              setError('');
            }}
          >
            {register ? 'Sign in' : 'Create an account'}
          </button>
        </p>
      </div>
    </main>
  );
}

function Account({ user, authReady, logout, setUser, products, saved, toggleSave, add, showToast }) {
  const [tab, setTab] = useState('orders');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [ordersError, setOrdersError] = useState('');

  const addr = user?.addresses?.[0] || {};
  const [profile, setProfile] = useState({
    name: user?.name || '',
    phone: user?.phone || '',
    address: addr.address || '',
    city: addr.city || '',
    postal: addr.postal || '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    const savedAddress = user.addresses?.[0] || {};
    setProfile({
      name: user.name || '',
      phone: user.phone || '',
      address: savedAddress.address || '',
      city: savedAddress.city || '',
      postal: savedAddress.postal || '',
    });
    setLoading(true);
    setOrdersError('');
    ordersApi
      .my()
      .then((list) => setOrders(Array.isArray(list) ? list : []))
      .catch((err) => setOrdersError(getErrorMessage(err, 'Could not load your orders.')))
      .finally(() => setLoading(false));
  }, [user]);

  if (!authReady) {
    return (
      <main className="empty-state">
        <p>Checking your account...</p>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="empty-state">
        <UserRound size={28} />
        <h2>A little space, just for you.</h2>
        <p>Sign in to see your orders and saved pieces.</p>
        <Link className="button button-dark" to="/login">
          Sign in <ArrowRight size={16} />
        </Link>
      </main>
    );
  }

  const savedProducts = products.filter((p) => saved.includes(p.id));

  const saveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const addresses =
        profile.address || profile.city || profile.postal
          ? [
              {
                name: profile.name,
                phone: profile.phone,
                address: profile.address,
                city: profile.city,
                postal: profile.postal,
              },
            ]
          : [];
      const res = await authApi.updateProfile({
        name: profile.name,
        phone: profile.phone,
        addresses,
      });
      setUser(res.user);
      showToast('Profile saved');
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not save profile'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="account-page">
      <div className="account-header">
        <div>
          <span className="eyebrow">Your Forme</span>
          <h1>Good to see you, {user.name}.</h1>
          <p>A little home for your orders and details.</p>
        </div>
        <button className="text-link" onClick={logout}>
          Sign out <ArrowRight size={16} />
        </button>
      </div>
      <div className="account-content">
        <div className="account-side">
          <div className="account-avatar">{user.name[0]?.toUpperCase()}</div>
          <b>{user.name}</b>
          <span>{user.email}</span>
          <div className="account-nav-links">
            <button
              type="button"
              className={tab === 'orders' ? 'side-active' : ''}
              onClick={() => setTab('orders')}
            >
              Your orders
            </button>
            <button
              type="button"
              className={tab === 'saved' ? 'side-active' : ''}
              onClick={() => setTab('saved')}
            >
              Saved ({savedProducts.length})
            </button>
            <button
              type="button"
              className={tab === 'profile' ? 'side-active' : ''}
              onClick={() => setTab('profile')}
            >
              Profile & address
            </button>
            {user.role === 'admin' && <Link to="/admin">Store management</Link>}
          </div>
        </div>

        <div className="orders-panel">
          {tab === 'orders' && (
            <>
              <div className="orders-head">
                <h2>Your orders</h2>
                <span>{orders.length} orders</span>
              </div>
              {loading ? (
                <p className="orders-empty">Loading orders...</p>
              ) : ordersError ? (
                <p className="form-error">{ordersError}</p>
              ) : orders.length ? (
                orders.map((o) => (
                  <div className="order-row" key={o._id}>
                    <div className="order-row-top">
                      <b>Order #{String(o._id).slice(-7).toUpperCase()}</b>
                      <span className="order-status">
                        <i /> {STATUS_LABELS[o.orderStatus] || o.orderStatus}
                      </span>
                    </div>
                    <div className="order-row-bottom">
                      <span>
                        {new Date(o.createdAt).toLocaleDateString()} · {o.items?.length || 0} items
                        · {o.paymentMethod || 'COD'}
                      </span>
                      <b>{money(o.totalAmount)}</b>
                    </div>
                  </div>
                ))
              ) : (
                <div className="orders-empty">
                  <p>Your first order is still waiting to happen.</p>
                  <Link className="text-link" to="/shop">
                    Find something to keep <ArrowRight size={15} />
                  </Link>
                </div>
              )}
            </>
          )}

          {tab === 'saved' && (
            <>
              <div className="orders-head">
                <h2>Saved pieces</h2>
                <span>{savedProducts.length} saved</span>
              </div>
              {savedProducts.length ? (
                <div className="product-grid saved-grid">
                  {savedProducts.map((p, i) => (
                    <ProductCard
                      key={p.id}
                      p={p}
                      add={add}
                      saved={saved}
                      toggleSave={toggleSave}
                      index={i}
                    />
                  ))}
                </div>
              ) : (
                <div className="orders-empty">
                  <p>No saved objects yet. Tap the heart on anything you love.</p>
                  <Link className="text-link" to="/shop">
                    Browse the collection <ArrowRight size={15} />
                  </Link>
                </div>
              )}
            </>
          )}

          {tab === 'profile' && (
            <>
              <div className="orders-head">
                <h2>Profile & delivery address</h2>
                <span>{user.role}</span>
              </div>
              <form className="profile-form" onSubmit={saveProfile}>
                <div className="form-grid">
                  <label>
                    Full name
                    <input
                      value={profile.name}
                      onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                      required
                    />
                  </label>
                  <label>
                    Phone number
                    <input
                      value={profile.phone}
                      onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                      placeholder="(555) 000-0000"
                    />
                  </label>
                  <label className="wide">
                    Street address
                    <input
                      value={profile.address}
                      onChange={(e) => setProfile({ ...profile, address: e.target.value })}
                      placeholder="House number and street"
                    />
                  </label>
                  <label>
                    City
                    <input
                      value={profile.city}
                      onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                      placeholder="Your city"
                    />
                  </label>
                  <label>
                    Postal code
                    <input
                      value={profile.postal}
                      onChange={(e) => setProfile({ ...profile, postal: e.target.value })}
                      placeholder="00000"
                    />
                  </label>
                </div>
                <button className="button button-dark" type="submit" disabled={saving}>
                  {saving ? 'Saving...' : 'Save profile'} <ArrowRight size={15} />
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </main>
  );
}

const emptyProductForm = (defaultCategory = 'Homeware') => ({
  name: '',
  category: defaultCategory,
  price: '',
  stock: '10',
  image: '',
  description: '',
  tag: '',
});

function Admin({ user, authReady, products, categories, reloadProducts, showToast }) {
  const [orders, setOrders] = useState([]);
  const [ordersError, setOrdersError] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(() => emptyProductForm(categories[0] || 'Homeware'));
  const [notice, setNotice] = useState('');
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadOrders = useCallback(async () => {
    try {
      setOrdersError('');
      const data = await ordersApi.adminList();
      setOrders(Array.isArray(data) ? data : []);
    } catch (err) {
      setOrdersError(getErrorMessage(err, 'Could not load orders.'));
    }
  }, []);

  useEffect(() => {
    if (user?.role === 'admin') {
      loadOrders();
    }
  }, [user, loadOrders]);

  if (!authReady) {
    return (
      <main className="empty-state">
        <p>Checking access...</p>
      </main>
    );
  }

  if (!user || user.role !== 'admin') {
    return (
      <main className="empty-state">
        <ShieldCheck size={28} />
        <h2>This corner is for the shop team.</h2>
        <p>
          Sign in with an admin account to manage products and orders. To promote an account, set
          its <code>role</code> to <code>admin</code> in MongoDB.
        </p>
        <Link className="button button-dark" to="/login?next=/admin">
          Sign in <ArrowRight size={16} />
        </Link>
      </main>
    );
  }

  const categoryOptions = Array.from(new Set([...DEFAULT_CATEGORIES, ...categories]));

  const startEdit = (p) => {
    setEditingId(p.id);
    setFormError('');
    setNotice('');
    setForm({
      name: p.name || '',
      category: p.category || 'Homeware',
      price: String(p.price ?? ''),
      stock: String(p.stock ?? 0),
      image: p.images?.[0] || p.image || '',
      description: p.description || '',
      tag: p.tag || '',
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyProductForm(categoryOptions[0]));
    setFormError('');
  };

  const save = async (e) => {
    e.preventDefault();
    setFormError('');
    setNotice('');
    setBusy(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category,
        price: Number(form.price),
        stock: Math.max(0, Math.floor(Number(form.stock) || 0)),
        description: form.description.trim(),
        tag: form.tag.trim(),
        images: form.image.trim() ? [form.image.trim()] : [DEFAULT_IMAGE],
      };
      if (editingId) {
        await productsApi.update(editingId, payload);
        setNotice('Product updated.');
      } else {
        await productsApi.create(payload);
        setNotice('Your new object has been added.');
      }
      resetForm();
      await reloadProducts();
    } catch (err) {
      setFormError(getErrorMessage(err, 'Could not save product.'));
    } finally {
      setBusy(false);
    }
  };

  const removeProduct = async (p) => {
    try {
      await productsApi.remove(p.id);
      showToast(`Archived ${p.name}`);
      if (editingId === p.id) resetForm();
      await reloadProducts();
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not remove product.'));
    }
  };

  const updateOrderStatus = async (orderId, status) => {
    try {
      const updated = await ordersApi.updateStatus(orderId, status);
      setOrders((prev) =>
        prev.map((o) => (o._id === orderId ? { ...o, orderStatus: updated.orderStatus } : o))
      );
      showToast('Order status updated');
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not update order status.'));
    }
  };

  const revenue = orders
    .filter((o) => o.orderStatus !== 'cancelled')
    .reduce((a, o) => a + Number(o.totalAmount || 0), 0);

  return (
    <main className="admin-page">
      <div className="admin-top">
        <div>
          <span className="eyebrow">Behind the counter</span>
          <h1>Store management</h1>
          <p>A clear view of the things we make and the orders going out.</p>
        </div>
        <Link className="text-link" to="/account">
          <ArrowLeft size={15} /> My account
        </Link>
      </div>

      <div className="admin-stats">
        <div>
          <span>Products</span>
          <strong>{products.length}</strong>
          <small>In the collection</small>
        </div>
        <div>
          <span>Orders</span>
          <strong>{orders.length}</strong>
          <small>Placed so far</small>
        </div>
        <div>
          <span>Revenue</span>
          <strong>{money(revenue)}</strong>
          <small>Excluding cancelled</small>
        </div>
      </div>

      <div className="admin-grid">
        <section className="admin-panel">
          <div className="admin-panel-head">
            <h2>Products</h2>
            <span>{products.length} objects</span>
          </div>
          {products.map((p) => (
            <div className="admin-product" key={p.id}>
              <img src={img(p.image, 100)} alt={p.name} />
              <span>
                {p.name}
                <small>
                  {p.category} · {p.stock} in stock
                </small>
              </span>
              <b>{money(p.price)}</b>
              <div className="admin-row-actions">
                <button
                  type="button"
                  onClick={() => startEdit(p)}
                  aria-label={`Edit ${p.name}`}
                >
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => removeProduct(p)}
                  aria-label={`Remove ${p.name}`}
                >
                  <X size={15} />
                </button>
              </div>
            </div>
          ))}
        </section>

        <section className="admin-panel add-product-panel">
          <div className="admin-panel-head">
            <h2>{editingId ? 'Edit object' : 'Add an object'}</h2>
            {editingId ? (
              <button type="button" className="text-link" onClick={resetForm}>
                Cancel
              </button>
            ) : (
              <Plus size={17} />
            )}
          </div>
          <form onSubmit={save}>
            <label>
              Name
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <div className="form-grid">
              <label>
                Category
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  {categoryOptions.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Price ($)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  value={form.price}
                  onChange={(e) => setForm({ ...form, price: e.target.value })}
                />
              </label>
              <label>
                Stock
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  value={form.stock}
                  onChange={(e) => setForm({ ...form, stock: e.target.value })}
                />
              </label>
              <label>
                Tag (optional)
                <input
                  placeholder="New, Bestseller..."
                  value={form.tag}
                  onChange={(e) => setForm({ ...form, tag: e.target.value })}
                />
              </label>
            </div>
            <label>
              Image URL or Unsplash photo ID
              <input
                placeholder="https://... or photo-..."
                value={form.image}
                onChange={(e) => setForm({ ...form, image: e.target.value })}
              />
            </label>
            <label>
              Description
              <textarea
                rows="3"
                required
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </label>
            {formError && <p className="form-error">{formError}</p>}
            <button className="button button-dark" disabled={busy}>
              {busy ? 'Saving...' : editingId ? 'Save changes' : 'Add to collection'}{' '}
              <ArrowRight size={15} />
            </button>
            {notice && (
              <p className="form-success">
                <Check size={15} />
                {notice}
              </p>
            )}
          </form>
        </section>

        <section className="admin-panel admin-orders">
          <div className="admin-panel-head">
            <h2>Recent orders</h2>
            <span>{orders.length} total</span>
          </div>
          {ordersError && <p className="form-error">{ordersError}</p>}
          {orders.length ? (
            orders.map((o) => (
              <div className="admin-order" key={o._id}>
                <span>
                  <b>#{String(o._id).slice(-7).toUpperCase()}</b>
                  <small>
                    {o.shippingAddress?.name || o.user?.name || 'Customer'} ·{' '}
                    {new Date(o.createdAt).toLocaleDateString()}
                  </small>
                </span>
                <strong>{money(o.totalAmount)}</strong>
                <select
                  value={o.orderStatus}
                  onChange={(e) => updateOrderStatus(o._id, e.target.value)}
                >
                  {ORDER_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABELS[s]}
                    </option>
                  ))}
                </select>
              </div>
            ))
          ) : (
            <p className="admin-no-orders">Orders will appear here once customers place them.</p>
          )}
        </section>
      </div>
    </main>
  );
}

function Footer({ showToast }) {
  const [note, setNote] = useState('');
  const subscribe = (e) => {
    e.preventDefault();
    e.currentTarget.reset();
    setNote('You’re on the list. Thank you!');
    showToast('Subscribed to Forme notes');
  };

  return (
    <footer className="footer">
      <div className="footer-main">
        <div className="footer-brand">
          <Link className="wordmark" to="/">
            forme<span>.</span>
          </Link>
          <p>
            Everyday things, chosen
            <br />
            with a little more feeling.
          </p>
          <div className="social-links">
            <a href="https://instagram.com" target="_blank" rel="noreferrer" aria-label="Instagram">
              ig
            </a>
            <a href="https://pinterest.com" target="_blank" rel="noreferrer" aria-label="Pinterest">
              pin
            </a>
          </div>
        </div>
        <div className="footer-links">
          <div>
            <b>Explore</b>
            <Link to="/shop">Shop all</Link>
            <Link to="/shop?category=Homeware">Homeware</Link>
            <Link to="/shop?category=Textiles">Textiles</Link>
            <Link to="/account">Your account</Link>
          </div>
          <div>
            <b>A little help</b>
            <a href="mailto:hello@forme.studio">Get in touch</a>
            <Link to="/shop">Shipping & returns</Link>
            <Link to="/#story">Our story</Link>
          </div>
          <div className="newsletter">
            <b>A good note, now and then.</b>
            <p>New things, small thoughts. Never noise.</p>
            <form onSubmit={subscribe}>
              <input type="email" required placeholder="Your email address" />
              <button aria-label="Subscribe">
                <ArrowRight size={16} />
              </button>
            </form>
            {note && <small className="newsletter-note">{note}</small>}
          </div>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Forme Studio. Made for keeping.</span>
        <span>Thoughtfully here, everywhere.</span>
        <span>Privacy&nbsp;&nbsp; · &nbsp;&nbsp;Terms</span>
      </div>
    </footer>
  );
}

export default App;
