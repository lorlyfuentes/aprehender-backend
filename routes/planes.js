const express = require("express");
const router = express.Router();
const { body, validationResult } = require("express-validator");
const PlanMejoramiento = require("../models/PlanMejoramiento");
const Nino = require("../models/Nino");
const verificarToken = require("../middlewares/verificarToken");
const soloDocenteOTerapeuta = require("../middlewares/soloDocenteOTerapeuta");
const { encriptar } = require("../utils/encriptacion");

const validarPlan = [
  body("ninoId").isMongoId().withMessage("El id del niño no es válido"),
  body("nivel")
    .isIn(["Exploradores", "Aventureros", "Expertos"])
    .withMessage("El nivel no es válido"),
  body("objetivos")
    .isArray({ min: 1 })
    .withMessage("Debe tener al menos un objetivo"),
  body("objetivos.*.habilidad")
    .isIn(["escucha", "escritura", "lectura"])
    .withMessage("La habilidad del objetivo no es válida"),
  body("objetivos.*.descripcion")
    .trim()
    .notEmpty()
    .withMessage("Cada objetivo debe tener una descripción"),
  body("ejercicios").optional().isArray().withMessage("Los ejercicios deben ser una lista"),
  body("ejercicios.*").isMongoId().withMessage("El id de un ejercicio no es válido"),
  body("fechaInicio")
    .isISO8601()
    .withMessage("La fecha de inicio debe tener el formato AAAA-MM-DD"),
  body("fechaRevision")
    .isISO8601()
    .withMessage("La fecha de revisión debe tener el formato AAAA-MM-DD"),
  body("observaciones").optional().trim(),
];

router.post("/", verificarToken, soloDocenteOTerapeuta, validarPlan, async (req, res) => {
  const errores = validationResult(req);
  if (!errores.isEmpty()) {
    return res.status(400).json({ errores: errores.array() });
  }

  try {
    const { ninoId, nivel, objetivos, ejercicios, fechaInicio, fechaRevision, observaciones } =
      req.body;

    const nino = await Nino.findById(ninoId);
    if (!nino) {
      return res.status(404).json({ mensaje: "Niño no encontrado" });
    }

    if (!nino.docente || !nino.terapeuta) {
      return res
        .status(400)
        .json({ mensaje: "El niño todavía no tiene docente y terapeuta asignados" });
    }

    const esSuNino =
      String(nino.docente) === req.usuario.id || String(nino.terapeuta) === req.usuario.id;
    if (!esSuNino) {
      return res
        .status(403)
        .json({ mensaje: "Solo el docente o el terapeuta asignado puede crear el plan de este niño" });
    }

    const planActivo = await PlanMejoramiento.findOne({ nino: nino._id, estado: "activo" });
    if (planActivo) {
      return res.status(409).json({ mensaje: "Este niño ya tiene un plan activo" });
    }

    const nuevoPlan = new PlanMejoramiento({
      nino: nino._id,
      docente: nino.docente,
      terapeuta: nino.terapeuta,
      creadoPor: req.usuario.id,
      nivel,
      objetivos,
      ejercicios,
      fechaInicio,
      fechaRevision,
      observaciones: observaciones ? encriptar(observaciones) : undefined,
    });

    await nuevoPlan.save();

    res.status(201).json({ mensaje: "Plan de mejoramiento creado correctamente", id: nuevoPlan._id });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al crear el plan de mejoramiento" });
  }
});

module.exports = router;
