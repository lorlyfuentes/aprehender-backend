const mongoose = require("mongoose");

const pagoSchema = new mongoose.Schema(
  {
    familia: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario", required: true },
    plan: { type: String, required: true, enum: ["acompanado"] },
    monto: { type: Number, required: true, min: 0 },
    medioPago: { type: String, required: true, enum: ["bre_b", "transferencia", "consignacion"] },
    referencia: { type: String, required: true, unique: true },
    fechaPago: { type: Date, required: true },
    estado: {
      type: String,
      default: "pendiente",
      enum: ["pendiente", "aprobado", "rechazado"],
    },
    revisadoPor: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario" },
    fechaRevision: { type: Date },
    motivoRechazo: { type: String },
    vigenciaHasta: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Pago", pagoSchema);
