import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../lib/supabase.js";
import { rs } from "../utils/format.js";
import {
  useProducts, updateProduct, addProduct, deleteProduct,
  discountPercent, priceFromDiscount,
} from "../utils/productStore.js";
import {
  useSlides, addSlide, updateSlide, deleteSlide, moveSlide,
} from "../utils/slideStore.js";
import "./admin.css";
import { BRAND } from "../config/brand.js";

const BUCKET = "product-images";
const BLANK = { name: "", productCode: "", category: "Bracelets", mrp: "", price: "", discount: "", caption: "", colour: "", color: "#E8A377", clearance: false, inStock: true, images: [] };

// photo lahan karun (max 1000px) Supabase Storage madhe upload karto, public link det
async function uploadImage(file, maxSize = 1000, folder = "") {
  const bitmap = await createImageBitmap(file);
  const k = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bitmap.width * k);
  c.height = Math.round(bitmap.height * k);
  c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, "image/jpeg", 0.85));
  const path = `${folder}${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw new Error(error.message);
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

function Editor({ initial, onSave, onCancel }) {
  const [f, setF] = useState(() => ({
    ...BLANK, ...initial,
    mrp: initial?.mrp ?? "", price: initial?.price ?? "",
    discount: initial ? discountPercent(initial) : "",
  }));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  const onMrp = (v) => setF((s) => ({ ...s, mrp: v, price: s.discount !== "" && v !== "" ? priceFromDiscount(v, s.discount) : s.price }));
  const onDiscount = (v) => setF((s) => ({ ...s, discount: v, price: s.mrp !== "" && v !== "" ? priceFromDiscount(s.mrp, v) : s.price }));
  const onPrice = (v) => setF((s) => ({
    ...s, price: v,
    discount: s.mrp > 0 && v !== "" ? Math.max(0, Math.round(((s.mrp - v) / s.mrp) * 100)) : s.discount,
  }));

  async function addFiles(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setBusy(true);
    setErr("");
    try {
      const urls = [];
      for (const file of files) urls.push(await uploadImage(file));
      setF((s) => ({ ...s, images: [...s.images, ...urls] }));
    } catch (x) {
      setErr("Photo upload fail: " + x.message);
    }
    setBusy(false);
  }

  async function save(e) {
    e.preventDefault();
    const mrp = Number(f.mrp), price = Number(f.price);
    if (!f.name.trim()) return setErr("Product che nav taka.");
    if (!(price > 0)) return setErr("Selling price taka (kinva MRP + discount %).");
    if (mrp && mrp < price) return setErr("MRP selling price peksha kami nasava.");
    setErr("");
    setBusy(true);
    try {
      await onSave({
        name: f.name.trim(), productCode: String(f.productCode || "").trim(), category: f.category.trim() || "Bracelets",
        caption: f.caption, colour: f.colour.trim(), color: f.color, clearance: f.clearance, inStock: f.inStock, images: f.images,
        mrp: mrp || price, price,
      });
    } catch (x) {
      setErr("Save fail: " + x.message);
      setBusy(false);
    }
  }

  return (
    <form className="adm__form" onSubmit={save} noValidate>
      <h2>{initial ? "Edit product" : "Add new product"}</h2>
      <label>Product name<input value={f.name} onChange={(e) => set("name", e.target.value)} /></label>
      <div className="adm__row3">
        <label>Product code<input value={f.productCode} onChange={(e) => set("productCode", e.target.value)} /></label>
        <label>Category<input value={f.category} onChange={(e) => set("category", e.target.value)} placeholder="Bracelets, Earrings…" /></label>
        <span />
      </div>
      <div className="adm__row3">
        <label>MRP (₹)<input type="number" min="0" value={f.mrp} onChange={(e) => onMrp(e.target.value)} /></label>
        <label>Discount (%)<input type="number" min="0" max="100" value={f.discount} onChange={(e) => onDiscount(e.target.value)} /></label>
        <label>Selling price (₹)<input type="number" min="0" value={f.price} onChange={(e) => onPrice(e.target.value)} /></label>
      </div>
      <div className="adm__row3">
        <label>Colour name<input value={f.colour} onChange={(e) => set("colour", e.target.value)} placeholder="Yellow, Pearl White…" /></label>
        <label>Bracelet colour<input type="color" value={f.color || "#E8A377"} onChange={(e) => set("color", e.target.value)} style={{ height: 42, padding: 2 }} /></label>
        <span />
      </div>
      <label>Description<textarea rows={3} value={f.caption} onChange={(e) => set("caption", e.target.value)} /></label>
      <label className="adm__check"><input type="checkbox" checked={f.clearance} onChange={(e) => set("clearance", e.target.checked)} /> Put in <b>Stock Clearance Sale</b></label>
      <label className="adm__check"><input type="checkbox" checked={f.inStock} onChange={(e) => set("inStock", e.target.checked)} /> In stock</label>

      <div>
        <p className="adm__label">Photos {busy && "(uploading…)"}</p>
        <div className="adm__imgs">
          {f.images.map((src, i) => (
            <div key={src + i} className="adm__img">
              <img src={src} alt="" />
              <button type="button" aria-label="Remove photo" onClick={() => set("images", f.images.filter((_, j) => j !== i))}>×</button>
            </div>
          ))}
        </div>
        <input type="file" accept="image/*" multiple onChange={addFiles} />
      </div>

      {err && <p className="login__error" role="alert">{err}</p>}
      <div className="adm__actions">
        <button type="submit" className="btn btn--solid" disabled={busy}>{busy ? "Please wait…" : "Save"}</button>
        <button type="button" className="btn btn--outline" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}

// ---------------- Home page slider ----------------
function SlideEditor({ initial, onSave, onCancel }) {
  const [f, setF] = useState(() => ({ image: "", title: "", subtitle: "", ...initial }));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));

  async function pickFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setErr("");
    try {
      set("image", await uploadImage(file, 1800, "slides/"));
    } catch (x) {
      setErr("Photo upload fail: " + x.message);
    }
    setBusy(false);
  }

  async function save(e) {
    e.preventDefault();
    if (!f.image) return setErr("Aadhi slider chi photo upload kara.");
    setErr("");
    setBusy(true);
    try {
      await onSave({ image: f.image, title: f.title.trim(), subtitle: f.subtitle.trim() });
    } catch (x) {
      setErr("Save fail: " + x.message);
      setBusy(false);
    }
  }

  return (
    <form className="adm__form" onSubmit={save} noValidate>
      <h2>{initial ? "Edit slide" : "Add new slide"}</h2>
      <div>
        <p className="adm__label">Slider photo {busy && "(uploading…)"}</p>
        {f.image && <img src={f.image} alt="" className="adm__slidepreview" />}
        <input type="file" accept="image/*" onChange={pickFile} />
        <p className="adm__hint">Wide (landscape) photo vapara, sarvat chhan 1600×800 px. Photo aapoaap lahan hote.</p>
      </div>
      <label>Title (optional)<input value={f.title} onChange={(e) => set("title", e.target.value)} placeholder="Festive Collection" /></label>
      <label>Subtitle (optional)<input value={f.subtitle} onChange={(e) => set("subtitle", e.target.value)} placeholder="Timeless jewellery for every celebration" /></label>
      {err && <p className="login__error" role="alert">{err}</p>}
      <div className="adm__actions">
        <button type="submit" className="btn btn--solid" disabled={busy}>{busy ? "Please wait…" : "Save"}</button>
        <button type="button" className="btn btn--outline" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  );
}

function SliderPanel() {
  const slides = useSlides();
  const [editing, setEditing] = useState(null); // slide | "new" | null

  const run = async (fn) => {
    try { await fn(); } catch (e) { alert(e.message); }
  };

  if (editing) {
    return (
      <SlideEditor
        initial={editing === "new" ? null : editing}
        onCancel={() => setEditing(null)}
        onSave={async (data) => {
          if (editing === "new") await addSlide(data);
          else await updateSlide(editing.id, data);
          setEditing(null);
        }}
      />
    );
  }

  return (
    <>
      <div className="adm__bar">
        <button type="button" className="btn btn--solid" onClick={() => setEditing("new")}>+ Add slide</button>
        <span className="adm__note" style={{ margin: 0 }}>{slides.length} slides</span>
      </div>
      {slides.length === 0 && (
        <p className="adm__note" style={{ display: "block", lineHeight: 1.6 }}>
          No slides yet, so the website is showing the default slides. Once you add your first slide, only your own slides will be shown.
        </p>
      )}
      <ul className="adm__list">
        {slides.map((s, i) => (
          <li key={s.id} className="adm__item">
            <img src={s.image} alt="" className="adm__thumb adm__thumb--wide" />
            <div className="adm__info">
              <b>{s.title || "(no title)"}</b>
              <span>{s.subtitle || "(no subtitle)"}</span>
              <span>Slide {i + 1} of {slides.length}</span>
            </div>
            <div className="adm__btns">
              <div className="adm__move">
                <button type="button" className="adm__link" disabled={i === 0} onClick={() => run(() => moveSlide(s.id, -1))} aria-label="Move up">↑</button>
                <button type="button" className="adm__link" disabled={i === slides.length - 1} onClick={() => run(() => moveSlide(s.id, 1))} aria-label="Move down">↓</button>
              </div>
              <button type="button" className="btn btn--outline" onClick={() => setEditing(s)}>Edit</button>
              <button type="button" className="adm__del" onClick={() => confirm("Ha slide delete karaycha?") && run(() => deleteSlide(s.id))}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Panel({ email }) {
  const products = useProducts();
  const [editing, setEditing] = useState(null); // product | "new" | null
  const [tab, setTab] = useState("products"); // products | slider

  const run = async (fn) => {
    try { await fn(); } catch (e) { alert(e.message); }
  };

  return (
    <main className="adm">
      <div className="adm__top">
        <h1>Admin panel</h1>
        <div className="adm__top-btns">
          <span className="adm__note" style={{ margin: 0, padding: "4px 10px" }}>{email}</span>
          <Link to="/" className="adm__link">View shop</Link>
          <button type="button" className="adm__link" onClick={() => supabase.auth.signOut()}>Log out</button>
        </div>
      </div>

      <div className="adm__tabs">
        <button type="button" className={tab === "products" ? "is-on" : ""} onClick={() => setTab("products")}>Products</button>
        <button type="button" className={tab === "slider" ? "is-on" : ""} onClick={() => setTab("slider")}>Home slider</button>
      </div>

      {tab === "slider" ? (
        <SliderPanel />
      ) : editing ? (
        <Editor
          initial={editing === "new" ? null : editing}
          onCancel={() => setEditing(null)}
          onSave={async (data) => {
            if (editing === "new") await addProduct(data);
            else await updateProduct(editing.id, data);
            setEditing(null);
          }}
        />
      ) : (
        <>
          <div className="adm__bar">
            <button type="button" className="btn btn--solid" onClick={() => setEditing("new")}>+ Add product</button>
            <span className="adm__note" style={{ margin: 0 }}>{products.length} products</span>
          </div>

          <ul className="adm__list">
            {products.map((p) => {
              const off = discountPercent(p);
              return (
                <li key={p.id} className="adm__item">
                  <img src={p.images?.[0]} alt="" className="adm__thumb" />
                  <div className="adm__info">
                    <b>{p.name}</b>
                    <span>{p.category} · Code {p.productCode || p.id}</span>
                    <span><s>{rs(p.mrp)}</s> <b>{rs(p.price)}</b> {off > 0 && <em>({off}% off)</em>}</span>
                    <label className="adm__check">
                      <input type="checkbox" checked={!!p.clearance} onChange={(e) => run(() => updateProduct(p.id, { clearance: e.target.checked }))} />
                      Stock clearance sale
                    </label>
                    <label className="adm__check">
                      <input type="checkbox" checked={p.inStock !== false} onChange={(e) => run(() => updateProduct(p.id, { inStock: e.target.checked }))} />
                      In stock
                    </label>
                  </div>
                  <div className="adm__btns">
                    <button type="button" className="btn btn--outline" onClick={() => setEditing(p)}>Edit</button>
                    <button type="button" className="adm__del" onClick={() => confirm(`Delete "${p.name}"?`) && run(() => deleteProduct(p.id))}>Delete</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </main>
  );
}

// Password field + eye icon (show / hide)
function PasswordField({ value, onChange, placeholder, autoComplete, label, autoFocus }) {
  const [show, setShow] = useState(false);
  return (
    <div className="adm__pw">
      <input type={show ? "text" : "password"} placeholder={placeholder} value={value} onChange={onChange} autoComplete={autoComplete} aria-label={label} autoFocus={autoFocus} />
      <button type="button" className="adm__eye" onClick={() => setShow((v) => !v)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show} title={show ? "Hide password" : "Show password"}>
        {show ? (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 3l18 18" />
            <path d="M10.6 5.1A10.7 10.7 0 0112 5c6 0 10 7 10 7a17.6 17.6 0 01-3.2 3.9M6.6 6.6A17.4 17.4 0 002 12s4 7 10 7c1.7 0 3.2-.4 4.5-1.1" />
            <path d="M9.9 9.9a3 3 0 004.2 4.2" />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
            <circle cx="12" cy="12" r="3" />
          </svg>
        )}
      </button>
    </div>
  );
}

export default function Admin() {
  const [session, setSession] = useState(undefined); // undefined = checking
  const [email, setEmail] = useState("");
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState("login"); // login | forgot | otp
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [info, setInfo] = useState("");
  const [recovery, setRecovery] = useState(() => sessionStorage.getItem("adminRecovery") === "1");
  const [newPw, setNewPw] = useState("");
  const [newPw2, setNewPw2] = useState("");

  useEffect(() => {
    if (!supabase) return setSession(null);
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      if (e === "PASSWORD_RECOVERY") {
        sessionStorage.setItem("adminRecovery", "1");
        setRecovery(true);
      }
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // OTP resend timer
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  if (!supabase) {
    return (
      <main className="adm adm--login">
        <h1>Admin</h1>
        <p className="adm__note">Supabase connect nahi. Project chya main folder madhe <b>.env</b> file banva, mag <b>npm run dev</b> parat chalva.</p>
      </main>
    );
  }
  if (session === undefined) return <main className="adm adm--login"><p>Loading…</p></main>;

  // Google ne login kelelya customer la admin panel dakhvu naka
  if (session && session.user.email?.toLowerCase() !== BRAND.adminEmail.toLowerCase()) {
    return (
      <main className="adm adm--login">
        <div className="adm__form">
          <h1>Admin only</h1>
          <p className="adm__note">Ha page fakt admin sathi aahe. Tumhi {session.user.email} ne login aahat.</p>
          <button type="button" className="btn btn--solid" onClick={() => supabase.auth.signOut()}>Log out</button>
          <Link to="/" className="adm__link" style={{ textAlign: "center" }}>Back to shop</Link>
        </div>
      </main>
    );
  }
  // Email madhlya reset link varun aalyavar: navin password thev
  if (session && recovery) {
    async function saveNewPassword(e) {
      e.preventDefault();
      setErr("");
      if (newPw.length < 8) return setErr("Password must be at least 8 characters.");
      if (newPw !== newPw2) return setErr("Both passwords must match.");
      setBusy(true);
      const { error } = await supabase.auth.updateUser({ password: newPw });
      setBusy(false);
      if (error) return setErr(error.message);
      sessionStorage.removeItem("adminRecovery");
      setRecovery(false);
      setNewPw("");
      setNewPw2("");
    }
    return (
      <main className="adm adm--login">
        <form className="adm__form" onSubmit={saveNewPassword}>
          <h1>New password</h1>
          <PasswordField placeholder="New password" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" label="New password" autoFocus />
          <PasswordField placeholder="Confirm new password" value={newPw2} onChange={(e) => setNewPw2(e.target.value)} autoComplete="new-password" label="Confirm new password" />
          {err && <p className="login__error" role="alert">{err}</p>}
          <button type="submit" className="btn btn--solid" disabled={busy}>{busy ? "Please wait…" : "Save password"}</button>
        </form>
      </main>
    );
  }
  if (session) return <Panel email={session.user.email} />;

  async function sendReset(e) {
    e.preventDefault();
    setErr("");
    setInfo("");
    const typed = email.trim().toLowerCase();
    if (!typed) return setErr("Please enter the admin email.");
    setBusy(true);
    // Fakt admin email la reset mail pathva (dusrya email sathi kahi pathvat nahi, pan message sarkhach dakhva)
    if (typed === BRAND.adminEmail.toLowerCase()) {
      const { error } = await supabase.auth.resetPasswordForEmail(typed);
      if (error) {
        setBusy(false);
        return setErr(/rate limit|too many|security purposes/i.test(error.message) ? "Too many requests. Please wait a bit and try again." : error.message);
      }
    }
    setBusy(false);
    // same screen for every email, so nobody can find out which email is the admin's
    setOtp("");
    setCooldown(30);
    setMode("otp");
    setInfo("If this is the admin email, an OTP has been sent. Check your inbox (and Spam).");
  }

  async function resendOtp() {
    setErr("");
    setBusy(true);
    const typed = email.trim().toLowerCase();
    if (typed === BRAND.adminEmail.toLowerCase()) {
      const { error } = await supabase.auth.resetPasswordForEmail(typed);
      if (error) {
        setBusy(false);
        return setErr(error.message);
      }
    }
    setBusy(false);
    setCooldown(30);
    setInfo("A new OTP has been sent (if this is the admin email).");
  }

  async function verifyOtp(e) {
    e.preventDefault();
    setErr("");
    setInfo("");
    setBusy(true);
    // set the flag first so the "New password" screen shows as soon as the session starts
    sessionStorage.setItem("adminRecovery", "1");
    setRecovery(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: otp.trim(), type: "recovery" });
    setBusy(false);
    if (error) {
      sessionStorage.removeItem("adminRecovery");
      setRecovery(false);
      return setErr("Wrong or expired OTP.");
    }
  }

  async function login(e) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password: pw });
    if (error) setErr(error.message);
    setBusy(false);
  }

  if (mode === "otp") {
    return (
      <main className="adm adm--login">
        <form className="adm__form" onSubmit={verifyOtp}>
          <h1>Enter OTP</h1>
          <p className="adm__note">Enter the OTP sent to {email.trim()}</p>
          <input type="text" inputMode="numeric" autoComplete="one-time-code" placeholder="OTP" maxLength={8} value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} aria-label="OTP" autoFocus />
          {err && <p className="login__error" role="alert">{err}</p>}
          {info && <p className="adm__note adm__info" role="status">{info}</p>}
          <button type="submit" className="btn btn--solid" disabled={busy || otp.length < 6}>{busy ? "Please wait…" : "Verify OTP"}</button>
          <button type="button" className="adm__link adm__linkbtn" onClick={resendOtp} disabled={busy || cooldown > 0}>{cooldown > 0 ? `Resend OTP (${cooldown}s)` : "Resend OTP"}</button>
          <button type="button" className="adm__link adm__linkbtn" onClick={() => { setMode("login"); setErr(""); setInfo(""); setOtp(""); }}>Back to login</button>
        </form>
      </main>
    );
  }

  if (mode === "forgot") {
    return (
      <main className="adm adm--login">
        <form className="adm__form" onSubmit={sendReset}>
          <h1>Forgot password</h1>
          <input type="email" placeholder="Admin email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" aria-label="Admin email" autoFocus />
          {err && <p className="login__error" role="alert">{err}</p>}
          {info && <p className="adm__note adm__info" role="status">{info}</p>}
          <button type="submit" className="btn btn--solid" disabled={busy}>{busy ? "Please wait…" : "Send OTP"}</button>
          <button type="button" className="adm__link adm__linkbtn" onClick={() => { setMode("login"); setErr(""); setInfo(""); }}>Back to login</button>
        </form>
      </main>
    );
  }

  return (
    <main className="adm adm--login">
      <form className="adm__form" onSubmit={login}>
        <h1>Admin login</h1>
        <input type="email" placeholder="Admin email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" aria-label="Admin email" autoFocus />
        <PasswordField placeholder="Password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="current-password" label="Password" />
        <button type="button" className="adm__link adm__linkbtn adm__forgot" onClick={() => { setMode("forgot"); setErr(""); }}>Forgot password?</button>
        {err && <p className="login__error" role="alert">{err}</p>}
        <button type="submit" className="btn btn--solid" disabled={busy}>{busy ? "Please wait…" : "Log in"}</button>
      </form>
    </main>
  );
}