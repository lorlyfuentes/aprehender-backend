require('dotenv').config();

const variablesObligatorias = ['MONGO_URI', 'JWT_SECRET', 'CLAVE_ENCRIPTACION', 'FRONTEND_URL'];
const faltantes = variablesObligatorias.filter((nombre) => !process.env[nombre]);

if (faltantes.length > 0) {
  console.error('Faltan variables de entorno:', faltantes.join(', '));
  process.exit(1);
}

const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const usuariosRoutes = require('./routes/usuarios');
const ejerciciosRoutes = require('./routes/ejercicios');
const acudientesRoutes = require('./routes/acudientes');
const ninosRoutes = require('./routes/ninos');
const planesRoutes = require('./routes/planes');
const sesionesRoutes = require('./routes/sesiones');
const progresoRoutes = require('./routes/progreso');
const pagosRoutes = require('./routes/pagos');
const informesRoutes = require('./routes/informes');
const juegosRoutes = require('./routes/juegos');

const app = express();
app.use(helmet());
app.use(cors({ origin: process.env.FRONTEND_URL }));
app.use(express.json());
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/ejercicios', ejerciciosRoutes);
app.use('/api/acudientes', acudientesRoutes);
app.use('/api/ninos', ninosRoutes);
app.use('/api/planes', planesRoutes);
app.use('/api/sesiones', sesionesRoutes);
app.use('/api/progreso', progresoRoutes);
app.use('/api/pagos', pagosRoutes);
app.use('/api/informes', informesRoutes);
app.use('/api/juegos', juegosRoutes);

app.use((req, res) => {
  res.status(404).json({ mensaje: 'Ruta no encontrada' });
});

app.use((error, req, res, next) => {
  console.error(error.stack);
  const estado = error.status || 500;
  const respuesta = {
    mensaje: estado === 500 ? 'Error interno del servidor' : 'La solicitud no es válida',
  };
  if (process.env.NODE_ENV !== 'production') {
    respuesta.detalle = error.message;
  }
  res.status(estado).json(respuesta);
});

const PORT = process.env.PORT || 3000;

mongoose.connect(process.env.MONGO_URI)
  .then(() => {
    console.log('Conectado a MongoDB');
    app.listen(PORT, () => {
      console.log(`Servidor corriendo en http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.log('Error al conectar a MongoDB:', error.message);
  });
  