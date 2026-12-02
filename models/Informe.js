const mongoose = require("mongoose");

const avanceObjetivoSchema = new mongoose.Schema({
  descripcion: { type: String, required: true },
  avance: { type: String, required: true, enum: ["logrado", "en_proceso", "sin_avance"] },
  comentario: { type: String },
});

const informeSchema = new mongoose.Schema(
  {
    plan: { type: mongoose.Schema.Types.ObjectId, ref: "PlanMejoramiento", required: true },
    nino: { type: mongoose.Schema.Types.ObjectId, ref: "Nino", required: true },
    elaboradoPor: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario", required: true },
    tipo: { type: String, required: true, enum: ["seguimiento", "final"] },
    periodoInicio: { type: Date, required: true },
    periodoFin: { type: Date, required: true },
    avanceObjetivos: { type: [avanceObjetivoSchema], required: true },
    queMejoro: { type: String, required: true },
    queFalta: { type: String, required: true },
    ajustes: { type: String },
    recomendacionSiguienteNivel: {
      type: String,
      enum: ["Exploradores", "Aventureros", "Expertos"],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Informe", informeSchema);
