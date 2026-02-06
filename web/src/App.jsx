import { useEffect, useMemo, useState } from "react";

const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5050/api";

async function api(path, opts) {
  const res = await fetch(`${API_BASE}${path}`, opts);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `Request failed: ${res.status}`);
  }
  return res.json();
}

const TABS = ["Stores", "Products", "Prices", "Lists", "Compare"];

function money(v) {
  const n = Number(v ?? 0);
  return `$${n.toFixed(2)}`;
}

function Card({ children, className = "" }) {
  return (
    <div className={`rounded-2xl bg-white shadow-sm border border-slate-200 p-4 ${className}`}>
      {children}
    </div>
  );
}

function Button({ children, variant = "primary", className = "", ...props }) {
  const base =
    "rounded-xl px-4 py-2 font-medium transition active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed";
  const styles =
    variant === "ghost"
      ? "border border-slate-300 bg-white text-slate-900 hover:bg-slate-50 active:bg-slate-100"
      : variant === "danger"
      ? "bg-red-600 text-white hover:bg-red-700 active:bg-red-800"
      : "bg-slate-900 text-white hover:bg-slate-800 active:bg-slate-950";

  return (
    <button className={`${base} ${styles} ${className}`} {...props}>
      {children}
    </button>
  );
}

function Input({ className = "", ...props }) {
  return (
    <input
      className={`w-full rounded-xl border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-slate-300 ${className}`}
      {...props}
    />
  );
}

function Select({ className = "", ...props }) {
  return (
    <select
      className={`w-full rounded-xl border border-slate-300 px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-slate-300 ${className}`}
      {...props}
    />
  );
}

function Pill({ children }) {
  return (
    <span className="inline-flex items-center rounded-full bg-slate-100 text-slate-700 px-2.5 py-1 text-xs">
      {children}
    </span>
  );
}

