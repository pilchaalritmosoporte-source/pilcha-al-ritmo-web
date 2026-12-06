/* Tienda pública: catálogo, carrito y pedido por WhatsApp */
(function () {
  const $ = (s) => document.querySelector(s);
  const money = (n) => "$" + Number(n).toLocaleString("es-AR");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SIZE_ORDER = ["XS", "S", "M", "L", "XL", "XXL", "Único"];
  const sizeSort = (a, b) => {
    const ia = SIZE_ORDER.indexOf(a), ib = SIZE_ORDER.indexOf(b);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return Number(a) - Number(b) || String(a).localeCompare(b);
  };

  const state = { products: [], settings: {}, cat: "Todo", size: "Todos", cart: [], current: null, pickedSize: null };
  const CART_KEY = "pilcha_cart";
  const FORM_KEY = "pilcha_form";

  const totalStock = (p) => Object.values(p.sizes).reduce((a, b) => a + b, 0);
  const find = (id) => state.products.find((p) => p.id === id);

  /* ---------- toast ---------- */
  let tt;
  function toast(msg, err) {
    const t = $("#toast");
    t.textContent = msg; t.className = "toast show" + (err ? " err" : "");
    clearTimeout(tt); tt = setTimeout(() => (t.className = "toast"), 2600);
  }

  /* ---------- hojas ---------- */
  const ov = $("#ov");
  function openSheet(el) { closeSheets(); ov.classList.add("open"); el.classList.add("open"); document.body.style.overflow = "hidden"; }
  function closeSheets() { ov.classList.remove("open"); document.querySelectorAll(".sheet").forEach((s) => s.classList.remove("open")); document.body.style.overflow = ""; }
  ov.addEventListener("click", closeSheets);
  document.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", closeSheets));
  document.addEventListener("keydown", (e) => e.key === "Escape" && closeSheets());

  /* ---------- carrito (persistente) ---------- */
  function loadCart() { try { state.cart = JSON.parse(localStorage.getItem(CART_KEY)) || []; } catch { state.cart = []; } }
  function saveCart() { localStorage.setItem(CART_KEY, JSON.stringify(state.cart)); updateCartUI(); }

  // Descarta o ajusta lo que ya no está disponible
  function reconcileCart() {
    state.cart = state.cart.map((l) => {
      const p = find(l.id); if (!p) return null;
      const max = p.sizes[l.size] || 0;
      return max > 0 ? { ...l, qty: Math.min(l.qty, max) } : null;
    }).filter(Boolean);
  }
  const cartCount = () => state.cart.reduce((a, l) => a + l.qty, 0);
  const subtotal = () => state.cart.reduce((a, l) => a + (find(l.id)?.price || 0) * l.qty, 0);

  function updateCartUI() {
    const n = cartCount();
    const badge = $("#cartCount");
    badge.textContent = n; badge.classList.toggle("hidden", n === 0);
    $("#fab").classList.toggle("show", n > 0);
    $("#fabLabel").textContent = `Ver mi pedido (${n})`;
    $("#fabTotal").textContent = money(subtotal());
  }

  function addToCart(id, size) {
    const p = find(id); const max = p.sizes[size] || 0;
    const ex = state.cart.find((l) => l.id === id && l.size === size);
    if (ex) {
      if (ex.qty >= max) { toast(max === 1 ? "Es la última unidad, ya está en tu pedido" : `Solo quedan ${max} en talle ${size}`, true); return false; }
      ex.qty++;
    } else state.cart.push({ id, size, qty: 1 });
    saveCart();
    return true;
  }

  /* ---------- catálogo ---------- */
  function renderFilters() {
    const cats = ["Todo", ...new Set(state.products.map((p) => p.category).filter(Boolean))];
    $("#catChips").innerHTML = cats.map((c) => `<button class="chip ${c === state.cat ? "on" : ""}" data-cat="${esc(c)}">${esc(c)}</button>`).join("");
    const sizes = new Set();
    state.products.forEach((p) => Object.entries(p.sizes).forEach(([s, q]) => q > 0 && sizes.add(s)));
    const list = ["Todos", ...[...sizes].sort(sizeSort)];
    $("#sizeChips").innerHTML = list.map((s) => `<button class="chip ${s === state.size ? "on" : ""}" data-size="${esc(s)}">${esc(s)}</button>`).join("");
    const af = [];
    if (state.cat !== "Todo") af.push(`<button class="af-chip" data-af="cat" aria-label="Quitar filtro ${esc(state.cat)}">${esc(state.cat)} <span aria-hidden="true">✕</span></button>`);
    if (state.size !== "Todos") af.push(`<button class="af-chip" data-af="size" aria-label="Quitar filtro talle ${esc(state.size)}">Talle ${esc(state.size)} <span aria-hidden="true">✕</span></button>`);
    if (af.length > 1) af.push(`<button class="af-clear" data-af="all">Ver todo</button>`);
    $("#activeFilters").innerHTML = af.join("");
    $("#activeFilters").classList.toggle("hidden", !af.length);
    $("#menuDot").classList.toggle("hidden", !af.length);
  }

  function renderGrid() {
    let list = state.products.filter((p) => state.cat === "Todo" || p.category === state.cat);
    if (state.size !== "Todos") list = list.filter((p) => (p.sizes[state.size] || 0) > 0);
    // Con stock primero, agotados al final
    list.sort((a, b) => (totalStock(b) > 0) - (totalStock(a) > 0));
    if (!list.length) { $("#grid").innerHTML = `<div class="empty">No hay prendas con ese filtro todavía.<br>Escribinos por WhatsApp y te avisamos cuando entre.</div>`; return; }
    $("#grid").innerHTML = list.map((p) => {
      const stock = totalStock(p), sold = stock === 0;
      const tags = [];
      if (sold) tags.push(`<span class="tag grey">Agotado</span>`);
      else if (p.unique) tags.push(`<span class="tag red">Pieza única</span>`);
      else if (stock <= 2) tags.push(`<span class="tag red">Últimas unidades</span>`);
      return `<button class="card ${sold ? "soldout" : ""}" data-id="${p.id}">
        <div class="ph"><img src="${esc(p.images[0] || "")}" alt="${esc(p.name)}" loading="lazy"><div class="tags">${tags.join("")}</div></div>
        <div class="info"><div class="name">${esc(p.name)}</div><div class="price">${money(p.price)}</div></div>
      </button>`;
    }).join("");
  }

  /* ---------- producto ---------- */
  function openProduct(id) {
    const p = find(id); if (!p) return;
    state.current = p; state.pickedSize = null;
    const sizes = Object.keys(p.sizes).sort(sizeSort);
    const soldAll = totalStock(p) === 0;
    const total = totalStock(p);
    const low = !soldAll && total <= 3;
    const IC = {
      truck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h11v10H3zM14 9h4l3 3v4h-7"/><circle cx="7" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/></svg>',
      pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s7-5.2 7-11a7 7 0 0 0-14 0c0 5.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
      card: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="6" width="18" height="12" rx="2"/><path d="M3 10h18M7 15h3"/></svg>'
    };
    const badge = soldAll ? "" : low ? `<span class="p-chip low pa" style="--d:0"><span class="p-dot"></span>${p.unique ? "Pieza única · " : ""}Últimas unidades</span>`
      : p.unique ? `<span class="p-chip low pa" style="--d:0"><span class="p-dot"></span>Pieza única</span>`
      : `<span class="p-chip ok pa" style="--d:0"><span class="p-dot"></span>En stock · quedan ${total}</span>`;
    const tick = "Envíos a todo el país ✦ Santa Fe por Uber ✦ Transferencia · Efectivo en Santa Fe ✦ Confirmás por WhatsApp ✦ ";
    const waNum = Store.normalizeWa(state.settings.whatsapp);
    const waAsk = `https://wa.me/${waNum}?text=${encodeURIComponent("Hola! Una consulta sobre " + p.name + " (" + money(p.price) + ")")}`;
    $("#productBody").innerHTML = `
      <div class="gallery" id="gallery">${p.images.map((u) => `<img src="${esc(u)}" alt="${esc(p.name)}">`).join("")}</div>
      ${p.images.length > 1 ? `<div class="g-dots" id="gDots" aria-hidden="true">${p.images.map((_, i) => `<i class="${i === 0 ? "on" : ""}"></i>`).join("")}</div>` : ""}
      ${badge}
      <h2 class="p-title pa" style="--d:1">${esc(p.name)}</h2>
      <div class="p-price pa" style="--d:2">${money(p.price)}</div>
      <div class="p-tick pa" style="--d:2" aria-hidden="true"><div class="p-tick-run"><span>${tick}</span><span>${tick}</span><span>${tick}</span><span>${tick}</span></div></div>
      ${p.description ? `<p class="p-desc pa" style="--d:3">${esc(p.description)}</p>` : ""}
      <div class="sizes-label pa" style="--d:4"><span>Talle</span></div>
      <div class="sizes pa" style="--d:4" id="sizes">
        ${sizes.map((s) => { const q = p.sizes[s]; return `<button class="size ${q <= 0 ? "out" : ""}" data-s="${esc(s)}">${esc(s)}${q === 1 ? "<small>última</small>" : q > 1 && q <= 3 ? `<small>quedan ${q}</small>` : ""}</button>`; }).join("")}
      </div>
      <a class="p-ask pa" style="--d:5" href="${esc(waAsk)}" target="_blank" rel="noopener">¿Dudas con el talle? <b>Preguntanos por WhatsApp →</b></a>
      <div class="trust">
        <div class="tr pa" style="--d:5"><span class="ti">${IC.truck}</span><span><b>Envíos a todo el país</b><small>Te avisamos por WhatsApp cuando sale</small></span></div>
        <div class="tr pa" style="--d:6"><span class="ti">${IC.pin}</span><span><b>Santa Fe por Uber</b><small>Coordinamos la entrega con vos</small></span></div>
        <div class="tr pa" style="--d:7"><span class="ti">${IC.card}</span><span><b>Transferencia o efectivo</b><small>Efectivo solo en Santa Fe</small></span></div>
      </div>`;
    const btn = $("#addBtn");
    btn.disabled = true; btn.classList.remove("ready"); btn.textContent = soldAll ? "Agotado" : "Elegí un talle";
    const micro = $("#addMicro"); if (micro) micro.hidden = soldAll;
    const gal = $("#gallery"), dots = document.querySelectorAll("#gDots i");
    if (dots.length) gal.addEventListener("scroll", () => {
      const imgs = gal.children; let best = 0, bd = 1e9; const mid = gal.scrollLeft + gal.clientWidth / 2;
      for (let i = 0; i < imgs.length; i++) { const d = Math.abs(imgs[i].offsetLeft + imgs[i].offsetWidth / 2 - mid); if (d < bd) { bd = d; best = i; } }
      dots.forEach((x, i) => x.classList.toggle("on", i === best));
    }, { passive: true });
    openSheet($("#productSheet"));
    $("#productBody").scrollTop = 0;
  }

  document.addEventListener("click", (e) => {
    const s = e.target.closest(".size"); if (!s || s.classList.contains("out")) return;
    document.querySelectorAll("#sizes .size").forEach((x) => x.classList.remove("on"));
    s.classList.add("on");
    state.pickedSize = s.dataset.s;
    const btn = $("#addBtn"); btn.disabled = false; btn.textContent = `Agregar al pedido · ${money(state.current.price)}`;
    btn.classList.remove("ready"); void btn.offsetWidth; btn.classList.add("ready");
  });

  $("#addBtn").addEventListener("click", () => {
    if (!state.current || !state.pickedSize) return;
    if (addToCart(state.current.id, state.pickedSize)) {
      closeSheets();
      toast("Agregado a tu pedido");
    }
  });

  /* ---------- carrito UI ---------- */
  // El envío no tiene precio fijo: se lo decimos a cada cliente por WhatsApp
  function shippingFor(zone) {
    return { cost: 0, text: "Te lo decimos por WhatsApp", known: false };
  }

  const form = () => { try { const o = JSON.parse(localStorage.getItem(FORM_KEY)) || {}; delete o.fDni; return o; } catch { return {}; } };

  const fld = (id, label, f, ph, extra = "") => `<div class="field"><label for="${id}">${label}</label><input id="${id}" ${extra} value="${esc(f[id] || "")}" placeholder="${esc(ph)}"></div>`;
  const TXT = ["fName", "fPhone", "fStreet", "fBarrio", "fRef", "fDni", "fStreet2", "fLoc", "fProv", "fCp", "fMail"];
  const REQ = (zone) => zone === "santafe" ? ["fName", "fPhone", "fStreet", "fBarrio"] : ["fName", "fPhone", "fDni", "fStreet2", "fLoc", "fProv", "fCp"];
  const REQ_MSG = { fName: "tu nombre", fPhone: "tu teléfono", fStreet: "tu calle y número", fBarrio: "tu barrio", fDni: "tu DNI", fStreet2: "tu calle y número", fLoc: "tu localidad", fProv: "tu provincia", fCp: "tu código postal" };

  function renderCart() {
    reconcileCart(); saveCart();
    const body = $("#cartBody"), foot = $("#cartFoot");
    if (!state.cart.length) {
      body.innerHTML = `<div class="cart-empty">Todavía no agregaste nada.<br>Elegí una prenda del catálogo.</div>`;
      foot.innerHTML = `<button class="btn btn-primary btn-block" data-close-go>Seguir mirando</button>`;
      foot.querySelector("[data-close-go]").onclick = closeSheets;
      return;
    }
    const f = { ...form(), fDni: state.dni || "" }; if (f.fName === undefined) f.fName = f.name || "";
    const zone = f.zone || "santafe";
    body.innerHTML = `
      <div class="stp" id="stp" aria-hidden="true"><span id="st1" class="on"><i>1</i>Pedido</span><u></u><span id="st2"><i>2</i>Datos</span><u></u><span id="st3"><i>3</i>Envío y pago</span></div>
      <section class="cs"><div class="step-title"><b>1</b>Tu pedido<em>${state.cart.reduce((a, l) => a + l.qty, 0)} ${state.cart.reduce((a, l) => a + l.qty, 0) === 1 ? "prenda" : "prendas"}</em></div>
      ${state.cart.map((l, i) => { const p = find(l.id); const max = p.sizes[l.size];
        return `<div class="line-item">
          <img src="${esc(p.images[0] || "")}" alt="">
          <div><div class="t">${esc(p.name)}</div><div class="s">Talle ${esc(l.size)}</div>
            <div class="stepper"><button data-dec="${i}" aria-label="Menos">−</button><span>${l.qty}</span><button data-inc="${i}" ${l.qty >= max ? "disabled" : ""} aria-label="Más">+</button></div></div>
          <div class="p">${money(p.price * l.qty)}<button class="rm" data-rm="${i}">Quitar</button></div>
        </div>`; }).join("")}
      </section>
      <section class="cs"><div class="step-title"><b>2</b>Tus datos</div>
      <div class="field"><label for="fName">Nombre y apellido</label><input id="fName" autocomplete="name" value="${esc(f.fName || "")}" placeholder="Ej: Sofía Pérez"></div>
      ${fld("fPhone", "WhatsApp / teléfono", f, "Ej: 342 1234567", 'type="tel" inputmode="tel" autocomplete="tel"')}
      </section>
      <section class="cs"><div class="step-title"><b>3</b>Envío y pago</div>
      <div class="field"><label id="fZoneL">¿Dónde lo recibís?</label>
        <select id="fZone" class="vh" aria-hidden="true" tabindex="-1"><option value="santafe" ${zone === "santafe" ? "selected" : ""}>Santa Fe (envío por Uber)</option><option value="otra" ${zone === "otra" ? "selected" : ""}>Otra provincia</option></select>
        <div class="seg" role="group" aria-labelledby="fZoneL" data-for="fZone"><button type="button" data-v="santafe">Santa Fe<small>Uber</small></button><button type="button" data-v="otra">Otra provincia<small>Envío</small></button></div></div>
      <div id="gSf">
        <div class="zone-tip">Con tu dirección vemos si te lo mandamos por Uber, cadete o si lo retirás.</div>
        ${fld("fStreet", "Calle y número", f, "Ej: San Martín 1234", 'autocomplete="address-line1"')}
        ${fld("fBarrio", "Barrio", f, "Ej: Candioti")}
        ${fld("fRef", "Piso, depto o referencias (opcional)", f, "Ej: Depto 2B, portón negro")}
      </div>
      <div id="gOt">
        <div class="zone-tip">Enviamos por Correo Argentino. El precio del envío te lo pasamos por WhatsApp.</div>
        ${fld("fDni", "DNI", f, "Sin puntos", 'inputmode="numeric"')}
        ${fld("fStreet2", "Calle y número", f, "Ej: Belgrano 456", 'autocomplete="address-line1"')}
        ${fld("fLoc", "Localidad", f, "Ej: Villa Carlos Paz")}
        ${fld("fProv", "Provincia", f, "Ej: Córdoba", 'autocomplete="address-level1"')}
        ${fld("fCp", "Código postal", f, "Ej: 5152", 'inputmode="numeric" autocomplete="postal-code"')}
        ${fld("fMail", "Email (opcional)", f, "Para el seguimiento del envío", 'type="email" inputmode="email" autocomplete="email"')}
        <div class="field"><label id="fDelL">¿Cómo lo recibís?</label>
          <select id="fDeliv" class="vh" aria-hidden="true" tabindex="-1">${["A domicilio", "En sucursal de Correo Argentino"].map((o) => `<option ${f.deliv === o ? "selected" : ""}>${o}</option>`).join("")}</select>
          <div class="seg" role="group" aria-labelledby="fDelL" data-for="fDeliv"><button type="button" data-v="A domicilio">A domicilio</button><button type="button" data-v="En sucursal de Correo Argentino">En sucursal<small>Correo Argentino</small></button></div></div>
      </div>
      <div class="field"><label id="fPayL">¿Cómo pagás?</label>
        <select id="fPay" class="vh" aria-hidden="true" tabindex="-1">${["Transferencia", "Efectivo"].map((o) => `<option ${f.pay === o ? "selected" : ""}>${o}</option>`).join("")}</select>
        <div class="seg" role="group" aria-labelledby="fPayL" data-for="fPay"><button type="button" data-v="Transferencia">Transferencia</button><button type="button" data-v="Efectivo">Efectivo</button></div>
        <span class="hint" id="payHint"></span><div id="payBox"></div></div>
      <div class="field"><label for="fNote">Aclaraciones (opcional)</label><textarea id="fNote" placeholder="Ej: cambio de talle, horario de entrega...">${esc(f.note || "")}</textarea></div>
      </section>
      <div class="totals" id="totals"></div>`;
    foot.innerHTML = `<div class="foot-total" id="footTotal"></div><button class="btn btn-wa btn-block" id="sendWa">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M17.5 14.4c-.3-.1-1.7-.8-2-.9-.3-.1-.5-.1-.7.1-.2.3-.8.9-.9 1.1-.2.2-.3.2-.6.1-1.7-.8-2.8-1.5-3.9-3.4-.3-.5.3-.5.8-1.5.1-.2 0-.4 0-.5-.1-.1-.7-1.6-.9-2.2-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.5s1.1 2.9 1.2 3.1c.1.2 2.1 3.2 5.1 4.5 1.9.8 2.6.9 3.6.7.6-.1 1.7-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.2-.3-.3-.6-.4zM12 2a10 10 0 0 0-8.6 15L2 22l5.2-1.4A10 10 0 1 0 12 2z"/></svg>
      <span id="sendWaTxt">Enviar pedido por WhatsApp</span></button>
      <div class="add-micro">No pagás nada ahora · Confirmás todo por WhatsApp</div>`;
    syncForm(); wireCart();
    if (state.bump != null) { const sp = body.querySelectorAll(".stepper span")[state.bump]; if (sp) sp.classList.add("bump"); state.bump = null; }
  }

  function syncForm() {
    const zone = $("#fZone").value;
    // otra provincia: solo transferencia
    if (zone !== "santafe" && $("#fPay").value !== "Transferencia") { $("#fPay").value = "Transferencia"; saveForm(); }
    const onlyTr = zone !== "santafe";
    document.querySelectorAll('.seg[data-for="fPay"] button').forEach((b) => { const off = onlyTr && b.dataset.v !== "Transferencia"; b.disabled = off; b.classList.toggle("off", off); });
    const pay = $("#fPay").value;
    $("#gSf").hidden = zone !== "santafe"; $("#gOt").hidden = zone === "santafe";
    const hints = { Transferencia: "Te pasamos el alias por WhatsApp.", Efectivo: "Pagás al recibir." };
    $("#payHint").textContent = pay === "Transferencia" ? (onlyTr ? "Para envíos a otras provincias el pago es solo por transferencia." : "") : hints[pay];
    const raw = (state.settings.transferInfo || "").trim();
    const m = raw.match(/^alias\s*[:\-]?\s*([\w.\-]{4,})\s*$/i);
    const alias = m ? m[1] : /^[\w.\-]{4,}$/.test(raw) ? raw : "";
    const extra = raw && !alias ? raw : ""; // texto libre viejo: se muestra, pero sin botón de copiar
    $("#payBox").innerHTML = pay === "Transferencia" ? `<div class="alias">
        <div class="alias-l">Alias para transferir</div>
        ${alias ? `<div class="alias-row"><b id="aliasTxt">${esc(alias)}</b><button type="button" id="copyAlias">Copiar</button></div>` : `<div class="alias-row"><b>${extra ? esc(extra) : "Te lo pasamos por WhatsApp"}</b></div>`}
        <div class="alias-s"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.5l-8.5 8.5a5.5 5.5 0 0 1-8-8l9-9a3.7 3.7 0 0 1 5.2 5.2l-9 9a1.8 1.8 0 0 1-2.6-2.6l8.3-8.3"/></svg>Primero mandá tu pedido por WhatsApp. Te confirmamos stock y el total con envío, y <b>recién ahí transferís</b>. Después mandanos el <b>comprobante</b> por el mismo chat.</div>
      </div>` : "";
    const sh = shippingFor(zone), sub = subtotal();
    const total = sub + (sh.known ? sh.cost : 0);
    $("#totals").innerHTML = `
      <div class="row"><span>Subtotal</span><span>${money(sub)}</span></div>
      <div class="row"><span>Envío</span><span>${sh.text}</span></div>
      <div class="row total"><span>Total${sh.known ? "" : " (+ envío)"}</span><span id="totalNum">${money(total)}</span></div>`;
    $("#footTotal").innerHTML = `<span>Total${sh.known ? "" : " (+ envío)"}</span><b id="footNum">${money(total)}</b>`;
    document.querySelectorAll(".seg").forEach((g) => { const v = $("#" + g.dataset.for).value; g.querySelectorAll("button").forEach((b) => { const on = b.dataset.v === v; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); }); });
    const d2 = !!$("#fName").value.trim(), d3 = REQ(zone).slice(2).every((id) => $("#" + id).value.trim());
    $("#st2").classList.toggle("on", d2); $("#st3").classList.toggle("on", d3);
    $("#stp").style.setProperty("--p", ((d2 + d3) / 2 * 100) + "%"); $("#st2").classList.toggle("done", d2); $("#st3").classList.toggle("done", d3);
    tweenTotal(total);
    // botón: se "enciende" cuando los datos están completos
    const ok = REQ(zone).every((id) => $("#" + id).value.trim()) && !(pay === "Efectivo" && zone !== "santafe");
    const wa = $("#sendWa"), was = wa.classList.contains("ready");
    wa.classList.toggle("ready", !!ok); wa.classList.toggle("incomplete", !ok);
    $("#sendWaTxt").textContent = ok ? "Enviar pedido por WhatsApp" : "Completá tus datos para enviar";
    if (ok && !was) { wa.classList.remove("pop"); void wa.offsetWidth; wa.classList.add("pop"); }
  }

  const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function tweenTotal(to) {
    const els = [$("#totalNum"), $("#footNum")].filter(Boolean); const from = state.lastTotal;
    state.lastTotal = to;
    if (!els.length || from == null || from === to || reduceMotion()) return;
    const t0 = performance.now(), dur = 380;
    els.forEach((el) => el.classList.add("tick"));
    const step = (t) => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); els.forEach((el) => (el.textContent = money(Math.round(from + (to - from) * e)))); if (k < 1) requestAnimationFrame(step); else els.forEach((el) => el.classList.remove("tick")); };
    requestAnimationFrame(step);
  }

  function saveForm() {
    const o = { zone: $("#fZone").value, pay: $("#fPay").value, deliv: $("#fDeliv").value, note: $("#fNote").value };
    TXT.forEach((id) => { if (id !== "fDni") o[id] = $("#" + id).value; });
    state.dni = $("#fDni").value; // el DNI solo vive en memoria, no se guarda en el navegador
    localStorage.setItem(FORM_KEY, JSON.stringify(o));
  }

  function wireCart() {
    const body = $("#cartBody");
    const removeLine = (i) => {
      const line = state.cart[i], row = body.querySelectorAll(".line-item")[i];
      const done = () => { const k = state.cart.indexOf(line); if (k >= 0) state.cart.splice(k, 1); renderCart(); };
      if (!row || reduceMotion()) { done(); return; }
      if (row.classList.contains("leaving")) return;
      row.classList.add("leaving"); setTimeout(done, 240);
    };
    body.querySelectorAll("[data-inc]").forEach((b) => (b.onclick = () => { state.cart[b.dataset.inc].qty++; state.bump = +b.dataset.inc; renderCart(); }));
    body.querySelectorAll("[data-dec]").forEach((b) => (b.onclick = () => { const i = +b.dataset.dec, l = state.cart[i]; if (l.qty <= 1) removeLine(i); else { l.qty--; state.bump = i; renderCart(); } }));
    body.querySelectorAll("[data-rm]").forEach((b) => (b.onclick = () => { removeLine(+b.dataset.rm); }));
    [...TXT, "fZone", "fPay", "fDeliv", "fNote"].map((id) => "#" + id).forEach((s) => $(s).addEventListener("input", () => { saveForm(); syncForm(); }));
    body.querySelectorAll(".seg button").forEach((b) => (b.onclick = () => { const sel = $("#" + b.parentElement.dataset.for); sel.value = b.dataset.v; sel.dispatchEvent(new Event("input")); }));
    $("#sendWa").onclick = sendWhatsApp;
    body.onclick = (e) => {
      const c = e.target.closest("#copyAlias"); if (!c) return;
      const t = $("#aliasTxt").textContent;
      const ok = () => { c.textContent = "¡Copiado!"; c.classList.add("done"); setTimeout(() => { c.textContent = "Copiar"; c.classList.remove("done"); }, 1800); };
      const manual = () => { const r = document.createRange(); r.selectNodeContents($("#aliasTxt")); const se = getSelection(); se.removeAllRanges(); se.addRange(r); let done = false; try { done = document.execCommand("copy"); } catch (_) {} if (done) ok(); else { c.textContent = "Copiá a mano"; setTimeout(() => (c.textContent = "Copiar"), 2500); } };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, manual); else manual();
    };
  }

  function sendWhatsApp() {
    const v = (id) => $("#" + id).value.trim();
    const name = v("fName"), zone = $("#fZone").value, pay = $("#fPay").value, note = v("fNote");
    const miss = REQ(zone).find((id) => !v(id));
    if (miss) { toast("Poné " + REQ_MSG[miss] + " para armar el pedido", true); $("#" + miss).focus(); return; }
    if (pay === "Efectivo" && zone !== "santafe") { toast("El pago en efectivo es solo para Santa Fe", true); return; }

    const sh = shippingFor(zone), sub = subtotal();
    const lines = state.cart.map((l) => { const p = find(l.id); return `• ${p.name} – Talle ${l.size} x${l.qty} – ${money(p.price * l.qty)}`; });
    const total = sub + (sh.known ? sh.cost : 0);
    const msg = [
      "¡Hola! Quiero hacer este pedido 🛍️", "",
      ...lines, "",
      `Subtotal: ${money(sub)}`,
      "Envío: a confirmar por WhatsApp",
      `TOTAL: ${money(total)}${sh.known ? "" : " + envío"}`, "",
      ...(zone === "santafe" ? [
        "DATOS DEL CLIENTE (Santa Fe)",
        `Nombre: ${name}`,
        `Teléfono: ${v("fPhone")}`,
        `Dirección: ${v("fStreet")}`,
        `Barrio: ${v("fBarrio")}`,
        v("fRef") ? `Referencias: ${v("fRef")}` : null
      ] : [
        "DATOS PARA ENVÍO POR CORREO ARGENTINO",
        `Nombre y apellido: ${name}`,
        `DNI: ${v("fDni")}`,
        `Teléfono: ${v("fPhone")}`,
        v("fMail") ? `Email: ${v("fMail")}` : null,
        `Dirección: ${v("fStreet2")}`,
        `Localidad: ${v("fLoc")}`,
        `Provincia: ${v("fProv")}`,
        `Código postal: ${v("fCp")}`,
        `Entrega: ${$("#fDeliv").value}`
      ]),
      "",
      `Pago: ${pay}`,
      pay === "Transferencia" ? "Te mando el comprobante de la transferencia por acá 📎" : null,
      note ? `Aclaraciones: ${note}` : null, "",
      "¿Me confirmás disponibilidad? ¡Gracias!"
    ].filter((x) => x !== null).join("\n");

    const num = Store.normalizeWa(state.settings.whatsapp);
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
  }

  /* ---------- textos legales ---------- */
  function legalDocs() {
    const st = state.settings, wa = `https://wa.me/${Store.normalizeWa(st.whatsapp)}`;
    const owner = [st.legalName, st.cuit ? "CUIT " + st.cuit : ""].filter(Boolean).join(" · ");
    return {
      como: ["Cómo comprar", `<ol><li>Elegí la prenda y el talle y tocá <b>Agregar al pedido</b>.</li><li>Abrí el carrito, completá tus datos y elegí cómo recibirlo y pagarlo.</li><li>Tocá <b>Enviar pedido por WhatsApp</b>: se arma el mensaje con todo tu pedido.</li><li>Te confirmamos disponibilidad y el costo del envío por WhatsApp.</li><li>Si pagás por transferencia, mandanos el comprobante por el mismo chat. Preparamos y despachamos tu pedido.</li></ol><p>No hace falta registrarte ni crear una cuenta.</p>`],
      envios: ["Envíos y pagos", `<h3>Envíos</h3><ul><li><b>Santa Fe:</b> con tu dirección vemos la mejor opción (Uber, cadete o retiro) y te avisamos el costo por WhatsApp.</li><li><b>Resto del país:</b> enviamos por Correo Argentino, a domicilio o a sucursal. Necesitamos tus datos completos (DNI, dirección, código postal). El costo te lo informamos por WhatsApp antes de despachar.</li><li>Cuando tu pedido sale, te avisamos por WhatsApp.</li></ul><h3>Formas de pago</h3><ul><li><b>Transferencia bancaria:</b> a todo el país. Enviá el comprobante por WhatsApp para confirmar tu pedido.</li><li><b>Efectivo:</b> solo en Santa Fe, al recibir.</li></ul><p>Los pedidos se despachan una vez confirmado el pago. Los precios pueden cambiar sin previo aviso; el precio vigente es el de tu pedido confirmado.</p>`],
      cambios: ["Cambios y devoluciones", `<ul><li><b>Cambios de talle:</b> escribinos por <a href="${wa}" target="_blank" rel="noopener">WhatsApp</a> dentro de los 10 días de recibida la prenda. Tiene que estar sin uso, con etiquetas y en perfecto estado. Sujeto a disponibilidad de stock.</li><li><b>Prenda con falla:</b> si llegó con un defecto, la cambiamos o devolvemos tu dinero. Mandanos fotos por WhatsApp.</li><li><b>Piezas únicas:</b> al venderse no se reponen; el cambio depende de que haya otro talle o prenda disponible.</li><li>El costo del envío del cambio por talle lo cubre quien lo solicita, salvo falla de la prenda o error nuestro.</li></ul><p>Podés ejercer además el derecho de arrepentimiento (ver <b>Botón de arrepentimiento</b>).</p>`],
      terminos: ["Términos y condiciones", `<p>Al realizar un pedido en este sitio aceptás estos términos.</p><h3>1. El sitio</h3><p>Pilcha al Ritmo es un catálogo online de indumentaria. Los pedidos se confirman y concretan por WhatsApp.</p><h3>2. Pedidos y stock</h3><p>Enviar un pedido no implica compra confirmada: se confirma cuando verificamos disponibilidad y acordamos envío y pago. Si una prenda se agotó, te avisamos y te ofrecemos alternativas o la devolución de lo abonado.</p><h3>3. Precios</h3><p>Los precios son en pesos argentinos. El costo de envío se informa aparte antes de concretar la compra.</p><h3>4. Imágenes</h3><p>Las fotos son ilustrativas; los colores pueden variar levemente según la pantalla.</p><h3>5. Derechos del consumidor</h3><p>Rige la Ley 24.240 de Defensa del Consumidor. Tenés derecho a arrepentirte de tu compra dentro de los 10 días corridos de recibida, conforme al art. 34 de dicha ley.</p><h3>6. Jurisdicción</h3><p>Ante cualquier controversia, los consumidores podrán acudir a los tribunales ordinarios de su domicilio real.</p>${owner ? `<p><b>Titular:</b> ${esc(owner)}</p>` : ""}`],
      privacidad: ["Política de privacidad", `<p>Cuidamos tus datos personales conforme a la Ley 25.326 de Protección de Datos Personales.</p><h3>Qué datos pedimos</h3><p>Nombre, teléfono, dirección y, para envíos a otras provincias, DNI y código postal. Solo los usamos para preparar, enviar y coordinar tu pedido.</p><h3>Cómo se usan</h3><ul><li>Se envían a nuestro WhatsApp cuando mandás el pedido.</li><li>En tu dispositivo guardamos lo que escribís en el formulario para que no tengas que repetirlo. No se envía a ningún servidor.</li><li>No vendemos ni cedemos tus datos a terceros, salvo lo necesario para el envío (por ejemplo, el correo).</li></ul><h3>Tus derechos</h3><p>Podés pedir acceso, rectificación o supresión de tus datos escribiéndonos por <a href="${wa}" target="_blank" rel="noopener">WhatsApp</a>. La Agencia de Acceso a la Información Pública (AAIP), en su carácter de órgano de control de la Ley 25.326, tiene la atribución de atender las denuncias y reclamos que se interpongan en relación al incumplimiento de las normas sobre protección de datos personales.</p>`],
      arrepentimiento: ["Botón de arrepentimiento", `<p>Si compraste a distancia, podés arrepentirte dentro de los <b>10 días corridos</b> desde que recibiste la prenda, sin costo ni necesidad de dar motivos (Ley 24.240, art. 34 y Res. 424/2020).</p><p>La prenda debe estar sin uso, con etiquetas y en su estado original. Te devolvemos el dinero por el mismo medio de pago.</p><a class="btn btn-wa btn-block" href="${wa}?text=${encodeURIComponent("Hola! Quiero ejercer mi derecho de arrepentimiento. Nombre: \nPedido: ")}" target="_blank" rel="noopener">Quiero arrepentirme de mi compra</a>`]
    };
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-legal]"); if (!b) return;
    const d = legalDocs()[b.dataset.legal]; if (!d) return;
    $("#legalTitle").textContent = d[0]; $("#legalBody").innerHTML = d[1]; $("#legalBody").scrollTop = 0;
    openSheet($("#legalSheet"));
  });

  /* ---------- eventos globales ---------- */
  $("#openCart").addEventListener("click", () => { renderCart(); openSheet($("#cartSheet")); });
  $("#fab").addEventListener("click", () => { renderCart(); openSheet($("#cartSheet")); });
  $("#grid").addEventListener("click", (e) => { const c = e.target.closest(".card"); if (c) openProduct(c.dataset.id); });
  // Filtros dentro del menú de las 3 rayitas: al elegir, se cierra y baja al catálogo
  function applyFilter() {
    renderFilters(); renderGrid(); closeSheets();
    $("#catalogo").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  $("#catChips").addEventListener("click", (e) => { const b = e.target.closest("[data-cat]"); if (!b) return; state.cat = b.dataset.cat; applyFilter(); });
  $("#sizeChips").addEventListener("click", (e) => { const b = e.target.closest("[data-size]"); if (!b) return; state.size = b.dataset.size; applyFilter(); });
  $("#openMenu").addEventListener("click", () => openSheet($("#menuDrawer")));
  $("#activeFilters").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.af === "cat") state.cat = "Todo";
    else if (b.dataset.af === "size") state.size = "Todos";
    else { state.cat = "Todo"; state.size = "Todos"; }
    renderFilters(); renderGrid();
  });

  /* ---------- banner principal (se edita desde el panel) ---------- */
  function applyBanner(b) {
    if (!b) return;
    const t1 = (b.title1 || "").trim(), t2 = (b.title2 || "").trim();
    $("#heroTitle").innerHTML = `${esc(t1)}${t2 ? `<em>${esc(t2)}</em>` : ""}`;
    $("#heroTitle").classList.toggle("hidden", !t1 && !t2);
    $("#heroText").textContent = (b.text || "").trim();
    $("#heroText").classList.toggle("hidden", !(b.text || "").trim());
    $("#heroBtn").textContent = (b.button || "").trim();
    $("#heroBtn").classList.toggle("hidden", !(b.button || "").trim());
    // Las 3 cajitas: se cambia solo el texto, el ícono queda. Vacía = se oculta.
    const items = [...document.querySelectorAll("#heroTrust li")];
    let shown = 0;
    items.forEach((li, i) => {
      const txt = ((b.trust || [])[i] || "").trim();
      const node = [...li.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim()) || li.appendChild(document.createTextNode(""));
      node.textContent = " " + txt + " ";
      li.classList.toggle("hidden", !txt);
      if (txt) shown++;
    });
    const trust = $("#heroTrust");
    trust.classList.toggle("hidden", shown === 0);
    trust.classList.toggle("cols-1", shown === 1);
    trust.classList.toggle("cols-2", shown === 2);
    const hero = $("#hero");
    if (b.image) { hero.style.setProperty("--hero-img", `url("${encodeURI(b.image)}")`); hero.classList.add("has-img"); }
    else { hero.style.removeProperty("--hero-img"); hero.classList.remove("has-img"); }
  }

  /* ---------- envíos que llegaron ---------- */
  function applyProof(p, ig) {
    const items = ((p && p.items) || []).filter((x) => x && x.image);
    if (!items.length) { $("#proof").classList.add("hidden"); return; }
    $("#proof").classList.remove("hidden");
    $("#proofTitle").textContent = (p.title || "").trim() || "Clientes";
    $("#proofSub").textContent = (p.text || "").trim();
    $("#proofSub").classList.toggle("hidden", !(p.text || "").trim());
    // Cinta infinita: un grupo se repite hasta cubrir ~1400px y se duplica; la copia queda oculta para lectores de pantalla
    const reps = Math.max(1, Math.ceil(1400 / (items.length * 200)));
    const card = (x, i, copy) => `<button class="proof-item" style="--i:${i}" data-proof="${i}" ${copy ? 'tabindex="-1"' : ""} aria-label="Ver foto${x.caption ? ": " + esc(x.caption) : ""}">
      <img src="${esc(x.image)}" alt="${copy ? "" : esc(x.caption || "Foto de un cliente")}" loading="lazy">${x.caption ? `<span>${esc(x.caption)}</span>` : ""}</button>`;
    const group = (copy) => `<div class="proof-group"${copy ? ' aria-hidden="true"' : ""}>${Array.from({ length: reps }, (_, r) => items.map((x, i) => card(x, i, copy || r > 0)).join("")).join("")}</div>`;
    $("#proofTrack").innerHTML = `<div class="proof-run">${group(false)}${group(true)}</div>`;
    const user = String(ig || "").replace("@", "").trim();
    $("#proofIg").classList.toggle("hidden", !user);
    if (user) $("#proofIg").href = `https://instagram.com/${encodeURIComponent(user)}`;
    $("#proofTrack").onclick = (e) => {
      const b = e.target.closest("[data-proof]"); if (!b) return;
      const x = items[+b.dataset.proof];
      $("#photoBig").src = x.image; $("#photoBig").alt = x.caption || "Envío recibido por un cliente";
      $("#photoCap").textContent = x.caption || "";
      openSheet($("#photoSheet"));
    };
    startProofMotion();
  }

  // Movimiento: la cinta corre siempre (CSS) y las tarjetas entran escalonadas al verse.
  // Solo se frena mientras se toca o se apunta con el mouse. Con "reducir movimiento" queda quieta.
  let proofObs = null;
  function startProofMotion() {
    const sec = $("#proof"), g = sec.querySelector(".proof-group");
    if (proofObs) proofObs.disconnect();
    sec.classList.remove("in");
    // velocidad constante: ~45 px por segundo, sea cual sea la cantidad de fotos
    if (g) sec.style.setProperty("--dur", Math.max(12, g.getBoundingClientRect().width / 45).toFixed(1) + "s");
    proofObs = new IntersectionObserver((en) => { if (en[0].isIntersecting) sec.classList.add("in"); }, { threshold: 0.2 });
    proofObs.observe(sec);
  }

  /* ---------- banners con imagen (carrusel) ---------- */
  // Solo links seguros: https://..., http://... o anclas internas (#catalogo)
  const safeLink = (u) => { u = String(u || "").trim(); return /^(https?:\/\/|#)/i.test(u) ? u : ""; };

  function applySlides(slides) {
    slides = (slides || []).filter((x) => x && x.image);
    const slider = $("#slider"), track = $("#slides"), dots = $("#dots");
    if (!slides.length) { slider.classList.add("hidden"); return; }
    $("#hero").classList.add("hidden"); // con banners de imagen, el de texto no se muestra
    slider.classList.remove("hidden");
    track.innerHTML = slides.map((s, i) => {
      const img = `<picture>${s.imageDesktop ? `<source media="(min-width: 768px)" srcset="${esc(s.imageDesktop)}">` : ""}<img src="${esc(s.image)}" alt="Banner ${i + 1} de ${slides.length}" ${i ? 'loading="lazy"' : 'fetchpriority="high"'}></picture>`;
      const link = safeLink(s.link);
      const ext = /^https?:/i.test(link);
      return link ? `<a class="slide" href="${esc(link)}" ${ext ? 'target="_blank" rel="noopener"' : ""}>${img}</a>` : `<div class="slide">${img}</div>`;
    }).join("");
    dots.innerHTML = slides.map((_, i) => `<button role="tab" aria-label="Banner ${i + 1}" data-dot="${i}"></button>`).join("");
    dots.classList.toggle("hidden", slides.length < 2);

    const go = (i) => track.scrollTo({ left: i * track.clientWidth });
    const current = () => Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
    const paint = () => { const c = current(); dots.querySelectorAll("button").forEach((d, i) => { d.classList.toggle("on", i === c); d.setAttribute("aria-selected", i === c); }); };
    track.addEventListener("scroll", () => requestAnimationFrame(paint), { passive: true });
    dots.addEventListener("click", (e) => { const d = e.target.closest("[data-dot]"); if (d) { go(+d.dataset.dot); restart(); } });
    paint();

    // Pasa solo cada 5 s; se frena si la persona lo toca o si no se ve la pestaña
    let timer;
    const restart = () => {
      clearInterval(timer);
      if (slides.length < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
      timer = setInterval(() => { if (!document.hidden) go((current() + 1) % slides.length); }, 5000);
    };
    track.addEventListener("pointerdown", restart);
    track.addEventListener("touchstart", restart, { passive: true });
    restart();
  }

  /* ---------- arranque ---------- */
  async function init() {
    loadCart();
    try {
      const [products, settings] = await Promise.all([Store.getProducts(), Store.getSettings()]);
      state.products = products; state.settings = settings;
    } catch (err) {
      console.error(err);
      $("#grid").innerHTML = `<div class="empty">No pudimos cargar el catálogo. Probá recargar la página.</div>`;
      return;
    }
    const s = state.settings;
    document.title = `${s.storeName} · Tu estilo, tu ritmo`;
    // Texto corrido: se repite 4 veces y la animación se mueve la mitad (-50%), sin saltos
    const ann = esc((s.announcement || "").trim());
    $("#adbar").innerHTML = ann ? `<div class="track">${`<span>${ann}</span>`.repeat(4)}</div>` : "";
    $("#adbar").classList.toggle("hidden", !ann);
    applyBanner(s.banner);
    applySlides(s.slides);
    applyProof(s.proof, s.instagram);
    const num = Store.normalizeWa(s.whatsapp);
    $("#footWa").href = `https://wa.me/${num}`;
    document.querySelectorAll("[data-wa]").forEach((a) => (a.href = `https://wa.me/${num}`));
    $("#footYear").textContent = new Date().getFullYear();
    const ow = [s.legalName, s.cuit ? "CUIT " + s.cuit : "", s.contactEmail].filter(Boolean).join(" · ");
    $("#footOwner").hidden = !ow; $("#footOwner").textContent = ow;
    $("#footIg").href = `https://instagram.com/${String(s.instagram).replace("@", "")}`;
    $("#menuWa").href = $("#footWa").href; $("#menuIg").href = $("#footIg").href;
    reconcileCart(); saveCart();
    renderFilters(); renderGrid();
  }
  init();
})();
