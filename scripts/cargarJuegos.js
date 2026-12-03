require("dotenv").config();
const mongoose = require("mongoose");
const Juego = require("../models/Juego");
const juegos = require("../data/juegos-exploradores.json");

const cargarJuegos = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("Conectado a MongoDB");

    let nuevos = 0;
    let actualizados = 0;

    for (const juego of juegos) {
      const filtro = { nivel: juego.nivel, sesion: juego.sesion };
      const existe = await Juego.findOne(filtro);

      await Juego.findOneAndUpdate(filtro, juego, { upsert: true, runValidators: true });

      if (existe) {
        actualizados++;
      } else {
        nuevos++;
      }
    }

    console.log(`Juegos nuevos: ${nuevos}. Juegos actualizados: ${actualizados}.`);
  } catch (error) {
    console.log("Error al cargar los juegos:", error.message);
  } finally {
    await mongoose.disconnect();
  }
};

cargarJuegos();
