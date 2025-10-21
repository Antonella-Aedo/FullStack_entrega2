 # AmbienteFest — Documentación técnica

 Resumen

 AmbienteFest es el frontend de una plataforma de servicios para eventos, implementada con React y Vite. El frontend está integrado con un backend en Xano mediante un cliente centralizado (`src/services/api.js`) que expone operaciones sobre servicios, usuarios, blogs, carrito y subida de archivos.

 Alcance de este README

 - Explicar el manejo y almacenamiento de imágenes en el proyecto.
 - Documentar la API esperada (endpoints y contratos de datos) para AmbienteFest.
 - Describir el esquema de datos y columnas relevantes en la tabla `servicios`.
 - Mostrar el flujo de ejecución para crear servicios y subir imágenes.
 - Indicar dependencias del proyecto y comandos para desarrollo y despliegue.

 Requisitos

 - Node.js (recomendado >= 18)
 - npm

 Variables de entorno

 - `VITE_XANO_AMBIENTEFEST_BASE` — URL base de la API Xano para AmbienteFest.
 - `VITE_XANO_STORE_BASE` — (opcional) URL base para endpoints adicionales.

 Guarda estas variables en un archivo `.env` en la raíz del proyecto (no subirlo al repositorio).

 Instalación rápida

 ```powershell
 cd C:\Users\marti\Desktop\AmbienteFest2\ambienteFest2
 npm install
 ```

 Desarrollo

 ```powershell
 npm run dev
 ```

 Build (producción)

 ```powershell
 npm run build
 ```

 Preview del build

 ```powershell
 npm run preview
 # o
 npx serve dist
 ```

 Manejo de imágenes

 Contrato de subida
 - Endpoint: `POST /upload/image`
 - Request: multipart/form-data con key `content[]` que puede contener múltiples archivos.
 - Response: array de objetos; cada objeto de imagen incluye al menos: `{ path, name, type, size, meta }`. `path` puede ser relativo (ej. `/storage/abcd.jpg`) o absoluto.

 Cómo se almacenan en el servicio
 - La columna `image_url` en la tabla `servicios` almacena JSON. En la práctica usamos un array de objetos Xano como:

 ```json
 [
    { "path": "/storage/abc.jpg", "name": "foto1.jpg", "type": "image/jpeg", "meta": { ... } },
    { "path": "/storage/def.jpg", "name": "foto2.jpg", "type": "image/png", "meta": { ... } }
 ]
 ```

 - En el frontend se normaliza este campo para exponer:
    - `imagen_url` (string): URL de la primera imagen (para compatibilidad legacy).
    - `imagenes` (array): array de URLs completas para usar en carouseles o galerías.

 Componentes relevantes

 - `src/components/MultiImageDisplay.jsx` — Componente que recibe `imagen_data` (string | array | array de objetos) y renderiza uno o varios elementos `<img>` o un carousel según props.
 - `src/pages/Admin.jsx` — Flujo de creación/edición de servicios (crea servicio, sube imágenes, adjunta imágenes a servicio).

 API de AmbienteFest (endpoints y contratos)

 Nota: El backend real es Xano; aquí se documenta la superficie que usa el frontend.

 AUTH
 - POST /auth/login
    - Body: `{ email, password }`
    - Response: `{ token, user }`

 - POST /auth/register
    - Body: `{ name, email, password, ... }`

 - GET /auth/me
    - Header: `Authorization: Bearer <token>`

 SERVICIOS
 - GET /servicios
    - Query: `?page=&limit=&categoria=&q=`
    - Response: `[{ id, titulo, descripcion, precio, image_url, categoria, ... }, ...]`

 - GET /servicios/{id}
    - Response: `{ id, titulo, descripcion, precio, image_url, imagenes?, ... }`

 - POST /servicios
    - Body: `{ titulo, descripcion, precio, categoria, image_url? }`
    - Nota: Se recomienda crear el servicio primero sin imágenes y adjuntarlas luego.

 - PUT /servicios/{id}
    - Body: `{ ...campos... }` (puede incluir `image_url` actualizado como array de objetos)

 - DELETE /servicios/{id}

 BLOGS, USUARIOS, CARRITO, COMENTARIOS
 - Los endpoints estándar se exponen tal como están descritos en `GUIA_INTEGRACION_XANO.md`.

 Esquema de datos relevante (tabla `servicios`) — columnas mínimas

 - `id` (string/number)
 - `titulo` (string)
 - `descripcion` (string)
 - `precio` (number)
 - `categoria` (string)
 - `image_url` (json) — almacena array de objetos de imagen
 - `created_at`, `updated_at`

 Flujo de ejecución: crear servicio y subir imágenes (detallado)

 1. Usuario/admin completa el formulario de servicio en el Admin y da guardar.
 2. Backend: el frontend envía `POST /servicios` con los campos básicos (sin imágenes) y recibe el `id` del servicio creado.
 3. Subida de imágenes: si el usuario adjunta archivos, el frontend construye un `FormData` y hace `POST /upload/image` con `content[]`.
 4. Xano responde con un array de objetos de imagen. El frontend transforma `path` en URL absoluta si es necesario (p. ej. prefija con la base de Xano) y prepara el payload `image_url` como el array devuelto.
 5. El frontend hace `PUT /servicios/{id}` (o PATCH) para adjuntar `image_url` al servicio.
 6. UI: el servicio ahora muestra `imagenes` (array) en la lista pública y `imagen_url` conserva la primera imagen por compatibilidad.

 Dependencias principales (en `package.json`)

 - axios — cliente HTTP
 - react, react-dom — framework
 - react-router-dom — navegación
 - react-bootstrap, bootstrap — estilo y componentes
 - vite — bundler y dev server

 Buenas prácticas implementadas

 - Normalización centralizada: `src/services/api.js` y `src/services/mappers` (si existen) centralizan la conversión entre la forma que devuelve Xano y la forma que necesita la UI.
 - Subida por pasos: crear servicio → subir archivos → adjuntar garantiza que las subidas no fallen dejando datos inconsistentes.
 - Fallbacks: en lectura simple (listas) la UI muestra vacíos en caso de error para no romper la experiencia.

 Pruebas recomendadas

 - Dev: Ejecutar `npm run dev` y probar la creación de un servicio con 2-3 imágenes.
 - Validar que el campo `image_url` en Xano (o en la respuesta del endpoint) es un array de objetos.
 - Validar que `MultiImageDisplay` renderiza todas las imágenes en la vista pública.

 Cómo puedo ayudar a continuar

 - Puedo levantar el servidor de desarrollo y ejecutar una prueba E2E manual (crear servicio y subir imágenes) y reportar resultados.
 - Puedo generar ejemplos curl/Postman para los endpoints más usados.

 Contribuidores

 - Antonella Aedo
 - Karen Fuentealba
