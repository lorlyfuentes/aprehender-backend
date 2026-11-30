const mongoose = require("mongoose");

const registroAccesoSchema = new mongoose.Schema(
  {
    usuario: { type: mongoose.Schema.Types.ObjectId, ref: "Usuario", required: true },
    rol: { type: String, required: true, enum: ["docente", "terapeuta", "admin"] },
    nino: { type: mongoose.Schema.Types.ObjectId, ref: "Nino", required: true },
    accion: { type: String, required: true, enum: ["ver_asignados", "ver_sin_asignar"] },
  },
  { timestamps: true }
);

module.exports = mongoose.model("RegistroAcceso", registroAccesoSchema);