export default function App() {
  const [tab, setTab] = useState("Stores");

  const [stores, setStores] = useState([]);
  const [products, setProducts] = useState([]);
  const [lists, setLists] = useState([]);
  const [latestPrices, setLatestPrices] = useState([]);

  const [error, setError] = useState("");

  const enabledStores = useMemo(() => stores.filter((s) => !!s.enabled), [stores]);

  async function refresh() {
    setError("");
    try {
      const [s, p, l, lp] = await Promise.all([
        api("/stores"),
        api("/products"),
        api("/lists"),
        api("/prices/latest"),
      ]);
      setStores(s);
      setProducts(p);
      setLists(l);
      setLatestPrices(lp);
    } catch (e) {
      console.error(e);
      setError(
        `Couldn’t reach the API.\n\nMake sure the server is running on http://localhost:5050\n\nDetails: ${e.message}`
      );
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  return (
    <div className="min-h-screen bg-slate-50">
      {/* App header */}
      <div className="sticky top-0 z-10 bg-slate-900 text-white">
        <div className="max-w-3xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-lg font-semibold">Richmond Grocery</div>
              <div className="text-slate-300 text-sm">
                Aldi · Kroger · Lidl · Walmart · BJ’s <span className="ml-2 text-slate-400">|</span>{" "}
                <span className="ml-2">family tool</span>
              </div>
            </div>
            <Button variant="ghost" onClick={refresh}>
              Refresh
            </Button>
          </div>

          {/* Tabs */}
          <div className="mt-3 flex gap-2 flex-wrap">
            {TABS.map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={
                  "px-4 py-2 rounded-full text-sm border transition " +
                  (tab === t
                    ? "bg-white text-slate-900 border-white"
                    : "bg-slate-900 text-white border-slate-700 hover:bg-slate-800")
                }
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-4">
        {error && (
          <Card>
            <div className="font-semibold text-red-700 mb-2">API Error</div>
            <pre className="whitespace-pre-wrap text-sm text-slate-700">{error}</pre>
          </Card>
        )}

        {tab === "Stores" && <Stores stores={stores} onRefresh={refresh} />}
        {tab === "Products" && <Products products={products} onRefresh={refresh} />}
        {tab === "Prices" && (
          <Prices
            enabledStores={enabledStores}
            products={products}
            latestPrices={latestPrices}
            onRefresh={refresh}
          />
        )}
        {tab === "Lists" && <Lists lists={lists} products={products} onRefresh={refresh} />}
        {tab === "Compare" && (
          <Compare products={products} enabledStores={enabledStores} latestPrices={latestPrices} />
        )}

        <div className="text-xs text-slate-500">
          Tip: If prices vary by location, add stores like “Kroger – Willow Lawn” and “Walmart – Brook Rd” as separate
          entries, then toggle which ones are enabled.
        </div>
      </div>
    </div>
  );
}

/* =========================
   STORES
========================= */

function Stores({ stores, onRefresh }) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("Richmond, VA");
  const [notes, setNotes] = useState("");

  async function addStore() {
    if (!name.trim()) return alert("Store name required");
    await api("/stores", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        address: address.trim(),
        notes: notes.trim(),
        enabled: 1,
      }),
    });
    setName("");
    setAddress("Richmond, VA");
    setNotes("");
    await onRefresh();
  }

  async function toggleStore(s, enabled) {
    await api(`/stores/${s.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ enabled: enabled ? 1 : 0 }),
    });
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="font-semibold mb-3">Stores</div>
        <div className="grid sm:grid-cols-3 gap-3">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Store name (e.g., Kroger - Willow Lawn)" />
          <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address / notes" />
          <Button onClick={addStore}>Add</Button>
        </div>
        <div className="mt-3">
          <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional notes (hours, quirks, etc.)" />
        </div>
      </Card>

      <div className="space-y-3">
        {stores.map((s) => (
          <Card key={s.id}>
            {/* checkbox NEXT to store name */}
            <div className="flex items-start justify-between gap-4">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={!!s.enabled}
                  onChange={(e) => toggleStore(s, e.target.checked)}
                  className="h-5 w-5 mt-1"
                />
                <div>
                  <div className="font-semibold">{s.name}</div>
                  <div className="text-sm text-slate-500">{s.address || ""}</div>
                  {s.notes ? <div className="text-xs text-slate-500 mt-1">{s.notes}</div> : null}
                </div>
              </label>

              <Pill>{s.enabled ? "Enabled" : "Disabled"}</Pill>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* =========================
   PRODUCTS
========================= */

function Products({ products, onRefresh }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [unit, setUnit] = useState("each");

  async function addProduct() {
    if (!name.trim()) return alert("Product name required");
    await api("/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), category: category.trim(), unit }),
    });
    setName("");
    setCategory("");
    setUnit("each");
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="font-semibold mb-3">Products</div>
        <div className="grid sm:grid-cols-4 gap-3">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Eggs" />
          <Input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category (optional)" />
          <Select value={unit} onChange={(e) => setUnit(e.target.value)}>
            <option value="each">each</option>
            <option value="lb">lb</option>
            <option value="oz">oz</option>
          </Select>
          <Button onClick={addProduct}>Add</Button>
        </div>
      </Card>

      <div className="grid sm:grid-cols-2 gap-3">
        {products.map((p) => (
          <Card key={p.id}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-semibold">{p.name}</div>
                <div className="text-sm text-slate-500">
                  {(p.category || "—")} · {p.unit}
                </div>
              </div>
              <Pill>Product</Pill>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}

/* =========================
   PRICES
========================= */

function Prices({ enabledStores, products, latestPrices, onRefresh }) {
  const [storeId, setStoreId] = useState("");
  const [productId, setProductId] = useState("");
  const [price, setPrice] = useState("");
  const [dateIso, setDateIso] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    if (!storeId && enabledStores[0]) setStoreId(String(enabledStores[0].id));
  }, [enabledStores, storeId]);

  useEffect(() => {
    if (!productId && products[0]) setProductId(String(products[0].id));
  }, [products, productId]);

  const latestMap = useMemo(() => {
    const m = new Map();
    for (const x of latestPrices) m.set(`${x.storeId}:${x.productId}`, x.price);
    return m;
  }, [latestPrices]);

  async function addPrice() {
    if (!storeId) return alert("Enable a store first (Stores tab).");
    if (!productId) return alert("Add products first (Products tab).");
    const n = Number(price);
    if (!n || n <= 0) return alert("Enter a valid price (e.g., 3.49).");

    await api("/prices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storeId: Number(storeId),
        productId: Number(productId),
        price: n,
        dateIso,
      }),
    });

    setPrice("");
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="font-semibold mb-3">Prices (quick entry)</div>
        <div className="grid sm:grid-cols-5 gap-3">
          <Select value={storeId} onChange={(e) => setStoreId(e.target.value)}>
            {enabledStores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>

          <Select value={productId} onChange={(e) => setProductId(e.target.value)}>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>

          <Input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="3.49" inputMode="decimal" />
          <Input type="date" value={dateIso} onChange={(e) => setDateIso(e.target.value)} />
          <Button onClick={addPrice}>Add</Button>
        </div>

        <div className="text-xs text-slate-500 mt-2">
          Tip: Keep the same store selected and enter multiple products after a trip.
        </div>
      </Card>

      <Card>
        <div className="font-semibold mb-3">Latest prices (enabled stores)</div>
        {!enabledStores.length && <div className="text-sm text-slate-500">Enable stores in the Stores tab.</div>}

        <div className="space-y-3">
          {enabledStores.map((s) => {
            const lines = products
              .map((p) => {
                const v = latestMap.get(`${s.id}:${p.id}`);
                return v != null ? { p, v } : null;
              })
              .filter(Boolean);

            if (!lines.length) return null;

            return (
              <div key={s.id} className="rounded-xl border border-slate-200 p-3">
                <div className="font-semibold">{s.name}</div>
                <div className="mt-2 grid sm:grid-cols-2 gap-2 text-sm">
                  {lines.map(({ p, v }) => (
                    <div key={p.id} className="flex justify-between gap-3">
                      <span className="text-slate-700">{p.name}</span>
                      <span className="font-semibold">{money(v)}</span>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}

/* =========================
   LISTS + OPTIMIZATION
========================= */

function Lists({ lists, products, onRefresh }) {
  const [newName, setNewName] = useState("");

  const [openId, setOpenId] = useState(lists[0]?.id ?? null);
  const [detail, setDetail] = useState(null);
  const [opt, setOpt] = useState(null);

  const [addProductId, setAddProductId] = useState("");
  const [qty, setQty] = useState("1");

  useEffect(() => {
    if (!openId && lists[0]) setOpenId(lists[0].id);
  }, [lists, openId]);

  useEffect(() => {
    if (!addProductId && products[0]) setAddProductId(String(products[0].id));
  }, [products, addProductId]);

  useEffect(() => {
    if (openId) openList(openId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [openId]);

  async function createList() {
    if (!newName.trim()) return alert("List name required");
    await api("/lists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newName.trim() }),
    });
    setNewName("");
    await onRefresh();
  }

  async function openList(id) {
    const d = await api(`/lists/${id}`);
    setDetail(d);
    const o = await api(`/optimize/${id}`);
    setOpt(o);
  }

  async function addItem() {
    if (!detail?.list?.id) return;
    if (!addProductId) return alert("Add products first.");
    const q = Number(qty || "1");
    if (!q || q <= 0) return alert("Quantity must be > 0.");

    await api(`/lists/${detail.list.id}/items`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productId: Number(addProductId), quantity: q }),
    });

    await openList(detail.list.id);
    await onRefresh();
  }

  async function toggleItem(itemId, checked) {
    await api(`/list-items/${itemId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ checked: checked ? 1 : 0 }),
    });
    await openList(detail.list.id);
  }

  async function removeItem(itemId) {
    if (!detail?.list?.id) return;
    const ok = confirm("Remove this item from the list?");
    if (!ok) return;

    await api(`/list-items/${itemId}`, { method: "DELETE" });
    await openList(detail.list.id);
    await onRefresh();
  }

  return (
    <div className="space-y-4">
      <Card>
        <div className="font-semibold mb-3">Shopping Lists</div>
        <div className="grid sm:grid-cols-3 gap-3">
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g., Weekly groceries" />
          <div className="sm:col-span-2">
            <Button onClick={createList}>Create</Button>
          </div>
        </div>
      </Card>

      <div className="grid md:grid-cols-2 gap-4">
        {/* List picker */}
        <Card>
          <div className="font-semibold mb-3">Your lists</div>
          <div className="space-y-2">
            {lists.map((l) => (
              <button
                key={l.id}
                onClick={() => setOpenId(l.id)}
                className={
                  "w-full text-left rounded-xl border px-3 py-3 transition " +
                  (openId === l.id
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white hover:bg-slate-50")
                }
              >
                <div className="font-semibold">{l.name}</div>
                <div className={"text-xs " + (openId === l.id ? "text-slate-200" : "text-slate-500")}>
                  {new Date(l.created_at).toLocaleString()}
                </div>
              </button>
            ))}
            {!lists.length && <div className="text-sm text-slate-500">Create your first list.</div>}
          </div>
        </Card>

        {/* List detail */}
        <Card>
          <div className="font-semibold mb-3">List details</div>

          {!detail && <div className="text-sm text-slate-500">Select a list.</div>}

          {detail && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3">
                <Select value={addProductId} onChange={(e) => setAddProductId(e.target.value)}>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
                <Input value={qty} onChange={(e) => setQty(e.target.value)} inputMode="decimal" />
                <Button onClick={addItem}>Add item</Button>
              </div>

              {/* Items */}
              <div className="space-y-2">
                {detail.items.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 p-3"
                  >
                    {/* checkbox NEXT to item name */}
                    <label className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={!!it.checked}
                        onChange={(e) => toggleItem(it.id, e.target.checked)}
                        className="h-5 w-5 mt-1"
                      />
                      <div>
                        <div className="font-semibold">{it.productName}</div>
                        <div className="text-xs text-slate-500">
                          Qty {it.quantity} · {it.productUnit}
                        </div>
                      </div>
                    </label>

                    <Button
                      variant="ghost"
                      className="text-red-700 border-red-200 hover:bg-red-50"
                      onClick={() => removeItem(it.id)}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                {!detail.items.length && <div className="text-sm text-slate-500">No items yet.</div>}
              </div>

              {/* Optimization */}
              <div className="rounded-2xl border border-slate-200 p-3 bg-slate-50">
                <div className="font-semibold mb-2">Optimization</div>

                {!opt && <div className="text-sm text-slate-500">Add items + prices to see results.</div>}

                {opt && (
                  <div className="space-y-2 text-sm">
                    <div className="rounded-xl bg-white border border-slate-200 p-3">
                      <div className="font-semibold">Cheapest single store</div>
                      {opt.bestSingle ? (
                        <div>
                          {opt.bestSingle.storeName} —{" "}
                          <span className="font-semibold">{money(opt.bestSingle.total)}</span>
                        </div>
                      ) : (
                        <div className="text-slate-500">Not available (missing prices for some items).</div>
                      )}
                    </div>

                    <div className="rounded-xl bg-white border border-slate-200 p-3">
                      <div className="font-semibold">Split plan total</div>
                      <div>
                        <span className="font-semibold">{money(opt.splitPlan.total)}</span>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-2">
                      {opt.splitPlan.stores.map((s) => (
                        <div key={s.storeId} className="rounded-xl bg-white border border-slate-200 p-3">
                          <div className="font-semibold">{s.storeName}</div>
                          <div>
                            Subtotal: <span className="font-semibold">{money(s.subtotal)}</span>
                          </div>
                          <div className="text-xs text-slate-500">{s.items.length} items</div>
                        </div>
                      ))}
                    </div>

                    {!!opt.missingProductIds?.length && (
                      <div className="rounded-xl bg-white border border-amber-200 p-3">
                        <div className="font-semibold">Missing prices</div>
                        <div className="text-slate-600">Add prices for those items at any enabled store.</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* =========================
   COMPARE
========================= */

function Compare({ products, enabledStores, latestPrices }) {
  const [productId, setProductId] = useState(products[0]?.id ? String(products[0].id) : "");

  useEffect(() => {
    if (!productId && products[0]) setProductId(String(products[0].id));
  }, [products, productId]);

  const latestMap = useMemo(() => {
    const m = new Map();
    for (const x of latestPrices) m.set(`${x.storeId}:${x.productId}`, x.price);
    return m;
  }, [latestPrices]);

  const selected = useMemo(
    () => products.find((p) => String(p.id) === String(productId)),
    [products, productId]
  );

  return (
    <div className="space-y-4">
      <Card>
        <div className="font-semibold mb-3">Compare</div>
        <div className="grid sm:grid-cols-2 gap-3">
          <Select value={productId} onChange={(e) => setProductId(e.target.value)}>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <div className="text-sm text-slate-500 flex items-center">
            Latest price across enabled stores for:
            <span className="ml-2 font-semibold text-slate-900">{selected?.name || "—"}</span>
          </div>
        </div>
      </Card>

      <div className="grid sm:grid-cols-2 gap-3">
        {enabledStores.map((s) => {
          const v = latestMap.get(`${s.id}:${Number(productId)}`);
          return (
            <Card key={s.id}>
              <div className="font-semibold">{s.name}</div>
              <div className="text-2xl font-semibold mt-2">{v != null ? money(v) : "—"}</div>
              <div className="text-sm text-slate-500 mt-1">{v != null ? "latest entry" : "no price yet"}</div>
            </Card>
          );
        })}
        {!enabledStores.length && (
          <Card>
            <div className="text-slate-500">Enable stores in Stores tab.</div>
          </Card>
        )}
      </div>
    </div>
  );
}
