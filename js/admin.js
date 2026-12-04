/* Panel de administración */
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
  const total = (p) => Object.values(p.sizes).reduce((a, b) => a + b, 0);

  const S = { products: [], settings: {}, draft: null, query: "" };

  let tt;
  function toast(msg, err) {
    const t = $("#toast"); t.textContent = msg; t.className = "toast show" + (err ? " err" : "");
    clearTimeout(tt); tt = setTimeout(() => (t.className = "toast"), 2600);
  }

  /* ---------- login ---------- */
  function showLogin() {
    $("#appView").classList.add("hidden"); $("#loginView").classList.remove("hidden");
    if (Store.mode === "demo") {
      $("#emailField").classList.add("hidden"); $("#passField").classList.add("hidden");
      $("#loginHelp").textContent = "Modo demostración: tocá Entrar para probar el panel.";
    }
  }
  $("#loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    try { await Store.login($("#lEmail").value.trim(), $("#lPass").value); await boot(); }
    catch (err) { toast(err.message, true); }
  });

  /* ---------- carga ---------- */
  async function load() {
    const [products, settings] = await Promise.all([Store.getProducts({ includeInactive: true }), Store.getSettings()]);
    S.products = products; S.settings = settings;
    render(); fillSettings();
  }

  async function boot() {
    if (!(await Store.isAdmin())) return showLogin();
    $("#loginView").classList.add("hidden"); $("#appView").classList.remove("hidden");
    $("#demoBanner").classList.toggle("hidden", Store.mode !== "demo");
    $("#resetDemo").classList.toggle("hidden", Store.mode !== "demo");
    try { await load(); } catch (err) { console.error(err); toast("No se pudieron cargar los datos", true); }
  }

  /* ---------- lista ---------- */
  function render() {
    const list = S.products;
    const withStock = list.filter((p) => p.active && total(p) > 0).length;
    const sold = list.filter((p) => p.active && total(p) === 0).length;
    $("#hdrSub").textContent = `${list.length} prendas cargadas`;
    $("#summary").innerHTML = `<div><b>${withStock}</b><span>Con stock</span></div><div><b>${sold}</b><span>Agotadas</span></div><div><b>${list.filter((p) => !p.active).length}</b><span>Ocultas</span></div>`;
    const q = S.query.toLowerCase();
    const shown = list.filter((p) => !q || p.name.toLowerCase().includes(q) || (p.category || "").toLowerCase().includes(q));
    if (!shown.length) { $("#list").innerHTML = `<p class="hint" style="text-align:center;padding:30px">${list.length ? "No hay resultados." : "Todavía no cargaste prendas. Tocá “+ Nueva prenda”."}</p>`; return; }
    $("#list").innerHTML = shown.map((p) => {
      const t = total(p);
      const pills = [!p.active ? `<span class="pill">Oculta</span>` : "", p.unique ? `<span class="pill red">Única</span>` : "", t === 0 ? `<span class="pill red">Agotada</span>` : `<span class="pill ok">${t} en stock</span>`].join("");
      const sizes = Object.keys(p.sizes).sort(sizeSort).map((s) => `<div class="sz ${p.sizes[s] === 0 ? "zero" : ""}"><span class="lab">${esc(s)}</span><button data-dec="${p.id}" data-s="${esc(s)}" aria-label="Vendí uno">−</button><span class="q">${p.sizes[s]}</span><button data-inc="${p.id}" data-s="${esc(s)}" aria-label="Sumar uno">+</button></div>`).join("");
      return `<article class="a-card ${p.active ? "" : "off"}">
        <div class="a-top"><img src="${esc(p.images[0] || "")}" alt=""><div><div class="a-name">${esc(p.name)}</div><div class="a-meta">${money(p.price)}${p.category ? " · " + esc(p.category) : ""}</div><div style="margin-top:6px">${pills}</div></div></div>
        <div class="a-sizes">${sizes || '<span class="hint">Sin talles cargados</span>'}</div>
        <div class="a-actions"><button class="btn btn-ghost" data-edit="${p.id}">Editar</button></div>
      </article>`;
    }).join("");
  }

  $("#search").addEventListener("input", (e) => { S.query = e.target.value; render(); });

  // − / + de stock (un toque = "vendí uno")
  $("#list").addEventListener("click", async (e) => {
    const dec = e.target.closest("[data-dec]"), inc = e.target.closest("[data-inc]"), ed = e.target.closest("[data-edit]");
    if (ed) return openEditor(S.products.find((p) => p.id === ed.dataset.edit));
    const btn = dec || inc; if (!btn) return;
    const p = S.products.find((x) => x.id === (dec ? dec.dataset.dec : inc.dataset.inc)); const size = btn.dataset.s;
    const next = Math.max(0, (p.sizes[size] || 0) + (dec ? -1 : 1));
    if (next === p.sizes[size]) return;
    const prev = p.sizes[size];
    p.sizes[size] = next; render();              // optimista: respuesta inmediata
    try { await Store.setStock(p.id, size, next); }
    catch (err) { p.sizes[size] = prev; render(); toast("No se pudo guardar, probá de nuevo", true); }
  });

  /* ---------- editor ---------- */
  const sheet = $("#editSheet"), ov = $("#ov");
  function openSheet() { ov.classList.add("open"); sheet.classList.add("open"); document.body.style.overflow = "hidden"; }
  function closeSheet() { ov.classList.remove("open"); sheet.classList.remove("open"); document.body.style.overflow = ""; }
  ov.addEventListener("click", closeSheet); $("#editClose").addEventListener("click", closeSheet);

  function openEditor(p) {
    S.draft = p ? JSON.parse(JSON.stringify(p)) : { name: "", description: "", price: "", category: "", images: [], sizes: {}, unique: false, active: true };
    $("#editTitle").textContent = p ? "Editar prenda" : "Nueva prenda";
    $("#eName").value = S.draft.name; $("#ePrice").value = S.draft.price; $("#eCat").value = S.draft.category;
    $("#eDesc").value = S.draft.description; $("#eUnique").checked = S.draft.unique; $("#eActive").checked = S.draft.active;
    $("#delBtn").classList.toggle("hidden", !p);
    $("#cats").innerHTML = [...new Set(S.products.map((x) => x.category).filter(Boolean))].map((c) => `<option value="${esc(c)}">`).join("");
    drawPhotos(); drawSizes(); openSheet();
    sheet.querySelector(".sheet-body").scrollTop = 0;
  }

  function drawPhotos() {
    $("#photos").innerHTML = S.draft.images.map((u, i) => `<div class="photo ${i === 0 ? "cover" : ""}"><img src="${esc(u)}" alt=""><button class="del" data-delimg="${i}" aria-label="Quitar foto">×</button>${i === 0 ? '<span class="cv">PORTADA</span>' : `<button class="cv" style="background:rgba(0,0,0,.65)" data-cover="${i}">Hacer portada</button>`}</div>`).join("")
      + `<label class="add-photo" for="file"><span><b>+</b>Agregar foto</span></label>`;
  }
  $("#photos").addEventListener("click", (e) => {
    const d = e.target.closest("[data-delimg]"), c = e.target.closest("[data-cover]");
    if (d) { S.draft.images.splice(+d.dataset.delimg, 1); drawPhotos(); }
    if (c) { const [img] = S.draft.images.splice(+c.dataset.cover, 1); S.draft.images.unshift(img); drawPhotos(); }
  });
  $("#file").addEventListener("change", async (e) => {
    const files = [...e.target.files]; e.target.value = "";
    if (!files.length) return;
    toast("Subiendo fotos…");
    try {
      for (const f of files) S.draft.images.push(await Store.uploadImage(f));
      drawPhotos(); toast("Fotos listas");
    } catch (err) { console.error(err); toast("No se pudo subir la foto", true); }
  });

  function drawSizes() {
    const used = Object.keys(S.draft.sizes);
    $("#quick").innerHTML = SIZE_ORDER.map((s) => `<button type="button" data-addsize="${s}" class="${used.includes(s) ? "used" : ""}">${s}</button>`).join("");
    $("#sizeRows").innerHTML = used.sort(sizeSort).map((s) => `<div class="size-row"><span class="lab">Talle ${esc(s)}</span>
      <div class="sz"><button type="button" data-sd="${esc(s)}">−</button><span class="q">${S.draft.sizes[s]}</span><button type="button" data-si="${esc(s)}">+</button></div>
      <button type="button" class="rm" data-sr="${esc(s)}" aria-label="Quitar talle">🗑</button></div>`).join("") || `<p class="hint" style="margin-bottom:8px">Agregá al menos un talle.</p>`;
  }
  $("#quick").addEventListener("click", (e) => { const b = e.target.closest("[data-addsize]"); if (!b) return; S.draft.sizes[b.dataset.addsize] = 1; drawSizes(); });
  $("#addCustom").addEventListener("click", () => {
    const v = $("#customSize").value.trim(); if (!v) return;
    S.draft.sizes[v] = 1; $("#customSize").value = ""; drawSizes();
  });
  $("#sizeRows").addEventListener("click", (e) => {
    const d = e.target.closest("[data-sd]"), i = e.target.closest("[data-si]"), r = e.target.closest("[data-sr]");
    if (d) S.draft.sizes[d.dataset.sd] = Math.max(0, S.draft.sizes[d.dataset.sd] - 1);
    if (i) S.draft.sizes[i.dataset.si]++;
    if (r) delete S.draft.sizes[r.dataset.sr];
    if (d || i || r) drawSizes();
  });

  $("#saveBtn").addEventListener("click", async () => {
    const d = S.draft;
    d.name = $("#eName").value.trim(); d.price = parseInt(String($("#ePrice").value).replace(/\D/g, ""), 10);
    d.category = $("#eCat").value.trim(); d.description = $("#eDesc").value.trim();
    d.unique = $("#eUnique").checked; d.active = $("#eActive").checked;
    if (!d.name) return toast("Falta el nombre", true);
    if (!d.price || d.price <= 0) return toast("Poné un precio válido", true);
    if (!d.images.length) return toast("Agregá al menos una foto", true);
    if (!Object.keys(d.sizes).length) return toast("Agregá al menos un talle", true);
    const btn = $("#saveBtn"); btn.disabled = true; btn.textContent = "Guardando…";
    try {
      await Store.saveProduct(d); closeSheet(); await load(); toast("Guardado ✔");
    } catch (err) { console.error(err); toast("No se pudo guardar, probá de nuevo", true); }
    finally { btn.disabled = false; btn.textContent = "Guardar"; }
  });

  $("#delBtn").addEventListener("click", async () => {
    if (!confirm(`¿Borrar "${S.draft.name}"? No se puede deshacer.\n\nSi solo querés sacarla de la tienda, tocá Cancelar y destildá "Visible en la tienda".`)) return;
    try { await Store.deleteProduct(S.draft.id); closeSheet(); await load(); toast("Prenda borrada"); }
    catch (err) { toast("No se pudo borrar", true); }
  });

  $("#newBtn").addEventListener("click", () => openEditor(null));

  /* ---------- pestañas ---------- */
  document.querySelectorAll(".tabbar button").forEach((b) => b.addEventListener("click", () => {
    const t = b.dataset.tab;
    if (t === "shop") { window.open("index.html", "_blank"); return; }
    document.querySelectorAll(".tabbar button").forEach((x) => x.classList.toggle("on", x === b));
    $("#tabProducts").classList.toggle("hidden", t !== "products");
    $("#tabSettings").classList.toggle("hidden", t !== "settings");
    $("#newBtn").classList.toggle("hidden", t !== "products");
    window.scrollTo(0, 0);
  }));

  /* ---------- ajustes ---------- */
  function fillSettings() {
    const s = S.settings;
    $("#sWa").value = s.whatsapp; $("#sIg").value = s.instagram; $("#sAnn").value = s.announcement;
    $("#sShipSF").value = s.shippingSantaFe; $("#sShipOther").value = s.shippingOther; $("#sTransfer").value = s.transferInfo;
    $("#shareLink").textContent = new URL("index.html", location.href).href.replace(/index\.html$/, "");
  }
  $("#saveSettings").addEventListener("click", async () => {
    const wa = Store.normalizeWa($("#sWa").value);
    if (wa.length < 12) return toast("Revisá el número de WhatsApp", true);
    $("#sWa").value = wa;
    const next = { ...S.settings, whatsapp: wa, instagram: $("#sIg").value.trim().replace("@", ""), announcement: $("#sAnn").value.trim(),
      shippingSantaFe: parseInt($("#sShipSF").value.replace(/\D/g, "") || "0", 10), shippingOther: parseInt($("#sShipOther").value.replace(/\D/g, "") || "0", 10), transferInfo: $("#sTransfer").value.trim() };
    try { await Store.saveSettings(next); S.settings = next; toast("Ajustes guardados ✔"); }
    catch (err) { toast("No se pudo guardar", true); }
  });
  $("#copyLink").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("#shareLink").textContent); toast("Link copiado"); } catch { toast("Copialo manualmente", true); }
  });
  $("#logout").addEventListener("click", async () => { await Store.logout(); showLogin(); });
  $("#resetDemo").addEventListener("click", () => { if (confirm("¿Volver a los datos de ejemplo?")) { Store.resetDemo(); load(); toast("Datos reiniciados"); } });

  boot();
})();
