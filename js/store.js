/* ============================================================
   CAPA DE DATOS
   Misma interfaz para dos modos:
   - Demo (localStorage): sin servidor, para mostrar al cliente.
   - Supabase: datos reales compartidos entre el celular del
     cliente y los visitantes de la tienda.
   ============================================================ */
(function () {
  const cfg = window.PILCHA_CONFIG || {};
  const hasSb = !!(cfg.supabaseUrl && cfg.supabaseKey && window.supabase);
  const sb = hasSb ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey) : null;

  const LS_P = "pilcha_demo_products";
  const LS_S = "pilcha_demo_settings";
  const LS_AUTH = "pilcha_demo_admin";

  const DEFAULT_SETTINGS = {
    storeName: "Pilcha al Ritmo",
    whatsapp: "5493420000000", // formato internacional, sin + ni espacios
    instagram: "pilchaalritmo",
    announcement: "Envíos a todo el país · Santa Fe por Uber",
    shippingSantaFe: 0,          // 0 = se coordina por WhatsApp
    shippingSantaFeNote: "Envío por Uber, se coordina según tu zona",
    shippingOther: 6000,          // tarifa fija resto del país
    legalName: "",                // razón social o nombre del titular (opcional)
    cuit: "",
    contactEmail: "",
    transferInfo: "",             // alias / CBU opcional
    proof: { title: "Clientes", text: "", items: [] }, // items: [{ image, caption }]
    slides: [],                   // banners con imagen: [{ image, imageDesktop, link }]
    banner: {                     // banner principal de la tienda (editable desde el panel)
      image: "",                  // foto de fondo opcional; vacío = fondo de diseño
      title1: "Tu estilo,",
      title2: "tu ritmo.",
      text: "Elegí tus prendas, armá el pedido y mandalo directo por WhatsApp. Sin vueltas.",
      button: "Ver prendas",
      trust: ["Envíos a todo el país", "Santa Fe por Uber", "Transferencia, MP o efectivo"]
    }
  };

  /* ---------- helpers ---------- */
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
  const read = (k, fb) => { try { return JSON.parse(localStorage.getItem(k)) ?? fb; } catch { return fb; } };
  const write = (k, v) => localStorage.setItem(k, JSON.stringify(v));

  // Imagen de ejemplo (SVG) para el modo demo
  function ph(label, c1, c2) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000" viewBox="0 0 800 1000">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
      <rect width="800" height="1000" fill="url(#g)"/>
      <text x="400" y="520" font-family="Arial Black,Arial,sans-serif" font-size="64" font-weight="900" fill="rgba(255,255,255,.88)" text-anchor="middle">${label}</text>
      <text x="400" y="580" font-family="Arial,sans-serif" font-size="30" fill="rgba(255,255,255,.55)" text-anchor="middle">FOTO DE EJEMPLO</text></svg>`;
    return "data:image/svg+xml;utf8," + encodeURIComponent(svg);
  }

  function seed() {
    const now = Date.now();
    return [
      { id: uid(), name: "Campera rompeviento bicolor", description: "Rompeviento liviana con cierre completo y puños elásticos. Calce oversize.", price: 48000, category: "Camperas", images: [ph("CAMPERA", "#111827", "#e10600")], sizes: { M: 2, L: 1, XL: 1 }, unique: false, active: true, created: now - 1 },
      { id: uid(), name: "Remera oversize negra", description: "Algodón peinado 24/1, caída ancha. Lisa, sin estampas de terceros.", price: 18000, category: "Remeras", images: [ph("REMERA", "#0f0f0f", "#3b3b3b")], sizes: { S: 4, M: 6, L: 5, XL: 2 }, unique: false, active: true, created: now - 2 },
      { id: uid(), name: "Jean cargo gris lavado", description: "Jean cargo con bolsillos laterales. Pieza única, no repone.", price: 39000, category: "Pantalones", images: [ph("JEAN CARGO", "#374151", "#9ca3af")], sizes: { "42": 1 }, unique: true, active: true, created: now - 3 },
      { id: uid(), name: "Buzo canguro rojo", description: "Frisa premium con capucha y bolsillo canguro.", price: 36000, category: "Buzos", images: [ph("BUZO", "#e10600", "#7f0400")], sizes: { M: 3, L: 3, XL: 0 }, unique: false, active: true, created: now - 4 },
      { id: uid(), name: "Conjunto deportivo azul", description: "Campera + pantalón. Pieza única.", price: 62000, category: "Conjuntos", images: [ph("CONJUNTO", "#1d4ed8", "#0b1e55")], sizes: { L: 1 }, unique: true, active: true, created: now - 5 },
      { id: uid(), name: "Gorra visera plana", description: "Visera plana, regulable. Talle único.", price: 14000, category: "Accesorios", images: [ph("GORRA", "#0f0f0f", "#e10600")], sizes: { "Único": 8 }, unique: false, active: true, created: now - 6 },
      { id: uid(), name: "Short mesh blanco", description: "Short deportivo de red, cintura elástica. Agotado por ahora.", price: 16000, category: "Pantalones", images: [ph("SHORT", "#e5e7eb", "#9ca3af")], sizes: { M: 0, L: 0 }, unique: false, active: true, created: now - 7 }
    ];
  }

  /* ---------- fila Supabase <-> objeto ---------- */
  const fromRow = (r) => ({
    id: r.id, name: r.name, description: r.description || "", price: r.price,
    category: r.category || "", images: r.images || [], sizes: r.sizes || {},
    unique: !!r.unique_piece, active: r.active !== false, created: new Date(r.created_at).getTime()
  });
  const toRow = (p) => ({
    name: p.name, description: p.description, price: p.price, category: p.category,
    images: p.images, sizes: p.sizes, unique_piece: !!p.unique, active: p.active !== false
  });

  /* ---------- imagen: achicar antes de guardar/subir ---------- */
  function resizeImage(file, max = 1000, quality = 0.82) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error("No se pudo procesar la imagen"))), "image/jpeg", quality);
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Imagen inválida")); };
      img.src = url;
    });
  }
  const blobToDataUrl = (b) => new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(b); });

  /* ============================================================
     API pública
     ============================================================ */
  // Mezcla lo guardado con los valores por defecto (también dentro del banner)
  const withDefaults = (s = {}) => ({ ...DEFAULT_SETTINGS, ...s, banner: { ...DEFAULT_SETTINGS.banner, ...(s.banner || {}) }, proof: { ...DEFAULT_SETTINGS.proof, ...(s.proof || {}) } });
  Object.defineProperty(window, "PILCHA_DEFAULT_BANNER", { value: DEFAULT_SETTINGS.banner });

  // Deja el número listo para wa.me (Argentina: 549 + área + número, sin 0 ni 15).
  // Acepta: 3425027112, 0342 15 502-7112, +54 9 342 502 7112, 5493425027112
  function normalizeWa(raw) {
    let d = String(raw || "").replace(/\D/g, "");
    if (d.startsWith("549")) return d;
    if (d.startsWith("54")) return "549" + d.slice(2);
    d = d.replace(/^0+/, "");
    d = d.replace(/^(\d{2,4})15(\d{6,8})$/, "$1$2"); // saca el 15 de celulares
    return d.length === 10 ? "549" + d : d;
  }

  const Store = {
    mode: hasSb ? "supabase" : "demo",
    normalizeWa,

    async getProducts({ includeInactive = false } = {}) {
      if (sb) {
        let q = sb.from("products").select("*").order("created_at", { ascending: false });
        if (!includeInactive) q = q.eq("active", true);
        const { data, error } = await q;
        if (error) throw error;
        return data.map(fromRow);
      }
      let list = read(LS_P, null);
      if (!list) { list = seed(); write(LS_P, list); }
      list = list.slice().sort((a, b) => b.created - a.created);
      return includeInactive ? list : list.filter((p) => p.active);
    },

    async saveProduct(p) {
      if (sb) {
        if (p.id) {
          const { error } = await sb.from("products").update(toRow(p)).eq("id", p.id);
          if (error) throw error;
          return p;
        }
        const { data, error } = await sb.from("products").insert(toRow(p)).select().single();
        if (error) throw error;
        return fromRow(data);
      }
      const list = read(LS_P, []);
      if (p.id) {
        const i = list.findIndex((x) => x.id === p.id);
        if (i >= 0) list[i] = { ...list[i], ...p };
      } else {
        p = { ...p, id: uid(), created: Date.now() };
        list.push(p);
      }
      write(LS_P, list);
      return p;
    },

    async deleteProduct(id) {
      if (sb) {
        const { error } = await sb.from("products").delete().eq("id", id);
        if (error) throw error;
        return;
      }
      write(LS_P, read(LS_P, []).filter((x) => x.id !== id));
    },

    async setStock(id, size, qty) {
      qty = Math.max(0, qty | 0);
      if (sb) {
        // Lee y escribe el jsonb completo (un solo administrador, sin concurrencia).
        const { data, error } = await sb.from("products").select("sizes").eq("id", id).single();
        if (error) throw error;
        const sizes = { ...data.sizes, [size]: qty };
        const { error: e2 } = await sb.from("products").update({ sizes }).eq("id", id);
        if (e2) throw e2;
        return sizes;
      }
      const list = read(LS_P, []);
      const p = list.find((x) => x.id === id);
      if (!p) return;
      p.sizes = { ...p.sizes, [size]: qty };
      write(LS_P, list);
      return p.sizes;
    },

    async getSettings() {
      if (sb) {
        const { data } = await sb.from("settings").select("data").eq("id", 1).maybeSingle();
        return withDefaults(data ? data.data : {});
      }
      return withDefaults(read(LS_S, {}));
    },

    async saveSettings(s) {
      if (sb) {
        const { error } = await sb.from("settings").upsert({ id: 1, data: s });
        if (error) throw error;
        return;
      }
      write(LS_S, s);
    },

    // Devuelve una URL (Supabase) o un data URL (demo)
    async uploadImage(file, max = 1000, quality = 0.82) {
      const blob = await resizeImage(file, max, quality);
      if (sb) {
        const path = `${uid()}.jpg`;
        const { error } = await sb.storage.from("products").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
        if (error) throw error;
        return sb.storage.from("products").getPublicUrl(path).data.publicUrl;
      }
      return blobToDataUrl(blob);
    },

    /* ---------- sesión del administrador ---------- */
    async isAdmin() {
      if (sb) { const { data } = await sb.auth.getSession(); return !!data.session; }
      return localStorage.getItem(LS_AUTH) === "1";
    },
    async login(email, password) {
      if (sb) {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw new Error("Email o contraseña incorrectos");
        return;
      }
      localStorage.setItem(LS_AUTH, "1"); // demo: sin contraseña
    },
    async logout() {
      if (sb) { await sb.auth.signOut(); return; }
      localStorage.removeItem(LS_AUTH);
    },

    resetDemo() {
      localStorage.removeItem(LS_P);
      localStorage.removeItem(LS_S);
    }
  };

  window.Store = Store;
})();
