const mongoose = require("mongoose");

const TIPOS_ERROR = [
  "confunde_b_d",
  "confunde_p_g_q",
  "confunde_m_n",
  "omite_letras",
  "omite_silabas",
  "orden_silabas",
  "separacion_palabras",
  "mayusculas_puntuacion",
  "otro",
];

const progresoSchema = new mongoose.Schema(
  {
    nino: { type: mongoose.Schema.Types.ObjectId, ref: "Nino", required: true },
    plan: { type: mongoose.Schema.Types.ObjectId, ref: "PlanMejoramiento", required: true },
    sesion: { type: mongoose.Schema.Types.ObjectId, ref: "Sesion" },
    juego: { type: mongoose.Schema.Types.ObjectId, ref: "Juego" },
    registradoPor: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario", required: true },
    fecha: { type: Date, required: true },
    tipoError: { type: String, required: true, enum: TIPOS_ERROR },
    intentos: { type: Number, required: true, min: 1 },
    errores: { type: Number, required: true, min: 0 },
    nota: { type: String },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Progreso", progresoSchema);
module.exports.TIPOS_ERROR = TIPOS_ERROR;
