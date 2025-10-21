import axios from 'axios';

// Módulo de conexión con Xano
// Provee funciones para crear servicios, subir imágenes y listar servicios.

// Base URL de Xano para AmbienteFest (se puede configurar vía variable de entorno)
const FEST_BASE = import.meta.env.VITE_XANO_AMBIENTEFEST_BASE || 'https://x8ki-letl-twmt.n7.xano.io/api:OdHOEeXs';

// Cliente axios preconfigurado para peticiones JSON hacia la API principal
const client = axios.create({
  baseURL: FEST_BASE,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Utilidades para reintentos con backoff exponencial y jitter
const sleep = (ms) => new Promise(res => setTimeout(res, ms));

/**
 * requestWithRetry
 * Wrapper para ejecutar una función async que realiza una petición y reintentar
 * en caso de 429/502/503 o errores de red, usando backoff exponencial + jitter.
 *
 * @param {Function} fn - función async que realiza la petición y devuelve una promesa
 * @param {Object} options - { retries, baseDelay }
 */
async function requestWithRetry(fn, { retries = 4, baseDelay = 500 } = {}) {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err) {
      attempt++;
      const status = err?.response?.status;

      // Only retry on rate limiting or server errors / network errors
      const shouldRetry = (status === 429 || status === 502 || status === 503 || !err.response);
      if (!shouldRetry || attempt > retries) {
        throw err;
      }

      // Exponential backoff with jitter
      const backoff = Math.min(baseDelay * Math.pow(2, attempt - 1), 5000);
      const jitter = Math.floor(Math.random() * 300);
      const wait = backoff + jitter;
      console.warn(`Request failed (status: ${status}). Retry ${attempt}/${retries} in ${wait}ms`);
      await sleep(wait);
      // continue loop to retry
    }
  }
}

/**
 * Crear un nuevo servicio en Xano
 * @param {Object} payload - Objeto con los campos del servicio (titulo, descripcion, precio, categoria, etc.)
 * @returns {Promise<Object>} - Respuesta del servidor (registro creado)
 */
export async function createService(payload) {
  // Validación mínima de payload
  if (!payload || typeof payload !== 'object') {
    throw new Error('createService: payload inválido');
  }

  // Enviar POST a /service con reintentos en caso de rate limiting
  const { data } = await requestWithRetry(() => client.post('/service', payload, {
    headers: { 'Content-Type': 'application/json' }
  }));

  return data;
}

/**
 * Subir múltiples imágenes al endpoint de Xano (/upload/image).
 * @param {File[]|FileList|Array} files - Lista de archivos a subir
 * @returns {Promise<Array>} - Array de objetos devueltos por Xano con metadata (path, name, type, meta)
 */
export async function uploadImages(files) {
  // Validar entrada y normalizar a array
  if (!files) throw new Error('uploadImages: no se proporcionaron archivos');
  const fileArray = Array.isArray(files) ? files : Array.from(files);
  if (!fileArray.length) throw new Error('uploadImages: array de archivos vacío');

  // Construir FormData y agregar cada archivo con la key 'content[]' requerida por el endpoint
  const fd = new FormData();
  for (const f of fileArray) {
    fd.append('content[]', f);
  }

  // Hacer POST directo al endpoint de upload (se usa axios sin client para evitar forzar JSON)
  const resp = await requestWithRetry(() => axios.post(`${FEST_BASE}/upload/image`, fd, {
    timeout: 60000,
    // Dejar headers vacíos para que el navegador establezca el multipart boundary
    headers: {}
  }), { retries: 5, baseDelay: 700 });

  // Procesar respuesta: Xano suele devolver un array de objetos de archivo
  const data = resp.data;
  // Normalizar a array si la respuesta viene en un formato distinto
  return Array.isArray(data) ? data : (data.files || []);
}

/**
 * Adjuntar/actualizar la propiedad image_url de un servicio con un array de objetos de imagen
 * @param {string|number} serviceId - ID del servicio a actualizar
 * @param {Array} imagesArray - Array de objetos de imagen (tal como devuelve Xano)
 * @returns {Promise<Object>} - Respuesta del servidor tras la actualización
 */
export async function attachImagesToService(serviceId, imagesArray) {
  // Aceptar serviceId como objeto o id; intentar extraer id
  let sid = serviceId;
  if (serviceId && typeof serviceId === 'object') {
    sid = serviceId.id || serviceId.service_id || serviceId.ID || serviceId.data?.id || null;
  }

  if (!sid) {
    console.warn('attachImagesToService: serviceId no válido o indefinido, operación omitida', { serviceId, imagesArray });
    return null;
  }

  // Normalizar imagesArray a array si posible
  let imgs = imagesArray;
  if (!Array.isArray(imgs)) {
    if (imgs && imgs.data && Array.isArray(imgs.data)) imgs = imgs.data;
    else if (imgs && imgs.files && Array.isArray(imgs.files)) imgs = imgs.files;
    else imgs = [imgs];
  }

  // Hacer PATCH para actualizar solo el campo image_url
  const { data } = await requestWithRetry(() => client.patch(`/service/${sid}`, { image_url: imgs }, {
    headers: { 'Content-Type': 'application/json' }
  }));

  return data;
}

/**
 * Adjuntar imágenes a un blog (actualiza el campo image_url de /blog/{id})
 * @param {string|number} blogId
 * @param {Array} imagesArray
 */
export async function attachImagesToBlog(blogId, imagesArray) {
  // Aceptar blogId como objeto o id; intentar extraer id
  let bid = blogId;
  if (blogId && typeof blogId === 'object') {
    bid = blogId.id || blogId.blog_id || blogId.ID || blogId.data?.id || null;
  }

  if (!bid) {
    console.warn('attachImagesToBlog: blogId no válido o indefinido, operación omitida', { blogId, imagesArray });
    return null;
  }

  // Normalizar imagesArray a array si posible
  let imgs = imagesArray;
  if (!Array.isArray(imgs)) {
    if (imgs && imgs.data && Array.isArray(imgs.data)) imgs = imgs.data;
    else if (imgs && imgs.files && Array.isArray(imgs.files)) imgs = imgs.files;
    else imgs = [imgs];
  }

  const { data } = await requestWithRetry(() => client.patch(`/blog/${bid}`, { image_url: imgs }, {
    headers: { 'Content-Type': 'application/json' }
  }));

  return data;
}

/**
 * Listar servicios con paginación y búsqueda simple
 * @param {Object} options - Opciones: { limit, offset, q }
 * @returns {Promise<Array>} - Array de servicios
 */
export async function listServices({ limit = 20, offset = 0, q = '' } = {}) {
  // Preparar los parámetros de consulta según opciones
  const params = {};
  if (limit != null) params.limit = limit;
  if (offset != null) params.offset = offset;
  if (q) params.q = q;

  // Realizar GET a /service con params
  const { data } = await client.get('/service', { params });

  // Normalizar respuesta: puede venir como array directo o como objeto con items
  return Array.isArray(data) ? data : (data?.items ?? []);
}

// Export default con la api pública del módulo
export default {
  createService,
  uploadImages,
  attachImagesToService,
  listServices
};
