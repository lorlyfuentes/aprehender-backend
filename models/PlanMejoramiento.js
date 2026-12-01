const mongoose = require("mongoose");

const objetivoSchema = new mongoose.Schema({
  habilidad: { type: String, required: true, enum: ["escucha", "escritura", "lectura"] },
  descripcion: { type: String, required: true },
});

const planMejoramientoSchema = new mongoose.Schema(
  {
    nino: { type: mongoose.Schema.Types.ObjectId, ref: "Nino", required: true },
    docente: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario", required: true },
    terapeuta: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario", required: true },
    creadoPor: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario", required: true },
    nivel: { type: String, required: true, enum: ["Exploradores", "Aventureros", "Expertos"] },
    objetivos: { type: [objetivoSchema], required: true },
    ejercicios: [{ type: mongoose.Schema.Types.ObjectId, ref: "Ejercicio" }],
    fechaInicio: { type: Date, required: true },
    semanas: { type: Number, default: 12 },
    sesionesGuiadas: { type: Number, default: 1 },
    sesionesAutonomas: { type: Number, default: 2 },
    fechaRevision: { type: Date, required: true },
    observaciones: { type: String },
    estado: { type: String, default: "activo", enum: ["activo", "finalizado"] },
  },
  { timestamps: true }
);

module.exports = mongoose.model("PlanMejoramiento", planMejoramientoSchema);
