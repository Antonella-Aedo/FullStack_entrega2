import React, { useState, useEffect } from 'react';
import { Container, Row, Col, Form, Button, Alert, Spinner } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { blogsAPI, categoriasAPI } from '../services/api';
import { uploadImages as xanoUploadImages, attachImagesToBlog } from '../api/xano';
import ImagePreview from '../components/ImagePreview';

const CrearBlog = () => {
  const navigate = useNavigate();
  const { user, isAuthenticated, isAdmin } = useAuth();
  const [formData, setFormData] = useState({
    titulo: '',
    imagen: '',
    image_files: [],
    contenido: '',
    categoria: 'Tendencias'
  });
  const [categorias, setCategorias] = useState([]);
  const [validated, setValidated] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showAlert, setShowAlert] = useState({ show: false, variant: '', message: '' });

  // Redirigir si no está autenticado
  useEffect(() => {
    if (!isAuthenticated()) {
      navigate('/login');
    }
  }, [isAuthenticated, navigate]);

  // Si el usuario no es admin, impedir creación de blogs desde esta ruta
  // (Los administradores siguen pudiendo crear desde el panel de admin)
  useEffect(() => {
    if (isAuthenticated() && !isAdmin()) {
      // No redirigimos automáticamente; simplemente mostramos una UI informativa
      // y evitamos que el formulario se renderice.
      console.warn('Acceso a CrearBlog denegado: usuario no es administrador');
    }
  }, [isAuthenticated, isAdmin]);

  // Cargar categorías
  useEffect(() => {
    cargarCategorias();
  }, []);

  const cargarCategorias = async () => {
    const normalize = (c) => {
      if (c === null || c === undefined) return '';
      if (typeof c === 'string') return c;
      if (typeof c === 'number' || typeof c === 'boolean') return String(c);
      if (typeof c === 'object') {
        return c.name || c.nombre || c.category || (c.id !== undefined ? String(c.id) : JSON.stringify(c));
      }
      return String(c);
    };

    try {
      const categoriasResponse = await categoriasAPI.getBlogs();
      const categoriasFiltered = Array.isArray(categoriasResponse)
        ? categoriasResponse.map(normalize).filter(cat => cat && cat !== 'Todos')
        : [];
      setCategorias(categoriasFiltered);
    } catch (error) {
      console.error('Error al cargar categorías:', error);
      // Sin categorías de API, usar lista vacía
      setCategorias([]);
    }
  };

  const handleChange = (e) => {
    const { name, value, files, type } = e.target;
    
    // Manejar archivos de imagen
    if (type === 'file' && name === 'image_files') {
      const fileArray = Array.from(files || []);
      setFormData(prev => ({
        ...prev,
        image_files: fileArray
      }));
      return;
    }
    
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // Función para remover archivo de imagen seleccionado
  const removeImageFile = (fileIndex) => {
    setFormData(prev => ({
      ...prev,
      image_files: prev.image_files.filter((_, index) => index !== fileIndex)
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    
    if (form.checkValidity() === false) {
      e.stopPropagation();
      setValidated(true);
      return;
    }

    try {
      setLoading(true);
      
      // Crear el blog primero sin imágenes (se adjuntarán después)
      const blogPayload = {
        titulo: formData.titulo,
        contenido: formData.contenido,
        categoria: formData.categoria,
        autor_id: user.id
      };

      console.log('📤 Creando blog (sin imágenes):', blogPayload);
      const responseCreatedRaw = await blogsAPI.create(blogPayload);
      // blogsAPI.create may return a mapped object (with id) or a raw response; intentar extraer id
      const responseCreated = (responseCreatedRaw && responseCreatedRaw.id) ? responseCreatedRaw : (responseCreatedRaw?.data || responseCreatedRaw);
      const createdId = responseCreated?.id || responseCreated?.ID || responseCreated?.blog_id || responseCreatedRaw?.id || null;
      console.log('📦 Resultado creación blog:', { responseCreatedRaw, responseCreated, createdId });

      // Si hay archivos, subirlos a Xano y adjuntarlos al blog creado (solo si tenemos createdId)
      let allImageUrls = [];
      if (formData.image_files && formData.image_files.length > 0) {
        if (!createdId || responseCreatedRaw?._is_fallback) {
          console.warn('No se pudo obtener el ID del blog creado o se devolvió fallback; se omitirá la subida/attach de imágenes', { createdId, isFallback: responseCreatedRaw?._is_fallback });
        } else {
          try {
            console.log(`🚀 Subiendo ${formData.image_files.length} imágenes para blog ${createdId}...`);
            const uploaded = await xanoUploadImages(formData.image_files);
            console.log('📤 Imágenes subidas:', uploaded);
            // Attach using Xano helper
            await attachImagesToBlog(createdId, uploaded);

            // Extract URLs for UI message/redirect
            const uploadedUrls = Array.isArray(uploaded)
              ? uploaded.map(img => img?.path || img?.url || img?.file?.url).filter(Boolean).map(p => p.startsWith('http') ? p : `https://x8ki-letl-twmt.n7.xano.io${p}`)
              : [];
            allImageUrls = uploadedUrls;
          } catch (uploadError) {
            console.error('Error al subir/adjuntar imágenes:', uploadError);
            setShowAlert({ show: true, variant: 'warning', message: 'El blog se creó, pero hubo un problema al subir/adjuntar algunas imágenes.' });
          }
        }
      }
      
      if (responseCreated) {
        setShowAlert({
          show: true,
          variant: 'success',
          message: user.rol === 'admin'
            ? `¡Blog creado y publicado exitosamente!${allImageUrls.length > 0 ? ` con ${allImageUrls.length} imagen${allImageUrls.length > 1 ? 'es' : ''}` : ''}`
            : `¡Blog enviado exitosamente! Está pendiente de aprobación por el administrador.${allImageUrls.length > 0 ? ` ${allImageUrls.length} imagen${allImageUrls.length > 1 ? 'es' : ''} incluida${allImageUrls.length > 1 ? 's' : ''}.` : ''}`
        });

        // Intentar refrescar datos del blog antes de redirigir (si tenemos id)
        try {
          if (createdId) await blogsAPI.getById(createdId);
        } catch (e) {
          // No crítico
          console.warn('No se pudo refrescar blog tras creación:', e);
        }

        // Redirigir después de 2 segundos
        setTimeout(() => {
          navigate('/blog');
        }, 2000);
      }

    } catch (error) {
      console.error('Error al crear blog:', error);
      
      // Fallback a sistema local si la API falla
      try {
        const nuevoBlog = {
          id: Date.now(),
          titulo: formData.titulo,
          contenido: formData.contenido,
          imagen: formData.imagen || '',
          autor: user.rol === 'admin' ? 'Administrador' : `${user.nombre} ${user.apellidos}`,
          fecha: new Date().toISOString().split('T')[0],
          categoria: formData.categoria,
          estado: user.rol === 'admin' ? 'aprobado' : 'pendiente'
        };

        const blogs = JSON.parse(localStorage.getItem('blogs') || '[]');
        blogs.push(nuevoBlog);
        localStorage.setItem('blogs', JSON.stringify(blogs));
        
        setShowAlert({
          show: true,
          variant: 'success',
          message: '¡Blog creado exitosamente! Serás redirigido al blog principal.'
        });

        setTimeout(() => {
          navigate('/blog');
        }, 2000);
        
      } catch (localError) {
        setShowAlert({
          show: true,
          variant: 'danger',
          message: 'Error al crear el blog. Intenta nuevamente.'
        });
      }
    } finally {
      setLoading(false);
    }
  };

  if (!isAuthenticated()) {
    return null; // El useEffect se encargará de la redirección
  }

  // Mostrar mensaje para usuarios autenticados pero no administradores
  if (isAuthenticated() && !isAdmin()) {
    return (
      <div style={{ paddingTop: '120px' }}>
        <Container>
          <Row className="justify-content-center">
            <Col lg={8}>
              <div className="bg-light rounded p-4 shadow-sm text-center">
                <h4>Acceso denegado</h4>
                <p>No tienes permisos para crear blogs desde aquí. Si necesitas publicar contenido, solicita a un administrador que lo apruebe o utiliza el panel de administración si tienes acceso.</p>
                <div className="d-flex justify-content-center gap-2">
                  <Button variant="primary" onClick={() => navigate('/blog')}>Volver al Blog</Button>
                </div>
              </div>
            </Col>
          </Row>
        </Container>
      </div>
    );
  }

  return (
    <div style={{ paddingTop: '120px' }}>
      <Container>
        <Row className="justify-content-center">
          <Col lg={8}>
            <div className="d-flex justify-content-between align-items-center mb-4">
              <h2 className="h4">Crear Nuevo Blog</h2>
              <Button variant="outline-secondary" onClick={() => navigate('/blog')}>
                <i className="bi bi-arrow-left"></i> Volver al Blog
              </Button>
            </div>

            {showAlert.show && (
              <Alert 
                variant={showAlert.variant} 
                onClose={() => setShowAlert({ ...showAlert, show: false })}
                dismissible
              >
                {showAlert.message}
              </Alert>
            )}

            <div className="bg-light rounded p-4 shadow-sm">
              <Form noValidate validated={validated} onSubmit={handleSubmit}>
                <Form.Group className="mb-3">
                  <Form.Label>Título *</Form.Label>
                  <Form.Control
                    type="text"
                    name="titulo"
                    value={formData.titulo}
                    onChange={handleChange}
                    required
                    maxLength={200}
                    placeholder="Ingresa un título atractivo para tu blog"
                  />
                  <Form.Control.Feedback type="invalid">
                    El título es requerido y debe tener máximo 200 caracteres.
                  </Form.Control.Feedback>
                </Form.Group>

                <Form.Group className="mb-3">
                  <Form.Label>Categoría *</Form.Label>
                  <Form.Select
                    name="categoria"
                    value={formData.categoria}
                    onChange={handleChange}
                    required
                  >
                    {categorias.map(categoria => (
                      <option key={categoria} value={categoria}>
                        {categoria}
                      </option>
                    ))}
                  </Form.Select>
                  <Form.Text className="text-muted">
                    Selecciona la categoría que mejor describa tu blog.
                  </Form.Text>
                  <Form.Control.Feedback type="invalid">
                    Selecciona una categoría para tu blog.
                  </Form.Control.Feedback>
                </Form.Group>

                <Form.Group className="mb-3">
                  <Form.Label>Imágenes</Form.Label>
                  <Form.Control
                    type="file"
                    name="image_files"
                    onChange={handleChange}
                    accept="image/*"
                    multiple
                  />
                  <Form.Text className="text-muted">
                    Selecciona una o varias imágenes (JPG, PNG, etc.)
                  </Form.Text>
                  
                  {/* Mostrar preview de imágenes seleccionadas */}
                  {formData.image_files?.length > 0 && (
                    <div className="mt-3">
                      <small className="text-success d-block mb-2">
                        Imágenes seleccionadas ({formData.image_files.length}):
                      </small>
                      <ImagePreview 
                        images={formData.image_files} 
                        onRemove={removeImageFile}
                        maxHeight="120px"
                      />
                    </div>
                  )}
                </Form.Group>

                <Form.Group className="mb-4">
                  <Form.Label>Contenido *</Form.Label>
                  <Form.Control
                    as="textarea"
                    rows={8}
                    name="contenido"
                    value={formData.contenido}
                    onChange={handleChange}
                    required
                    minLength={50}
                    maxLength={5000}
                    placeholder="Escribe el contenido completo de tu blog aquí..."
                  />
                  <Form.Text className="text-muted">
                    Mínimo 50 caracteres, máximo 5000. Caracteres actuales: {formData.contenido.length}
                  </Form.Text>
                  <Form.Control.Feedback type="invalid">
                    El contenido es requerido y debe tener entre 50 y 5000 caracteres.
                  </Form.Control.Feedback>
                </Form.Group>

                <div className="d-flex gap-2">
                  <Button 
                    type="submit" 
                    variant="success" 
                    className="flex-grow-1"
                    disabled={loading || (showAlert.show && showAlert.variant === 'success')}
                  >
                    {loading ? (
                      <>
                        <Spinner animation="border" size="sm" className="me-2" />
                        Creando...
                      </>
                    ) : (
                      <>
                        <i className="bi bi-check-circle"></i> Publicar Blog
                      </>
                    )}
                  </Button>
                  <Button 
                    type="button" 
                    variant="outline-secondary"
                    onClick={() => {
                      setFormData({ titulo: '', imagen: '', contenido: '', categoria: 'Tendencias' });
                      setValidated(false);
                    }}
                  >
                    <i className="bi bi-arrow-clockwise"></i> Limpiar
                  </Button>
                </div>
              </Form>
            </div>

            <div className="mt-4 p-3 bg-info bg-opacity-10 rounded">
              <h6><i className="bi bi-info-circle"></i> Consejos para crear un buen blog:</h6>
              <ul className="mb-0">
                <li>Usa un título descriptivo y atractivo</li>
                <li>Selecciona la categoría que mejor se adapte a tu contenido</li>
                <li>Incluye información útil y relevante para eventos</li>
                <li>Estructura el contenido con párrafos claros</li>
                <li>Comparte tu experiencia y conocimientos</li>
                <li>Usa imágenes de alta calidad y libres de derechos</li>
              </ul>
            </div>
          </Col>
        </Row>
      </Container>
    </div>
  );
};

export default CrearBlog;
