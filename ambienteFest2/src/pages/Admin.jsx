import React, { useState, useEffect, useRef } from 'react';
import { Container, Row, Col, Table, Button, Modal, Form, Alert, Nav, Card, Badge, Spinner } from 'react-bootstrap';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { serviciosAPI, usuariosAPI, blogsAPI, categoriasAPI } from '../services/api';
import { uploadImages as xanoUploadImages, attachImagesToService, attachImagesToBlog } from '../api/xano';
import ImagePreview from '../components/ImagePreview';
import MultiImageDisplay from '../components/MultiImageDisplay';
import MultiFileInput from '../components/MultiFileInput';

const Admin = () => {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState('servicios');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  // Estados para servicios
  const [servicios, setServicios] = useState([]);
  const [categoriasServicios, setCategoriasServicios] = useState([]);
  const [showModalServicio, setShowModalServicio] = useState(false);
  const [servicioEditando, setServicioEditando] = useState(null);
  const [formServicio, setFormServicio] = useState({
    nombre: '',
    descripcion: '',
    precio: '',
    categoria: 'Animación y Entretenimiento',
    service_category_id: '',
    imagen: '',
    imageFiles: [], // Archivos de imagen nuevos seleccionados
    currentImages: [], // URLs de imágenes actuales (para edición)
    disponibilidad: '',
    proveedor: ''
  });
  
  // Estados para usuarios
  const [usuarios, setUsuarios] = useState([]);
  const [showModalUsuario, setShowModalUsuario] = useState(false);
  const [formUsuario, setFormUsuario] = useState({
    nombre: '',
    apellidos: '',
    email: '',
    password: '',
    rol: 'cliente' // 'cliente' or 'admin'
  });
  
  // Estados para blogs
  const [blogs, setBlogs] = useState([]);
  const [categoriasBlog, setCategoriasBlog] = useState([]);
  const [showModalBlog, setShowModalBlog] = useState(false);
  const [blogEditando, setBlogEditando] = useState(null);
  const [formBlog, setFormBlog] = useState({
    titulo: '',
    categoria: 'Tendencias',
    blog_category_id: '',
    imagen: '',
    imageFiles: [], // Archivos de imagen nuevos seleccionados
    currentImages: [], // URLs de imágenes actuales (para edición)
    contenido: '',
    subtitulos: '',
    fecha_publicacion: ''
  });
  
  const [showAlert, setShowAlert] = useState({ show: false, variant: '', message: '' });

  // Cargar datos iniciales (proteger contra doble invocación en StrictMode)
  const didLoadRef = useRef(false);
  useEffect(() => {
    if (didLoadRef.current) return; // ya cargado
    didLoadRef.current = true;
    cargarDatos();
  }, []);

  const cargarDatos = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Cargar todos los datos en paralelo
      const [
        serviciosResponse,
        usuariosResponse,
        blogsResponse,
        categoriasServiciosResponse,
        categoriasBlogResponse
      ] = await Promise.all([
  serviciosAPI.getAll({ includeAll: true }),
        usuariosAPI.getAll(),
        blogsAPI.getAll(true), // Incluir todos los blogs para admin
        categoriasAPI.getServicios(),
        categoriasAPI.getBlogs()
      ]);
      
      setServicios(serviciosResponse);
      setUsuarios(usuariosResponse);
      setBlogs(blogsResponse);
      // Normalizar: si la API devuelve strings convertir a objetos {id,name}
      setCategoriasServicios(categoriasServiciosResponse.map((c, idx) => (typeof c === 'string' ? { id: idx + 1, name: c } : c)));

      // Normalize blog categories into objects { id, name } so the admin UI can
      // render option labels and submit numeric ids (blog_category_id).
      // Also protect against empty/placeholder responses like { blog_category_id: 0, name: "" }
      const STATIC_CATEGORIES = [
        { id: 1, name: 'Tendencias' },
        { id: 2, name: 'Consejos' },
        { id: 3, name: 'Experiencias' }
      ];

      let categoriasBlogList = [];
      if (Array.isArray(categoriasBlogResponse) && categoriasBlogResponse.length > 0) {
        categoriasBlogList = categoriasBlogResponse.map((c, idx) => {
          if (!c && c !== 0) return null;
          if (typeof c === 'string') {
            const name = c;
            // try map to known ids if name matches
            const lower = String(name).toLowerCase();
            const foundStatic = STATIC_CATEGORIES.find(sc => sc.name.toLowerCase() === lower);
            const id = foundStatic ? foundStatic.id : (idx + 1);
            return { id, name };
          }
          if (typeof c === 'number') {
            return { id: c, name: String(c) };
          }
          if (typeof c === 'object') {
            // Accept fields like blog_category_id or id, and name or nombre
            const id = c.blog_category_id ?? c.id ?? c.ID ?? (idx + 1);
            const name = c.name || c.nombre || c.category || (id === 0 ? '' : String(id));
            return { id, name };
          }
          return null;
        }).filter(Boolean);
      }

      // If API returned nothing useful (empty names or a placeholder with id 0),
      // fallback to static categories so the admin always has the expected options.
      const hasUseful = categoriasBlogList.some(c => c && c.name && String(c.name).trim() !== '' && Number(c.id) > 0);
      if (!hasUseful) {
        categoriasBlogList = STATIC_CATEGORIES;
      } else {
        // Ensure static categories exist also when API returned a partial list
        for (const sc of STATIC_CATEGORIES) {
          if (!categoriasBlogList.find(x => Number(x.id) === sc.id)) {
            categoriasBlogList.push(sc);
          }
        }
        // Deduplicate by id, keep first occurrence
        const seen = new Set();
        categoriasBlogList = categoriasBlogList.filter(c => {
          if (seen.has(Number(c.id))) return false;
          seen.add(Number(c.id));
          return true;
        });
      }

      setCategoriasBlog(categoriasBlogList);
      
    } catch (err) {
      console.error('Error al cargar datos del admin:', err);
      setError('Error al cargar los datos. Algunos datos pueden no estar actualizados.');
      
      // Fallback a datos locales mínimos
      try {
        const usuariosGuardados = JSON.parse(localStorage.getItem('ambienteFestUsers') || '[]');
        setUsuarios(usuariosGuardados);
        
        const blogsGuardados = JSON.parse(localStorage.getItem('blogs') || '[]');
        setBlogs(blogsGuardados);
        
        // Sin datos de API, mostrar listas vacías
        setServicios([]);
        setCategoriasServicios([]);
        setCategoriasBlog([]);
      } catch (localError) {
        console.error('Error al cargar datos locales:', localError);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleServiceChange = (e) => {
    const { name, value, files, type } = e.target;
    
    // Manejar archivos de imagen - AGREGAR a los existentes, no reemplazar
    if (type === 'file' && name === 'imageFiles') {
      const newFiles = Array.from(files || []);
      
      // Validar que solo sean archivos JPEG
      const invalidFiles = newFiles.filter(file => 
        !file.type.includes('jpeg') && !file.type.includes('jpg')
      );
      
      if (invalidFiles.length > 0) {
        setShowAlert({
          show: true,
          variant: 'danger',
          message: `Solo se permiten imágenes JPEG. Archivos rechazados: ${invalidFiles.map(f => f.name).join(', ')}`
        });
        return;
      }
      
      // Agregar solo archivos JPEG válidos
      const validFiles = newFiles.filter(file => 
        file.type.includes('jpeg') || file.type.includes('jpg')
      );
      
      setFormServicio(prev => ({ 
        ...prev, 
        imageFiles: [...prev.imageFiles, ...validFiles] // Agregar nuevos archivos válidos a los existentes
      }));
      return;
    }
    
    // Si el campo es service_category_id, guardar también el nombre de la categoría
    if (name === 'service_category_id') {
      const selected = categoriasServicios.find(cat => String(cat.id) === String(value));
      setFormServicio(prev => ({ ...prev, service_category_id: value, categoria: selected ? selected.name : prev.categoria }));
    } else {
      setFormServicio(prev => ({ ...prev, [name]: value }));
    }
  };

  // Función para remover imagen actual (URLs existentes)
  const removeCurrentServiceImage = (imageIndex) => {
    setFormServicio(prev => ({
      ...prev,
      currentImages: prev.currentImages.filter((_, index) => index !== imageIndex)
    }));
  };

  // Función para remover archivo nuevo seleccionado
  const removeNewServiceImage = (fileIndex) => {
    setFormServicio(prev => ({
      ...prev,
      imageFiles: prev.imageFiles.filter((_, index) => index !== fileIndex)
    }));
  };

  // Función para limpiar todas las imágenes nuevas seleccionadas
  const clearNewServiceImages = () => {
    setFormServicio(prev => ({
      ...prev,
      imageFiles: []
    }));
  };

  const handleCreateService = () => {
    setServicioEditando(null);
    const firstCategory = categoriasServicios.filter(cat => cat && (cat.name || cat))[0];
    setFormServicio({
      nombre: '',
      descripcion: '',
      precio: '',
      categoria: firstCategory?.name || '',
      service_category_id: firstCategory?.id || '',
      imagen: '',
      imageFiles: [],
      currentImages: [],
      disponibilidad: '',
      proveedor: ''
    });
    setShowModalServicio(true);
  };

  const handleEditService = (servicio) => {
    setServicioEditando(servicio);
    const matched = categoriasServicios.find(cat => String(cat.name) === String(servicio.categoria) || String(cat.id) === String(servicio.service_category_id));
    
    // Usar las múltiples URLs si están disponibles, sino usar la URL principal
    const currentImages = servicio.imagenes && servicio.imagenes.length > 0 
      ? servicio.imagenes 
      : (servicio.imagen_url ? [servicio.imagen_url] : []);
    
    setFormServicio({
      nombre: servicio.nombre,
      descripcion: servicio.descripcion,
      precio: servicio.precio.toString(),
      categoria: servicio.categoria,
      service_category_id: matched ? String(matched.id) : (servicio.service_category_id || ''),
      imagen: servicio.imagen_url || '',
      imagen_url: servicio.imagen_data || servicio.imagen_url || '', // Mantener datos originales para re-envío
      imageFiles: [], // Al editar, no hay archivos seleccionados inicialmente
      currentImages: currentImages, // Múltiples imágenes actuales del servicio
      disponibilidad: servicio.disponibilidad,
      proveedor: servicio.proveedor
    });
    setShowModalServicio(true);
  };

  const handleDeleteService = async (id) => {
    if (window.confirm('¿Estás seguro de que deseas eliminar este servicio?')) {
      try {
        setLoading(true);
        await serviciosAPI.delete(id);
        
        // Actualizar la lista local
        setServicios(prev => prev.filter(s => s.id !== id));
        
        setShowAlert({
          show: true,
          variant: 'success',
          message: 'Servicio eliminado exitosamente'
        });
      } catch (error) {
        console.error('Error al eliminar servicio:', error);
        setShowAlert({
          show: true,
          variant: 'danger',
          message: 'Error al eliminar el servicio'
        });
      } finally {
        setLoading(false);
      }
    }
  };

  const handleSaveService = async (e) => {
    e.preventDefault();

    if (!formServicio.nombre || !formServicio.descripcion || !formServicio.precio) {
      setShowAlert({ show: true, variant: 'danger', message: 'Por favor completa todos los campos obligatorios' });
      return;
    }

    try {
      setLoading(true);
      
      // Combinar imágenes actuales con nuevas imágenes subidas
      let allImageUrls = [...formServicio.currentImages]; // Empezar con las imágenes actuales
      
      // Subir nuevas imágenes si hay archivos seleccionados
      let xanoImageObjects = []; // Objetos completos de Xano para la API
      
      if (formServicio.imageFiles && formServicio.imageFiles.length > 0) {
        try {
          console.log(`🚀 Intentando subir ${formServicio.imageFiles.length} archivos...`);
          const uploadResult = await xanoUploadImages(formServicio.imageFiles);
          // uploadResult es un array de objetos devueltos por Xano
          xanoImageObjects = Array.isArray(uploadResult) ? uploadResult : [];
          const uploadedUrls = xanoImageObjects.map(img => {
            const p = img?.path || img?.url || img?.file?.url;
            return p ? (p.startsWith('http') ? p : `https://x8ki-letl-twmt.n7.xano.io${p}`) : null;
          }).filter(Boolean);
          
          allImageUrls = [...allImageUrls, ...uploadedUrls]; // Agregar nuevas URLs para UI
          
          setShowAlert({
            show: true,
            variant: 'success',
            message: `✅ ${uploadedUrls.length} imagen${uploadedUrls.length > 1 ? 'es' : ''} subida${uploadedUrls.length > 1 ? 's' : ''} exitosamente`
          });
          
        } catch (uploadError) {
          console.error('Error al subir imágenes:', uploadError);
          
          // Mensaje más específico según el tipo de error
          let errorMessage = 'Error al subir imágenes. ';
          if (uploadError.message.includes('Xano no procesó')) {
            errorMessage += 'Intenta renombrar los archivos sin caracteres especiales o usando nombres más cortos.';
          } else if (uploadError.message.includes('Solo se permiten')) {
            errorMessage += 'Solo se permiten archivos JPEG.';
          } else {
            errorMessage += 'Verifica que los archivos sean válidos e intenta nuevamente.';
          }
          
          setShowAlert({
            show: true,
            variant: 'warning',
            message: errorMessage
          });
          
          // No parar el proceso, continuar con las imágenes que ya estaban
        }
      }
      
      // Preparar el campo image_url para Xano como array de objetos completos
      let imageUrlForXano = null;
      
      if (xanoImageObjects.length > 0) {
        // Enviar los objetos completos de Xano (con path, name, type, meta, etc.)
        imageUrlForXano = xanoImageObjects.length === 1 ? xanoImageObjects[0] : xanoImageObjects;
        
        console.log('📤 Enviando objetos completos a image_url:', imageUrlForXano);
        
      } else if (allImageUrls.length > 0) {
        // Convertir URLs existentes a objetos esperados por Xano
        const imageObjects = allImageUrls.map(url => ({
          path: url.replace('https://x8ki-letl-twmt.n7.xano.io', ''),
          name: url.split('/').pop(),
          type: 'image',
          access: 'public'
        }));

        imageUrlForXano = imageObjects.length === 1 ? imageObjects[0] : imageObjects;
      }

      const servicioData = {
        nombre: formServicio.nombre,
        descripcion: formServicio.descripcion,
        precio: parseFloat(formServicio.precio),
        categoria: formServicio.categoria,
        service_category_id: formServicio.service_category_id || null,
        imagen_url: imageUrlForXano,
        disponibilidad: formServicio.disponibilidad,
        proveedor: formServicio.proveedor,
        creado_por: user.id
      };

      let response;
      if (servicioEditando) {
        response = await serviciosAPI.update(servicioEditando.id, servicioData);

        // Si se seleccionaron archivos nuevos, subirlos y adjuntarlos
        if (formServicio.imageFiles && formServicio.imageFiles.length > 0) {
          try {
            const uploadResult = await xanoUploadImages(formServicio.imageFiles);
            await attachImagesToService(servicioEditando.id, uploadResult);
          } catch (err) {
            console.warn('No se pudieron adjuntar nuevas imágenes al servicio actualizado:', err);
          }
        }

        // Actualizar en la lista local
        setServicios(prev => prev.map(s => 
          s.id === servicioEditando.id ? { ...response, id: servicioEditando.id } : s
        ));

        setShowAlert({
          show: true,
          variant: 'success',
          message: ` Servicio actualizado exitosamente${allImageUrls.length > 0 ? ` con ${allImageUrls.length} imagen${allImageUrls.length > 1 ? 'es' : ''}` : ''}`
        });
      } else {
        // Crear el servicio primero sin imágenes
        const created = await serviciosAPI.create({
          nombre: formServicio.nombre,
          descripcion: formServicio.descripcion,
          precio: parseFloat(formServicio.precio),
          categoria: formServicio.categoria,
          service_category_id: formServicio.service_category_id || null,
          disponibilidad: formServicio.disponibilidad,
          proveedor: formServicio.proveedor,
          creado_por: user.id,
          // Por defecto crear servicios como activos
          estado: 'Active'
        });

        // Si ya hemos subido imágenes anteriormente en esta llamada (xanoImageObjects), úsalas
        try {
          let imagesToAttach = [];

          if (xanoImageObjects && xanoImageObjects.length > 0) {
            imagesToAttach = xanoImageObjects;
          } else if (formServicio.imageFiles && formServicio.imageFiles.length > 0) {
            // Subir imágenes ahora y adjuntarlas
            const uploaded = await xanoUploadImages(formServicio.imageFiles);
            imagesToAttach = Array.isArray(uploaded) ? uploaded : (uploaded.files || []);
          }

          if (imagesToAttach.length > 0) {
            await attachImagesToService(created.id, imagesToAttach);
          }

          // Intentar obtener el servicio recién creado desde la API para asegurar que tenga los campos actualizados
          let refreshed = created;
          try {
            if (serviciosAPI && serviciosAPI.getById) {
              refreshed = await serviciosAPI.getById(created.id);
            }
          } catch (fetchErr) {
            console.warn('No se pudo refrescar el servicio creado, se usará el objeto local:', fetchErr);
            // En caso de fallo, intentar inyectar image info mínima
            if (imagesToAttach.length > 0) {
              const uploadedUrls = imagesToAttach.map(img => img?.path || img?.url || img?.file?.url).filter(Boolean);
              refreshed = { ...created, imagenes: uploadedUrls };
            }
          }

          // Agregar a la lista local el servicio ya con imagenes/metadata
          setServicios(prev => [...prev, refreshed]);
        } catch (err) {
          console.error('Error subiendo/adjuntando imágenes al nuevo servicio:', err);
          // Aun si falla la subida, agregamos el servicio creado básico a la lista para que no se pierda
          setServicios(prev => [...prev, created]);
        }

        setShowAlert({
          show: true,
          variant: 'success',
          message: ` Servicio creado exitosamente${allImageUrls.length > 0 ? ` con ${allImageUrls.length} imagen${allImageUrls.length > 1 ? 'es' : ''}` : ''}`
        });
      }

      // Cerrar modal con un pequeño delay para que el usuario vea el mensaje
      setTimeout(() => {
        setShowModalServicio(false);
      }, 1500);
    } catch (error) {
      console.error('Error al guardar servicio:', error);
      setShowAlert({
        show: true,
        variant: 'danger',
        message: `Error al ${servicioEditando ? 'actualizar' : 'crear'} el servicio: ` + (error.response?.data?.message || error.message || 'Error desconocido')
      });
    } finally {
      setLoading(false);
    }
  };

  // Funciones para blogs
  const handleBlogChange = (e) => {
    const { name, value, files, type } = e.target;
    
    // Manejar archivos de imagen
    if (type === 'file' && name === 'imageFiles') {
      const fileArray = Array.from(files || []);
      
      // Validar que solo sean archivos JPEG
      const invalidFiles = fileArray.filter(file => 
        !file.type.includes('jpeg') && !file.type.includes('jpg')
      );
      
      if (invalidFiles.length > 0) {
        setShowAlert({
          show: true,
          variant: 'danger',
          message: `Solo se permiten imágenes JPEG. Archivos rechazados: ${invalidFiles.map(f => f.name).join(', ')}`
        });
        return;
      }
      
      // Agregar solo archivos JPEG válidos
      const validFiles = fileArray.filter(file => 
        file.type.includes('jpeg') || file.type.includes('jpg')
      );

      // Append: no reemplazar la lista existente para permitir seleccionar múltiples veces
      setFormBlog(prev => ({ ...prev, imageFiles: [...(prev.imageFiles || []), ...validFiles] }));
      return;
    }
    
    setFormBlog(prev => ({ ...prev, [name]: value }));
  };

  // Función para remover imagen actual de blog (URLs existentes)
  const removeCurrentBlogImage = (imageIndex) => {
    setFormBlog(prev => ({
      ...prev,
      currentImages: prev.currentImages.filter((_, index) => index !== imageIndex)
    }));
  };

  // Función para remover archivo nuevo de blog seleccionado
  const removeNewBlogImage = (fileIndex) => {
    setFormBlog(prev => ({
      ...prev,
      imageFiles: prev.imageFiles.filter((_, index) => index !== fileIndex)
    }));
  };

  const handleCreateBlog = () => {
    setBlogEditando(null);
    setFormBlog({
      titulo: '',
      categoria: 'Tendencias',
      blog_category_id: categoriasBlog && categoriasBlog[0] ? categoriasBlog[0].id : 1,
      imagen: '',
      imageFiles: [],
      currentImages: [],
      contenido: '',
      subtitulos: '',
      fecha_publicacion: new Date().toISOString().split('T')[0]
    });
    setShowModalBlog(true);
  };

  const handleEditBlog = (blog) => {
    setBlogEditando(blog);
    
    // Convertir image_url (posible array/obj) a array de URLs si es necesario
    let currentImages = [];
    if (Array.isArray(blog.imagenes) && blog.imagenes.length) {
      currentImages = blog.imagenes;
    } else if (blog.imagen_url) {
      // imagen_url puede ser string o objeto
      if (typeof blog.imagen_url === 'string') currentImages = [blog.imagen_url];
      else if (Array.isArray(blog.imagen_url)) {
        currentImages = blog.imagen_url.map(item => (typeof item === 'string' ? item : (item.path ? (item.path.startsWith('http') ? item.path : `https://x8ki-letl-twmt.n7.xano.io${item.path}`) : (item.url || item.file?.url || null)))).filter(Boolean);
      } else if (typeof blog.imagen_url === 'object' && blog.imagen_url.path) {
        const p = blog.imagen_url.path.startsWith('http') ? blog.imagen_url.path : `https://x8ki-letl-twmt.n7.xano.io${blog.imagen_url.path}`;
        currentImages = [p];
      }
    }
    
    setFormBlog({
      titulo: blog.titulo,
      categoria: blog.categoria,
      blog_category_id: blog.blog_category_id ?? blog.blogCategoryId ?? (typeof blog.categoria === 'number' ? Number(blog.categoria) : undefined),
      imagen: blog.imagen_url || blog.imagen || '',
      imageFiles: [], // Al editar, no hay archivos seleccionados inicialmente
      currentImages: currentImages, // Imágenes actuales del blog
      contenido: blog.contenido,
      subtitulos: blog.subtitulos || '',
      fecha_publicacion: blog.fecha_publicacion || blog.publication_date || ''
    });
    setShowModalBlog(true);
  };

  const handleDeleteBlog = async (blogId) => {
    if (window.confirm('¿Estás seguro de que deseas eliminar este blog?')) {
      try {
        setLoading(true);
        await blogsAPI.delete(blogId);
        
        // Actualizar la lista local
        setBlogs(prev => prev.filter(b => b.id !== blogId));
        
        setShowAlert({
          show: true,
          variant: 'success',
          message: 'Blog eliminado exitosamente'
        });
      } catch (error) {
        console.error('Error al eliminar blog:', error);
        setShowAlert({
          show: true,
          variant: 'danger',
          message: 'Error al eliminar el blog'
        });
      } finally {
        setLoading(false);
      }
    }
  };

  // Nota: Se removieron las acciones de aprobar/rechazar desde el panel.
  // La gestión de publicación queda simplificada: el admin puede crear, editar o eliminar.

  const handleSaveBlog = async (e) => {
    e.preventDefault();

    if (!formBlog.titulo || !formBlog.contenido) {
      setShowAlert({ show: true, variant: 'danger', message: 'Por favor completa título y contenido' });
      return;
    }

    try {
      setLoading(true);
      
      // Combinar imágenes actuales con nuevas imágenes subidas
      let allImageUrls = [...formBlog.currentImages]; // Empezar con las imágenes actuales
      
      // Subir nuevas imágenes si hay archivos seleccionados
      let xanoImageObjects = [];
      if (formBlog.imageFiles && formBlog.imageFiles.length > 0) {
        try {
          const uploadResult = await xanoUploadImages(formBlog.imageFiles);
          xanoImageObjects = Array.isArray(uploadResult) ? uploadResult : [];
          const uploadedUrls = xanoImageObjects.map(img => {
            const p = img?.path || img?.url || img?.file?.url;
            return p ? (p.startsWith('http') ? p : `https://x8ki-letl-twmt.n7.xano.io${p}`) : null;
          }).filter(Boolean);
          allImageUrls = [...allImageUrls, ...uploadedUrls]; // Agregar nuevas URLs
        } catch (uploadError) {
          console.error('Error al subir imágenes:', uploadError);
          setShowAlert({
            show: true,
            variant: 'warning',
            message: 'Error al subir algunas imágenes. Se guardará con las imágenes disponibles.'
          });
        }
      }

      // Preparar payload: preferir enviar objetos completos si están disponibles
      let imageUrlForXano = null;
      if (xanoImageObjects.length > 0) {
        imageUrlForXano = xanoImageObjects.length === 1 ? xanoImageObjects[0] : xanoImageObjects;
      } else if (allImageUrls.length > 0) {
        const objs = allImageUrls.map(url => ({
          path: url.replace('https://x8ki-letl-twmt.n7.xano.io', ''),
          name: url.split('/').pop(),
          type: 'image',
          access: 'public'
        }));
        imageUrlForXano = objs.length === 1 ? objs[0] : objs;
      }

      const blogData = {
        titulo: formBlog.titulo,
        subtitulos: formBlog.subtitulos,
        categoria: formBlog.categoria,
        blog_category_id: formBlog.blog_category_id || undefined,
        imagen_url: imageUrlForXano,
        contenido: formBlog.contenido,
        publication_date: formBlog.fecha_publicacion || new Date().toISOString(),
        estado: 'Active',
        autor_id: user.id
      };

      let response;
      if (blogEditando) {
        response = await blogsAPI.update(blogEditando.id, blogData);

        // Si se seleccionaron archivos nuevos, subirlos y adjuntarlos
        if (formBlog.imageFiles && formBlog.imageFiles.length > 0) {
          try {
            const uploadResult = await xanoUploadImages(formBlog.imageFiles);
            await attachImagesToBlog(blogEditando.id, uploadResult);
          } catch (err) {
            console.warn('No se pudieron adjuntar nuevas imágenes al blog actualizado:', err);
          }
        }

        // Actualizar en la lista local (intentar refrescar con la versión del servidor)
        try {
          const refreshed = await blogsAPI.getById(blogEditando.id);
          setBlogs(prev => prev.map(b => b.id === blogEditando.id ? refreshed : b));
        } catch (e) {
          setBlogs(prev => prev.map(b => b.id === blogEditando.id ? { ...response, id: blogEditando.id } : b));
        }

        setShowAlert({
          show: true,
          variant: 'success',
          message: `Blog actualizado exitosamente${allImageUrls.length > 0 ? ` con ${allImageUrls.length} imagen${allImageUrls.length > 1 ? 'es' : ''}` : ''}`
        });
      } else {
        // Crear el blog primero SIN imágenes para evitar problemas de mapeo o coerción
        const blogPayload = {
          titulo: formBlog.titulo,
          categoria: formBlog.categoria,
          contenido: formBlog.contenido,
          autor_id: user.id,
          // Por defecto crear blogs como activos
          estado: 'Active'
        };

  console.log(' Creando blog (sin imágenes):', blogPayload);
  const createdRaw = await blogsAPI.create(blogPayload);
  // blogsAPI.create returns a mapped blog (mapBlogFromXano) or raw object; intentar obtener id
  const created = (createdRaw && createdRaw.id) ? createdRaw : (createdRaw?.data || createdRaw);
  const createdId = created?.id || created?.ID || created?.blog_id || createdRaw?.id || null;
  console.log(' Resultado creación blog (raw/mapped):', { createdRaw, created, createdId });

  // Subir imágenes y asociarlas si hay archivos seleccionados
  if (formBlog.imageFiles && formBlog.imageFiles.length > 0 && createdId && !createdRaw?._is_fallback) {
          try {
            console.log(` Subiendo ${formBlog.imageFiles.length} imágenes para blog ${createdId}...`);
            const uploaded = await xanoUploadImages(formBlog.imageFiles);
            console.log(' Imágenes subidas:', uploaded);
            await attachImagesToBlog(createdId, uploaded);
            console.log(' Imágenes adjuntadas al blog', createdId);
          } catch (err) {
            console.error('Error subiendo/adjuntando imágenes al nuevo blog:', err);
            setShowAlert({ show: true, variant: 'warning', message: 'El blog se creó, pero hubo un problema al subir/adjuntar algunas imágenes.' });
          }
        }

        // Refrescar el blog creado para asegurar imagenes y campos (solo si no es fallback)
        if (createdRaw?._is_fallback) {
          console.warn('blogsAPI.create devolvió fallback; se omite getById y se añade localmente:', createdRaw);
          setBlogs(prev => [...prev, createdRaw]);
        } else {
          try {
            if (!createdId) throw new Error('createdId indefinido, no se puede refrescar');
            const refreshedBlog = await blogsAPI.getById(createdId);
            console.log(' Blog refrescado tras creación:', refreshedBlog);
            setBlogs(prev => [...prev, refreshedBlog]);
          } catch (fetchErr) {
            console.warn('No se pudo refrescar el blog creado, agregando el objeto creado localmente', fetchErr);
            const fallback = created && created.id ? created : { ...created, id: createdId || Date.now() };
            setBlogs(prev => [...prev, fallback]);
          }
        }

        setShowAlert({
          show: true,
          variant: 'success',
          message: ` Blog creado exitosamente${allImageUrls.length > 0 ? ` con ${allImageUrls.length} imagen${allImageUrls.length > 1 ? 'es' : ''}` : ''}`
        });
      }

      // Cerrar modal con delay para que el usuario vea el mensaje
      setTimeout(() => {
        setShowModalBlog(false);
      }, 1500);
    } catch (error) {
      console.error('Error al guardar blog:', error);
      setShowAlert({
        show: true,
        variant: 'danger',
        message: 'Error al guardar el blog'
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUser = async (userId) => {
    if (window.confirm('¿Estás seguro de que deseas eliminar este usuario?')) {
      try {
        setLoading(true);
        await usuariosAPI.delete(userId);
        
        // Actualizar la lista local
        setUsuarios(prev => prev.filter(u => u.id !== userId));
        
        setShowAlert({
          show: true,
          variant: 'success',
          message: 'Usuario eliminado exitosamente'
        });
      } catch (error) {
        console.error('Error al eliminar usuario:', error);
        setShowAlert({
          show: true,
          variant: 'danger',
          message: 'Error al eliminar el usuario'
        });
      } finally {
        setLoading(false);
      }
    }
  };

  const formatPrice = (price) => {
    return new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: 'CLP'
    }).format(price);
  };

  if (!user) {
    return null;
  }

  return (
    <div className="admin-panel" style={{ minHeight: '100vh', paddingTop: '120px' }}>
      {/* Navbar Admin */}
      <nav className="navbar navbar-expand-lg admin-navbar mb-4 fixed-top" style={{ top: '0' }}>
        <Container>
          <span className="navbar-brand">
            <i className="bi bi-shield-lock-fill"></i> Panel Administrador
            <span className="fw-bold ambiente-nombre"> | AmbienteFest</span>
          </span>
          <button 
            className="navbar-toggler" 
            type="button" 
            data-bs-toggle="collapse" 
            data-bs-target="#adminNav"
          >
            <span className="navbar-toggler-icon"></span>
          </button>
          <div className="collapse navbar-collapse" id="adminNav">
            <ul className="navbar-nav ms-auto">
              <li className="nav-item">
                <span className="nav-link">Hola, {user?.nombre}</span>
              </li>
              <li className="nav-item">
                <button 
                  className="nav-link btn btn-link"
                  onClick={() => {
                    logout();
                    navigate('/');
                  }}
                >
                  Cerrar Sesión
                </button>
              </li>
            </ul>
          </div>
        </Container>
      </nav>

      <Container fluid style={{ paddingTop: '80px' }}>
        {loading && (
          <div className="text-center mb-4">
            <Spinner animation="border" role="status" variant="primary">
              <span className="visually-hidden">Cargando...</span>
            </Spinner>
          </div>
        )}

        {showAlert.show && (
          <Alert 
            variant={showAlert.variant}
            onClose={() => setShowAlert({ ...showAlert, show: false })}
            dismissible
          >
            {showAlert.message}
          </Alert>
        )}

        {error && (
          <Alert variant="warning" className="mb-4">
            <Alert.Heading>Advertencia</Alert.Heading>
            <p>{error}</p>
            <Button variant="outline-warning" onClick={cargarDatos}>
              Reintentar carga de datos
            </Button>
          </Alert>
        )}

        {/* Mensaje de bienvenida */}
        <Alert variant="success" className="mb-4">
          <div className="d-flex align-items-center">
            <i className="bi bi-shield-lock-fill me-2 fs-4"></i>
            <div>
              <h5 className="mb-1">¡Bienvenido al Panel de Administración!</h5>
              <p className="mb-0">
                Hola <strong>{user?.nombre}</strong>, desde aquí puedes gestionar servicios, usuarios y blogs del sistema.
              </p>
            </div>
          </div>
        </Alert>

        {/* Navegación de pestañas */}
        <div className="d-flex justify-content-between align-items-center mb-4">
          <Nav variant="tabs">
            <Nav.Item>
              <Nav.Link 
                active={activeTab === 'servicios'}
                onClick={() => setActiveTab('servicios')}
              >
                Gestión de Servicios
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link 
                active={activeTab === 'usuarios'}
                onClick={() => setActiveTab('usuarios')}
              >
                Gestión de Usuarios
              </Nav.Link>
            </Nav.Item>
            <Nav.Item>
              <Nav.Link 
                active={activeTab === 'blogs'}
                onClick={() => setActiveTab('blogs')}
              >
                Gestión de Blogs
              </Nav.Link>
            </Nav.Item>
          </Nav>
          
          <div className="text-end">
            <small className="text-muted">Panel de Administración</small>
            <br />
            <small className="text-success">
              <i className="bi bi-check-circle"></i> Conectado como {user?.nombre}
            </small>
          </div>
        </div>

        {/* Gestión de Servicios */}
        {activeTab === 'servicios' && (
          <section className="admin-section">
            <div className="d-flex justify-content-between align-items-center mb-4">
              <h2 className="h4">Gestión de Servicios</h2>
              <Button variant="primary" className="btn-admin" onClick={handleCreateService}>
                <i className="bi bi-plus-circle"></i> Nuevo Servicio
              </Button>
            </div>
            
            <div className="table-responsive">
              <Table striped bordered hover>
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Categoría</th>
                    <th>Precio</th>
                    <th>Disponibilidad</th>
                    <th>Proveedor</th>
                    <th>Descripción</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {servicios.length > 0 ? servicios.map((servicio, sidx) => {
                    // Resolve category name from categoriasServicios (by id) if available
                    const catId = servicio.service_category_id ?? servicio.service_category_id;
                    const resolvedCat = categoriasServicios && categoriasServicios.length
                      ? (categoriasServicios.find(c => String(c.id) === String(catId)) || categoriasServicios.find(c => (c.name || c.nombre) === servicio.categoria))
                      : null;
                    const categoriaName = resolvedCat ? (resolvedCat.name || resolvedCat.nombre || resolvedCat.category) : (servicio.categoria || 'Sin categoría');

                    return (
                      <tr key={servicio.id ?? `serv-${sidx}`}>
                        <td>
                          <div>
                            <strong>{servicio.nombre || servicio.name}</strong>
                          </div>
                        </td>
                        <td>
                          <span className="badge bg-secondary">{categoriaName}</span>
                        </td>
                        <td>{formatPrice(servicio.precio ?? servicio.price ?? servicio.precio)}</td>
                        <td>{servicio.disponibilidad ?? servicio.availability}</td>
                        <td>{servicio.proveedor ?? servicio.provider}</td>
                        <td>
                          <small className="text-muted">{(servicio.descripcion || servicio.description || '').substring(0, 120)}</small>
                        </td>
                        <td>
                          <span className="badge badge-aprobado">Activo</span>
                        </td>
                        <td>
                          <div className="d-flex gap-1">
                            <Button 
                              variant="outline-primary" 
                              size="sm"
                              onClick={() => handleEditService(servicio)}
                            >
                              <i className="bi bi-pencil"></i>
                            </Button>
                            <Button 
                              variant="outline-danger" 
                              size="sm"
                              onClick={() => handleDeleteService(servicio.id)}
                            >
                              <i className="bi bi-trash"></i>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  }) : (
                    <tr>
                      <td colSpan="8" className="text-center text-muted py-4">
                        No hay servicios registrados
                      </td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </div>
          </section>
        )}

        {/* Gestión de Usuarios */}
        {activeTab === 'usuarios' && (
          <section className="admin-section">
            <div className="d-flex justify-content-between align-items-center mb-4">
              <h2 className="h4 mb-0">Gestión de Usuarios</h2>
              <Button variant="primary" className="btn-admin" onClick={() => { setShowModalUsuario(true); setFormUsuario({ nombre:'', apellidos:'', email:'', password:'', rol:'cliente' }); }}>
                <i className="bi bi-plus-circle"></i> Nuevo Usuario
              </Button>
            </div>
            <div className="table-responsive">
              <Table striped bordered hover>
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Nombre</th>
                    <th>Email</th>
                    <th>Rol</th>
                    <th>Fecha Registro</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {usuarios.length > 0 ? usuarios.map((usuario, uidx) => (
                    <tr key={usuario.id ?? `user-${uidx}`}>
                      <td>{usuario.id}</td>
                      <td>
                        <strong>{usuario.nombre || usuario.name} {usuario.apellidos || usuario.last_name}</strong>
                      </td>
                      <td>{usuario.email}</td>
                      <td>
                        <Badge bg={(usuario.role_id === 2 || usuario.rol_id === 2 || usuario.rol === 'admin') ? 'danger' : 'primary'}>
                          {(usuario.role_id === 2 || usuario.rol_id === 2 || usuario.rol === 'admin') ? 'Administrador' : 'Cliente'}
                        </Badge>
                      </td>
                      <td>{usuario.creado_en || usuario.fechaRegistro}</td>
                      <td>
                        {usuario.id !== user.id && (
                          <Button 
                            variant="outline-danger" 
                            size="sm"
                            onClick={() => handleDeleteUser(usuario.id)}
                          >
                            <i className="bi bi-trash"></i>
                          </Button>
                        )}
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan="6" className="text-center text-muted py-4">
                        No hay usuarios registrados
                      </td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </div>
          </section>
        )}

        {/* Modal para crear/editar usuario */}
        <Modal show={showModalUsuario} onHide={() => setShowModalUsuario(false)}>
          <Modal.Header closeButton>
            <Modal.Title>Nuevo Usuario</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            <Form onSubmit={async (e) => {
              e.preventDefault();
              // Validación mínima
              if (!formUsuario.nombre || !formUsuario.apellidos || !formUsuario.email || !formUsuario.password) {
                setShowAlert({ show: true, variant: 'danger', message: 'Completa todos los campos obligatorios' });
                return;
              }

              try {
                setLoading(true);
                // usuariosAPI.create expects spanish fields (nombre, apellidos, email, password) and uses frontendUser.rol
                const payload = { ...formUsuario };
                const created = await usuariosAPI.create(payload);
                // Mapear y limpiar contraseña
                const createdClean = { ...created };
                delete createdClean.password;

                setUsuarios(prev => [...prev, createdClean]);
                setShowAlert({ show: true, variant: 'success', message: 'Usuario creado exitosamente' });
                setShowModalUsuario(false);
              } catch (err) {
                console.error('Error creando usuario desde Admin:', err);
                setShowAlert({ show: true, variant: 'danger', message: 'Error al crear el usuario' });
              } finally {
                setLoading(false);
              }
            }}>
              <Form.Group className="mb-2">
                <Form.Label>Nombre *</Form.Label>
                <Form.Control type="text" value={formUsuario.nombre} onChange={(e) => setFormUsuario(prev => ({ ...prev, nombre: e.target.value }))} required />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Apellidos *</Form.Label>
                <Form.Control type="text" value={formUsuario.apellidos} onChange={(e) => setFormUsuario(prev => ({ ...prev, apellidos: e.target.value }))} required />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Email *</Form.Label>
                <Form.Control type="email" value={formUsuario.email} onChange={(e) => setFormUsuario(prev => ({ ...prev, email: e.target.value }))} required />
              </Form.Group>
              <Form.Group className="mb-2">
                <Form.Label>Contraseña *</Form.Label>
                <Form.Control type="password" value={formUsuario.password} onChange={(e) => setFormUsuario(prev => ({ ...prev, password: e.target.value }))} required />
              </Form.Group>
              <Form.Group className="mb-3">
                <Form.Label>Rol *</Form.Label>
                <Form.Select value={formUsuario.rol} onChange={(e) => setFormUsuario(prev => ({ ...prev, rol: e.target.value }))}>
                  <option value="cliente">Cliente</option>
                  <option value="admin">Administrador</option>
                </Form.Select>
              </Form.Group>

              <Button type="submit" variant="primary" className="w-100">Crear Usuario</Button>
            </Form>
          </Modal.Body>
        </Modal>

        {/* Gestión de Blogs */}
        {activeTab === 'blogs' && (
          <section className="admin-section">
            <div className="d-flex justify-content-between align-items-center mb-4">
              <h2 className="h4">Gestión de Blogs</h2>
                {isAdmin && (
                  <Button variant="primary" className="btn-admin" onClick={handleCreateBlog}>
                    <i className="bi bi-plus-circle"></i> Nuevo Blog
                  </Button>
                )}
            </div>
            
            <div className="table-responsive">
              <Table striped bordered hover>
                <thead>
                  <tr>
                    <th>Título</th>
                    <th>Subtítulo</th>
                    <th>Descripción</th>
                    <th>Categoría</th>
                    <th>Fecha de Publicación</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {blogs.length > 0 ? blogs.map((blog, bidx) => (
                    <tr key={blog.id ?? `blog-${bidx}`}>
                      <td>
                        <strong>{blog.titulo || blog.title}</strong>
                      </td>
                      <td>
                        <small className="text-muted">{blog.subtitulos || ''}</small>
                      </td>
                      <td>
                        <small className="text-muted">{blog.contenido ? `${String(blog.contenido).substring(0, 200)}` : ''}</small>
                      </td>
                      <td>
                        {(() => {
                          const catId = blog.blog_category_id ?? blog.blogCategoryId ?? null;
                          const catObj = categoriasBlog && categoriasBlog.find(c => Number(c.id) === Number(catId));
                          return <Badge bg="info">{catObj ? catObj.name : (blog.categoria || 'Sin categoría')}</Badge>;
                        })()}
                      </td>
                      <td>{blog.publication_date || blog.fecha_publicacion || blog.fecha}</td>
                      <td>
                        <span className="badge badge-aprobado" style={{ backgroundColor: ((blog.estado || blog.status || '') + '').toLowerCase().includes('active') || ((blog.estado || '') + '').toLowerCase().includes('public') ? '#198754' : undefined }}>
                          {(blog.estado || blog.status || 'Activo')}
                        </span>
                      </td>
                      <td>
                        {isAdmin ? (
                          <div className="d-flex gap-1">
                            <Button 
                              variant="outline-primary" 
                              size="sm"
                              onClick={() => handleEditBlog(blog)}
                            >
                              <i className="bi bi-pencil"></i>
                            </Button>
                            <Button 
                              variant="outline-danger" 
                              size="sm"
                              onClick={() => handleDeleteBlog(blog.id)}
                            >
                              <i className="bi bi-trash"></i>
                            </Button>
                          </div>
                        ) : (
                          <small className="text-muted">No permitido</small>
                        )}
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan="7" className="text-center text-muted py-4">
                        No hay blogs registrados
                      </td>
                    </tr>
                  )}
                </tbody>
              </Table>
            </div>
          </section>
        )}
      </Container>

      {/* Modal para Nuevo/Editar Servicio */}
      <Modal show={showModalServicio} onHide={() => setShowModalServicio(false)}>
        <Modal.Header closeButton>
          <Modal.Title>
            {servicioEditando ? 'Editar Servicio' : 'Nuevo Servicio'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {/* Alert dentro del modal */}
          {showAlert.show && (
            <Alert 
              variant={showAlert.variant}
              onClose={() => setShowAlert({ ...showAlert, show: false })}
              dismissible
              className="mb-3"
            >
              {showAlert.message}
            </Alert>
          )}
          
          <Form onSubmit={handleSaveService}>
            <Form.Group className="mb-2">
              <Form.Label>Nombre *</Form.Label>
              <Form.Control
                type="text"
                name="nombre"
                value={formServicio.nombre}
                onChange={handleServiceChange}
                required
              />
            </Form.Group>

            <Form.Group className="mb-2">
              <Form.Label>Descripción *</Form.Label>
              <Form.Control
                as="textarea"
                rows={3}
                name="descripcion"
                value={formServicio.descripcion}
                onChange={handleServiceChange}
                required
                placeholder="Descripción del servicio"
              />
            </Form.Group>

            <Form.Group className="mb-2">
              <Form.Label>Precio *</Form.Label>
              <Form.Control
                type="number"
                name="precio"
                value={formServicio.precio}
                onChange={handleServiceChange}
                required
                placeholder="Precio en CLP"
              />
            </Form.Group>

            <Form.Group className="mb-2">
              <Form.Label>Disponibilidad *</Form.Label>
              <Form.Control
                type="text"
                name="disponibilidad"
                value={formServicio.disponibilidad}
                onChange={handleServiceChange}
                required
                placeholder="Ej: Lunes a Viernes"
              />
            </Form.Group>

            <Form.Group className="mb-2">
              <Form.Label>Categoría *</Form.Label>
              <Form.Select
                name="categoria"
                value={formServicio.categoria}
                onChange={handleServiceChange}
                required
                disabled={categoriasServicios.length === 0}
              >
                {categoriasServicios.length === 0 ? (
                  <option value="">No hay categorías disponibles</option>
                ) : (
                  categoriasServicios.filter(cat => cat && (cat.name || cat)).map(cat => (
                    <option key={cat.id || cat} value={cat.name || cat}>{cat.name || cat}</option>
                  ))
                )}
              </Form.Select>
              {categoriasServicios.length === 0 && (
                <Form.Text className="text-muted">
                  Las categorías se cargan desde la base de datos. Verifica la conexión a Xano.
                </Form.Text>
              )}
            </Form.Group>

            {/* Campo oculto para almacenar el service_category_id (enviarlo al backend) */}
            <Form.Control type="hidden" name="service_category_id" value={formServicio.service_category_id} onChange={handleServiceChange} />

            <Form.Group className="mb-2">
              <Form.Label>Proveedor *</Form.Label>
              <Form.Control
                type="text"
                name="proveedor"
                value={formServicio.proveedor}
                onChange={handleServiceChange}
                required
                placeholder="Nombre del proveedor"
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Imágenes</Form.Label>
              <MultiFileInput
                name="imageFiles"
                accept="image/jpeg,image/jpg,.jpg,.jpeg"
                multiple={true}
                onChange={handleServiceChange}
                files={formServicio.imageFiles}
                placeholder="Selecciona imágenes JPEG para el servicio"
              />
              <Form.Text className="text-muted">
                <i className="bi bi-info-circle"></i> Solo se permiten imágenes JPEG/JPG
              </Form.Text>
              
              {/* Mostrar imágenes actuales */}
              {formServicio.currentImages?.length > 0 && (
                <div className="mt-3">
                  <small className="text-muted d-block mb-2">Imágenes actuales:</small>
                  <ImagePreview 
                    images={formServicio.currentImages} 
                    onRemove={removeCurrentServiceImage}
                    maxHeight="120px"
                  />
                </div>
              )}
              
              {/* Mostrar preview de nuevas imágenes seleccionadas */}
              {formServicio.imageFiles?.length > 0 ? (
                <div className="mt-3">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <small className="text-success">
                      <i className="bi bi-check-circle"></i> Nuevas imágenes ({formServicio.imageFiles.length}):
                    </small>
                    <Button 
                      variant="outline-secondary" 
                      size="sm" 
                      onClick={clearNewServiceImages}
                      title="Limpiar todas las imágenes nuevas"
                    >
                      <i className="bi bi-trash"></i> Limpiar
                    </Button>
                  </div>
                  <ImagePreview 
                    images={formServicio.imageFiles} 
                    onRemove={removeNewServiceImage}
                    maxHeight="120px"
                  />
                </div>
              ) : (
                <div className="mt-3 p-3 border border-dashed border-secondary rounded text-center">
                  <i className="bi bi-cloud-upload text-muted" style={{ fontSize: '2rem' }}></i>
                  <p className="text-muted mb-0">
                    No hay imágenes seleccionadas
                  </p>
                  <small className="text-muted">
                    Haz clic en el botón "Examinar" y selecciona una o más imágenes
                  </small>
                </div>
              )}
            </Form.Group>

            <Button type="submit" variant="primary" className="w-100 btn-admin" disabled={loading}>
              {loading ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Guardando...
                </>
              ) : (
                servicioEditando ? 'Actualizar Servicio' : 'Guardar Servicio'
              )}
            </Button>
          </Form>
        </Modal.Body>
      </Modal>

      {/* Modal para Nuevo/Editar Blog */}
      <Modal show={showModalBlog} onHide={() => setShowModalBlog(false)} size="lg">
        <Modal.Header closeButton>
          <Modal.Title>
            {blogEditando ? 'Editar Blog' : 'Nuevo Blog'}
          </Modal.Title>
        </Modal.Header>
        <Modal.Body>
          {/* Alert dentro del modal de blog */}
          {showAlert.show && (
            <Alert 
              variant={showAlert.variant}
              onClose={() => setShowAlert({ ...showAlert, show: false })}
              dismissible
              className="mb-3"
            >
              {showAlert.message}
            </Alert>
          )}
          
          <Form onSubmit={handleSaveBlog}>
            <Form.Group className="mb-3">
              <Form.Label>Subtítulo</Form.Label>
              <Form.Control
                type="text"
                name="subtitulos"
                value={formBlog.subtitulos}
                onChange={handleBlogChange}
                placeholder="Subtítulo del blog"
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Fecha de publicación</Form.Label>
              <Form.Control
                type="date"
                name="fecha_publicacion"
                value={formBlog.fecha_publicacion}
                onChange={handleBlogChange}
              />
            </Form.Group>
            <Form.Group className="mb-3">
              <Form.Label>Título *</Form.Label>
              <Form.Control
                type="text"
                name="titulo"
                value={formBlog.titulo}
                onChange={handleBlogChange}
                required
                placeholder="Título del blog"
              />
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Categoría *</Form.Label>
              <Form.Select
                name="blog_category_id"
                value={formBlog.blog_category_id ?? ''}
                onChange={(e) => {
                  const selectedId = e.target.value;
                  const found = categoriasBlog.find(c => String(c.id) === String(selectedId));
                  setFormBlog(prev => ({ ...prev, blog_category_id: selectedId, categoria: found ? found.name : prev.categoria }));
                }}
                required
                disabled={categoriasBlog.length === 0}
              >
                {categoriasBlog.length === 0 ? (
                  <option value="">No hay categorías disponibles</option>
                ) : (
                  categoriasBlog.map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.name}</option>
                  ))
                )}
              </Form.Select>
              {categoriasBlog.length === 0 && (
                <Form.Text className="text-muted">
                  Las categorías se cargan desde la base de datos. Verifica la conexión a Xano.
                </Form.Text>
              )}
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Imágenes</Form.Label>
              <MultiFileInput
                name="imageFiles"
                accept="image/jpeg,image/jpg,.jpg,.jpeg"
                multiple={true}
                onChange={handleBlogChange}
                files={formBlog.imageFiles}
                placeholder="Selecciona imágenes JPEG para el blog"
              />
              <Form.Text className="text-muted">
                <i className="bi bi-info-circle"></i> Solo se permiten imágenes JPEG/JPG
              </Form.Text>
              
              {/* Mostrar imágenes actuales */}
              {formBlog.currentImages?.length > 0 && (
                <div className="mt-3">
                  <small className="text-muted d-block mb-2">Imágenes actuales:</small>
                  <ImagePreview 
                    images={formBlog.currentImages} 
                    onRemove={removeCurrentBlogImage}
                    maxHeight="120px"
                  />
                </div>
              )}
              
              {/* Mostrar preview de nuevas imágenes seleccionadas */}
              {formBlog.imageFiles?.length > 0 && (
                <div className="mt-3">
                  <small className="text-success d-block mb-2">
                    Nuevas imágenes ({formBlog.imageFiles.length}):
                  </small>
                  <ImagePreview 
                    images={formBlog.imageFiles} 
                    onRemove={removeNewBlogImage}
                    maxHeight="120px"
                  />
                </div>
              )}
            </Form.Group>

            <Form.Group className="mb-3">
              <Form.Label>Contenido *</Form.Label>
              <Form.Control
                as="textarea"
                rows={8}
                name="contenido"
                value={formBlog.contenido}
                onChange={handleBlogChange}
                required
                placeholder="Contenido del blog..."
              />
            </Form.Group>

            <Button type="submit" variant="primary" className="w-100 btn-admin" disabled={loading}>
              {loading ? (
                <>
                  <Spinner animation="border" size="sm" className="me-2" />
                  Guardando...
                </>
              ) : (
                blogEditando ? 'Actualizar Blog' : 'Guardar Blog'
              )}
            </Button>
          </Form>
        </Modal.Body>
      </Modal>
    </div>
  );
};

export default Admin;
