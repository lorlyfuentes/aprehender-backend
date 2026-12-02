const mongoose = require("mongoose");

const sesionSchema = new mongoose.Schema(
  {
    plan: { type: mongoose.Schema.Types.ObjectId, ref: "PlanMejoramiento", required: true },
    nino: { type: mongoose.Schema.Types.ObjectId, ref: "Nino", required: true },
    dirigidaPor: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario", required: true },
    fecha: { type: Date, required: true },
    tipo: { type: String, required: true, enum: ["guiada", "autonoma", "presencial"] },
    ejercicios: [{ type: mongoose.Schema.Types.ObjectId, ref: "Ejercicio" }],
    resultados: { type: String, required: true },
    observaciones: { type: String },
    tareasCasa: [{ type: String }],
  },
  { timestamps: true }
);

module.exports = mongoose.model("Sesion", sesionSchema);
