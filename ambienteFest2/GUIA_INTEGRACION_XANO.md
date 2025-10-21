#  Guía de Integración Completa con Xano para AmbienteFest

##  Ya Completado:

1. **Archivo API centralizado** (`src/services/api.js`) - 
2. **AuthContext modificado** para usar API   
3. **Página Servicios** modificada para usar API 
4. **Página Blog** modificada para usar API 
5. **Página CrearBlog** modificada para usar API 
6. **Página Admin** (parcialmente modificada) 

## Modificaciones Restantes Requeridas:

### 1. Completar página Admin (`src/pages/Admin.jsx`)

**Funciones a actualizar para usar API:**

```jsx
// Servicios
const handleCreateService = async () => {
  // Usar serviciosAPI.create()
};

const handleSaveService = async (e) => {
  // Usar serviciosAPI.create() o serviciosAPI.update()
};

const handleDeleteService = async (id) => {
  // Usar serviciosAPI.delete()
};
# Guía de Integración con Xano para la versión actual de AmbienteFest

Estado: la integración con Xano está implementada y la aplicación está configurada para usar los endpoints remotos. Esta guía documenta los endpoints usados, variables de entorno, flujos de subida de imágenes y recomendaciones para pruebas y despliegue.

1) Archivos clave ya implementados
- `src/services/api.js`: cliente centralizado con funciones para servicios, blogs, usuarios, carrito y subida de imágenes a Xano.
- `src/context/AuthContext.jsx`: autenticación basada en los endpoints de Xano.
- `src/pages/*`: las páginas principales (Home, Servicios, Blog, CrearBlog, Admin) usan la API centralizada.

2) Endpoints esperados en Xano
- AUTH
  - POST /auth/login
  - POST /auth/register
  - GET /auth/me

- SERVICIOS
  - GET /servicios
  - POST /servicios
  - PUT /servicios/{id}
  - DELETE /servicios/{id}

- IMÁGENES (upload)
  - POST /upload/image  (espera multipart/form-data con key content[]; retorna array de objetos con `path`, `name`, `type`, `size`, `meta`)

- BLOGS, USUARIOS, COMENTARIOS, CARRITO y CATEGORÍAS siguen las rutas estándar mencionadas en el repositorio.

3) Variables de entorno necesarias
- `VITE_XANO_AMBIENTEFEST_BASE` - URL base de la API Xano para servicios y autenticación.


Coloca estas variables en un archivo `.env` en la raíz del proyecto (no lo subas al repositorio). Ejemplo:

VITE_XANO_AMBIENTEFEST_BASE=https://x8ki-letl-twmt.n7.xano.io/api:OdHOEeXs

4) Flujo de subida de imágenes (implementado)
- Cuando creas o editas un servicio desde el Admin, el flujo ahora es:
  1. Crear el servicio sin imágenes (POST /servicios).
  2. Subir archivos al endpoint `POST /upload/image` usando FormData con key `content[]`.
  3. Xano retorna un array de objetos de imagen; la app adjunta esos objetos al servicio con un PATCH/PUT a `/servicios/{id}` almacenando `image_url` como JSON (array de objetos con `path`, `name`, `type`, `meta`).

5) Notas sobre formatos y compatibilidad
- En el frontend se normaliza `image_url` para exponer:
  - `imagen_url`: string con la primera URL (compatibilidad legacy)
  - `imagenes`: array de URLs para mostrar múltiples imágenes
- El componente `src/components/MultiImageDisplay.jsx` está preparado para recibir tanto strings como arrays de objetos devueltos por Xano.

6) Pruebas recomendadas (dev)
- Levanta el servidor de desarrollo y prueba el flujo completo de crear servicio y subir 2-3 imágenes reales:
  - `npm install` (si corresponde)
  - `npm run dev`
- Verifica en Admin que las imágenes subidas aparecen en la lista y en la vista pública (Home/Servicios).

7) Despliegue
- El build se genera con `npm run build`. Asegúrate de que las variables de entorno de producción apunten a las rutas de Xano en producción.

8) Fallbacks y tolerancia
- Las llamadas a la API incluyen manejo de errores y fallbacks mínimos (por ejemplo, mostrar listas vacías si fallan las peticiones). Para funcionamiento offline total habría que añadir más persistencia local.

9) Próximos pasos sugeridos
- Revisar `src/pages/Admin.jsx` si necesitas ajustar validaciones o campos adicionales al guardar `image_url`.
- Verificar `CrearBlog.jsx` y otros formularios de subida para usar la función centralizada de subida de imágenes (si aún contienen llamadas antiguas).

Si quieres, puedo generar un archivo separado con ejemplos curl para cada endpoint o ayudar a ejecutar pruebas end-to-end contra tu instancia de Xano.