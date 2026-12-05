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
    fillBanner(s.banner);
    slides = (s.slides || []).map((x) => ({ ...x }));
    proof = { ...(s.proof || {}), items: ((s.proof && s.proof.items) || []).map((x) => ({ ...x })) };
    $("#pfTitle").value = proof.title || ""; $("#pfText").value = proof.text || "";
    drawProof();
    drawSlides();
  }

  /* ---------- envíos que llegaron ---------- */
  let proof = { items: [] }, proofTimer;
  const MAX_PROOF = 12;
  function drawProof() {
    const it = proof.items;
    $("#proofList").innerHTML = it.map((x, i) => `<div class="pf-card">
      <img src="${esc(x.image)}" alt="">
      <input data-pfcap="${i}" value="${esc(x.caption || "")}" placeholder="Ej: Llegó a Córdoba" maxlength="40">
      <div class="pf-row"><button type="button" data-pfup="${i}" ${i === 0 ? "disabled" : ""} aria-label="Mover antes">←</button><button type="button" data-pfdown="${i}" ${i === it.length - 1 ? "disabled" : ""} aria-label="Mover después">→</button><button type="button" class="rm" data-pfrm="${i}" aria-label="Quitar foto">🗑</button></div>
    </div>`).join("");
    $("#pfAdd").classList.toggle("hidden", it.length >= MAX_PROOF);
  }
  async function persistProof(msg) {
    proof.title = $("#pfTitle").value.trim(); proof.text = $("#pfText").value.trim();
    const next = { ...S.settings, proof: { title: proof.title, text: proof.text, items: proof.items.filter((x) => x.image) } };
    try { await Store.saveSettings(next); S.settings = next; if (msg) toast(msg + " · ya se ve en la tienda"); }
    catch (err) { console.error(err); toast("No se pudo guardar. Revisá la conexión y probá de nuevo", true); }
  }
  const persistProofLater = (msg) => { clearTimeout(proofTimer); proofTimer = setTimeout(() => persistProof(msg), 900); };
  ["#pfTitle", "#pfText"].forEach((sel) => $(sel).addEventListener("input", () => persistProofLater("Texto guardado ✔")));
  $("#proofList").addEventListener("input", (e) => { const c = e.target.closest("[data-pfcap]"); if (!c) return; proof.items[+c.dataset.pfcap].caption = c.value.trim(); persistProofLater("Texto guardado ✔"); });
  $("#proofList").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return; const d = b.dataset, it = proof.items;
    if (d.pfup) { const i = +d.pfup; [it[i - 1], it[i]] = [it[i], it[i - 1]]; }
    else if (d.pfdown) { const i = +d.pfdown; [it[i + 1], it[i]] = [it[i], it[i + 1]]; }
    else if (d.pfrm) { if (!confirm("¿Quitar esta foto?")) return; it.splice(+d.pfrm, 1); }
    else return;
    drawProof(); persistProof(d.pfrm ? "Foto quitada ✔" : "Orden guardado ✔");
  });
  $("#pfFile").addEventListener("change", async (e) => {
    const files = [...e.target.files].slice(0, MAX_PROOF - proof.items.length); e.target.value = "";
    if (!files.length) return;
    toast(files.length > 1 ? `Subiendo ${files.length} fotos…` : "Subiendo foto…");
    try {
      for (const f of files) { proof.items.push({ image: await Store.uploadImage(f, 1200), caption: "" }); drawProof(); }
      await persistProof(files.length > 1 ? "Fotos publicadas ✔" : "Foto publicada ✔");
    } catch (err) { console.error(err); toast("No se pudo subir la foto", true); }
  });

  /* ---------- banners con imagen ---------- */
  let slides = [], deskTarget = -1;
  const MAX_SLIDES = 6;
  function drawSlides() {
    $("#slideList").innerHTML = slides.map((s, i) => `
      <div class="slide-card">
        <div class="sc-num">Banner ${i + 1}${i === 0 ? " · se ve primero" : ""}</div>
        <img class="sc-img" src="${esc(s.image)}" alt="">
        <div class="sc-desk">${s.imageDesktop ? `<img src="${esc(s.imageDesktop)}" alt=""><span style="flex:1">Versión compu</span><button type="button" class="btn btn-ghost" data-deskrm="${i}">Quitar</button>`
          : `<span style="flex:1">Versión para computadora (opcional)</span><button type="button" class="btn btn-ghost" data-desk="${i}">Subir</button>`}</div>
        <input data-link="${i}" value="${esc(s.link || "")}" placeholder="Link al tocar (opcional): #catalogo o https://…" inputmode="url">
        <div class="sc-row">
          <button type="button" class="btn btn-ghost sq" data-up="${i}" ${i === 0 ? "disabled" : ""} aria-label="Subir">↑</button>
          <button type="button" class="btn btn-ghost sq" data-down="${i}" ${i === slides.length - 1 ? "disabled" : ""} aria-label="Bajar">↓</button>
          <button type="button" class="btn btn-danger" data-slrm="${i}">Quitar banner</button>
        </div>
      </div>`).join("");
    $("#slAdd").classList.toggle("hidden", slides.length >= MAX_SLIDES);
  }
  $("#slideList").addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    const d = t.dataset;
    if (d.up) { const i = +d.up; [slides[i - 1], slides[i]] = [slides[i], slides[i - 1]]; }
    else if (d.down) { const i = +d.down; [slides[i + 1], slides[i]] = [slides[i], slides[i + 1]]; }
    else if (d.slrm) { if (!confirm("¿Quitar este banner?")) return; slides.splice(+d.slrm, 1); }
    else if (d.desk) { deskTarget = +d.desk; $("#slFileDesk").click(); return; }
    else if (d.deskrm) { delete slides[+d.deskrm].imageDesktop; }
    else return;
    drawSlides();
    persistSlides(d.slrm ? "Banner quitado ✔" : "Cambios guardados ✔");
  });
  let linkTimer;
  $("#slideList").addEventListener("input", (e) => {
    const l = e.target.closest("[data-link]"); if (!l) return;
    slides[+l.dataset.link].link = l.value.trim();
    clearTimeout(linkTimer); linkTimer = setTimeout(() => persistSlides("Link guardado ✔"), 900);
  });
  // Los banners se guardan solos (no dependen del botón "Guardar ajustes")
  async function persistSlides(msg) {
    const next = { ...S.settings, slides: slides.filter((x) => x.image), proof: { title: $("#pfTitle").value.trim(), text: $("#pfText").value.trim(), items: proof.items.filter((x) => x.image) } };
    try { await Store.saveSettings(next); S.settings = next; toast(msg + " · ya se ve en la tienda"); }
    catch (err) { console.error(err); toast("No se pudo guardar el banner. Revisá la conexión y probá de nuevo", true); }
  }
  async function uploadBannerImage(file) {
    toast("Subiendo imagen…");
    const url = await Store.uploadImage(file, 1920, 0.88);
    return url;
  }
  $("#slFile").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    try { slides.push({ image: await uploadBannerImage(f), link: "" }); drawSlides(); await persistSlides("Banner publicado ✔"); }
    catch (err) { console.error(err); toast("No se pudo subir la imagen", true); }
  });
  $("#slFileDesk").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f || deskTarget < 0) return;
    try { slides[deskTarget].imageDesktop = await uploadBannerImage(f); drawSlides(); await persistSlides("Versión compu guardada ✔"); }
    catch (err) { console.error(err); toast("No se pudo subir la imagen", true); }
  });

  /* ---------- banner principal ---------- */
  const BANNER_FIELDS = ["#bT1", "#bT2", "#bText", "#bBtn", "#bTr0", "#bTr1", "#bTr2"];
  let bannerImage = "";
  function fillBanner(b) {
    b = b || window.PILCHA_DEFAULT_BANNER;
    $("#bT1").value = b.title1 || ""; $("#bT2").value = b.title2 || ""; $("#bText").value = b.text || ""; $("#bBtn").value = b.button || "";
    [0, 1, 2].forEach((i) => ($(`#bTr${i}`).value = (b.trust || [])[i] || ""));
    bannerImage = b.image || "";
    drawBannerPreview();
  }
  function readBanner() {
    return { image: bannerImage, title1: $("#bT1").value.trim(), title2: $("#bT2").value.trim(), text: $("#bText").value.trim(),
      button: $("#bBtn").value.trim(), trust: [0, 1, 2].map((i) => $(`#bTr${i}`).value.trim()) };
  }
  function drawBannerPreview() {
    const b = readBanner(), prev = $("#bPrev");
    $("#bpTitle").innerHTML = `${esc(b.title1)}${b.title2 ? `<em>${esc(b.title2)}</em>` : ""}`;
    $("#bpText").textContent = b.text;
    $("#bpBtn").textContent = b.button; $("#bpBtn").classList.toggle("hidden", !b.button);
    $("#bpTrust").innerHTML = b.trust.filter(Boolean).map((t) => `<span>${esc(t)}</span>`).join("");
    if (b.image) { prev.style.setProperty("--hero-img", `url("${encodeURI(b.image)}")`); prev.classList.add("has-img"); }
    else { prev.style.removeProperty("--hero-img"); prev.classList.remove("has-img"); }
    $("#bImgRemove").classList.toggle("hidden", !b.image);
  }
  BANNER_FIELDS.forEach((s) => $(s).addEventListener("input", drawBannerPreview));
  $("#bFile").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    toast("Subiendo foto…");
    try { bannerImage = await Store.uploadImage(f, 1600); drawBannerPreview(); toast("Foto lista. Tocá “Guardar ajustes” para publicarla"); }
    catch (err) { console.error(err); toast("No se pudo subir la foto", true); }
  });
  $("#bImgRemove").addEventListener("click", () => { bannerImage = ""; drawBannerPreview(); });
  $("#bReset").addEventListener("click", () => {
    if (!confirm("¿Volver al banner original? Se pierden los textos y la foto que pusiste (al guardar).")) return;
    fillBanner(window.PILCHA_DEFAULT_BANNER);
  });
  $("#saveSettings").addEventListener("click", async () => {
    const wa = Store.normalizeWa($("#sWa").value);
    if (wa.length < 12) return toast("Revisá el número de WhatsApp", true);
    $("#sWa").value = wa;
    const next = { ...S.settings, whatsapp: wa, instagram: $("#sIg").value.trim().replace("@", ""), announcement: $("#sAnn").value.trim(),
      shippingSantaFe: parseInt($("#sShipSF").value.replace(/\D/g, "") || "0", 10), shippingOther: parseInt($("#sShipOther").value.replace(/\D/g, "") || "0", 10), transferInfo: $("#sTransfer").value.trim(), banner: readBanner(), slides: slides.filter((x) => x.image) };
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
