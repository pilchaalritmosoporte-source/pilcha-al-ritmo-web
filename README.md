# Pilcha al Ritmo – catálogo con pedido por WhatsApp

Sitio estático (HTML + JS, sin build). Dos páginas:

- `index.html` → tienda pública (link para la bio de Instagram)
- `admin.html` → panel del cliente, pensado para usar desde el celular

## Modos

| Modo | Cuándo | Datos |
|---|---|---|
| **Demo** | `js/config.js` vacío (estado actual) | Solo en el navegador donde se abre. Sirve para mostrarle el prototipo al cliente. |
| **Producción** | `js/config.js` con datos de Supabase | Compartidos: lo que carga el cliente desde su celular lo ve todo el mundo. |

Para probar en local: `python -m http.server 5173 --directory pilcha-web` y abrir http://localhost:5173

## Pasar a producción (≈ 20 min)

1. Crear proyecto gratis en https://supabase.com (región São Paulo).
2. **SQL Editor** → pegar `supabase/schema.sql` → Run.
3. **Authentication → Users → Add user**: email y contraseña del cliente (marcar *Auto confirm*).
   **Authentication → Sign In / Providers**: desactivar "Allow new users to sign up" (que nadie más pueda registrarse).
4. **Project Settings → API**: copiar *Project URL* y la clave **anon public** en `js/config.js`.
   (Nunca pegar la `service_role`.)
5. Subir la carpeta `pilcha-web` a Netlify / Vercel / Cloudflare Pages (arrastrar y soltar).
6. Entrar a `/admin.html`, iniciar sesión, y en **Ajustes** cargar el WhatsApp real.
7. Conectar el dominio y poner el link en la bio de Instagram.

## Cómo lo usa el cliente

- **Vendí una prenda:** Prendas → botón **−** del talle. Un toque, y ya no aparece disponible en la tienda.
- **Llegó mercadería:** botón **+** o *Editar*.
- **Prenda nueva:** *+ Nueva prenda* → fotos desde la galería/cámara, nombre, precio, talles.
- **Pieza única:** tildar la casilla; la tienda muestra el cartel y no se repone.

## Pendiente / siguiente etapa

- Checkout con Mercado Pago (descuento de stock automático) → venta mientras duerme.
- Bot de Instagram para responder DMs y comentarios.
- Stock: hoy se descuenta a mano al confirmar la venta. Hasta que haya checkout, dos personas pueden pedir la última unidad a la vez; el cliente decide quién la lleva.
