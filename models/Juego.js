const mongoose = require("mongoose");
const { TIPOS_ERROR } = require("./Progreso");

const rondaSchema = new mongoose.Schema({
  texto: { type: String },
  audio: { type: String },
  pista: { type: String },
  opciones: [{ type: String }],
  correcta: { type: String },
  letra: { type: String },
  palabras: [{ type: String }],
  correctas: [{ type: String }],
  extra: [{ type: String }],
});

const juegoSchema = new mongoose.Schema(
  {
    nivel: { type: String, required: true, enum: ["Exploradores", "Aventureros", "Expertos"] },
    semana: { type: Number, required: true, min: 1, max: 12 },
    sesion: { type: Number, required: true, min: 1, max: 36 },
    habilidad: {
      type: String,
      required: true,
      enum: ["escucha", "escritura", "lectura", "integradas"],
    },
    foco: { type: String, required: true },
    titulo: { type: String, required: true },
    descripcion: { type: String, required: true },
    mecanica: {
      type: String,
      required: true,
      enum: ["sonido", "opciones", "grid", "armar", "ordenar", "cuaderno"],
    },
    consigna: { type: String, required: true },
    tipoError: { type: String, required: true, enum: TIPOS_ERROR },
    cuaderno: { type: String },
    rondas: {
      type: [rondaSchema],
      validate: {
        validator: (lista) => lista.length > 0,
        message: "El juego debe tener al menos una ronda",
      },
    },
  },
  { timestamps: true }
);

juegoSchema.index({ nivel: 1, sesion: 1 }, { unique: true });

module.exports = mongoose.model("Juego", juegoSchema);
