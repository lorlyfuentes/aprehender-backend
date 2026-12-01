const express = require("express");
const router = express.Router();
const { body, param, validationResult } = require("express-validator");
const PlanMejoramiento = require("../models/PlanMejoramiento");
const Nino = require("../models/Nino");
const Acudiente = require("../models/Acudiente");
const verificarToken = require("../middlewares/verificarToken");
const soloDocenteOTerapeuta = require("../middlewares/soloDocenteOTerapeuta");
const { encriptar, desencriptar } = require("../utils/encriptacion");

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

router.get(
  "/nino/:ninoId",
  verificarToken,
  param("ninoId").isMongoId().withMessage("El id del niño no es válido"),
  async (req, res) => {
    const errores = validationResult(req);
    if (!errores.isEmpty()) {
      return res.status(400).json({ errores: errores.array() });
    }

    try {
      const nino = await Nino.findById(req.params.ninoId);
      if (!nino) {
        return res.status(404).json({ mensaje: "Niño no encontrado" });
      }

      let puedeVer = false;

      if (req.usuario.rol === "docente" || req.usuario.rol === "terapeuta") {
        puedeVer =
          String(nino.docente) === req.usuario.id || String(nino.terapeuta) === req.usuario.id;
      } else if (req.usuario.rol === "familia") {
        const acudiente = await Acudiente.findOne({ usuario: req.usuario.id });
        puedeVer = acudiente !== null && String(nino.acudiente) === String(acudiente._id);
      }

      if (!puedeVer) {
        return res.status(403).json({ mensaje: "No tienes permiso para ver el plan de este niño" });
      }

      const plan = await PlanMejoramiento.findOne({ nino: nino._id, estado: "activo" }).populate(
        "ejercicios",
        "titulo nivel"
      );
      if (!plan) {
        return res.status(404).json({ mensaje: "Este niño no tiene un plan activo" });
      }

      res.status(200).json({
        plan: {
          id: plan._id,
          nivel: plan.nivel,
          objetivos: plan.objetivos.map((objetivo) => ({
            habilidad: objetivo.habilidad,
            descripcion: objetivo.descripcion,
          })),
          ejercicios: plan.ejercicios,
          fechaInicio: plan.fechaInicio,
          semanas: plan.semanas,
          sesionesGuiadas: plan.sesionesGuiadas,
          sesionesAutonomas: plan.sesionesAutonomas,
          fechaRevision: plan.fechaRevision,
          observaciones: plan.observaciones ? desencriptar(plan.observaciones) : "",
          estado: plan.estado,
        },
      });
    } catch (error) {
      res.status(500).json({ mensaje: "Error al obtener el plan de mejoramiento" });
    }
  }
);

const validarEdicionPlan = [
  param("id").isMongoId().withMessage("El id del plan no es válido"),
  body("nivel")
    .optional()
    .isIn(["Exploradores", "Aventureros", "Expertos"])
    .withMessage("El nivel no es válido"),
  body("objetivos")
    .optional()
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
  body("fechaRevision")
    .optional()
    .isISO8601()
    .withMessage("La fecha de revisión debe tener el formato AAAA-MM-DD"),
  body("observaciones").optional().trim(),
  body("estado")
    .optional()
    .isIn(["activo", "finalizado"])
    .withMessage("El estado no es válido"),
];

router.put("/:id", verificarToken, soloDocenteOTerapeuta, validarEdicionPlan, async (req, res) => {
  const errores = validationResult(req);
  if (!errores.isEmpty()) {
    return res.status(400).json({ errores: errores.array() });
  }

  try {
    const plan = await PlanMejoramiento.findById(req.params.id);
    if (!plan) {
      return res.status(404).json({ mensaje: "Plan no encontrado" });
    }

    const esSuPlan =
      String(plan.docente) === req.usuario.id || String(plan.terapeuta) === req.usuario.id;
    if (!esSuPlan) {
      return res
        .status(403)
        .json({ mensaje: "Solo el docente o el terapeuta asignado puede editar este plan" });
    }

    if (plan.estado === "finalizado") {
      return res.status(400).json({ mensaje: "No se puede editar un plan finalizado" });
    }

    const { nivel, objetivos, ejercicios, fechaRevision, observaciones, estado } = req.body;

    if (nivel !== undefined) plan.nivel = nivel;
    if (objetivos !== undefined) plan.objetivos = objetivos;
    if (ejercicios !== undefined) plan.ejercicios = ejercicios;
    if (fechaRevision !== undefined) plan.fechaRevision = fechaRevision;
    if (observaciones !== undefined) plan.observaciones = encriptar(observaciones);
    if (estado !== undefined) plan.estado = estado;

    await plan.save();

    res.status(200).json({ mensaje: "Plan actualizado correctamente", id: plan._id, estado: plan.estado });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al actualizar el plan de mejoramiento" });
  }
});

module.exports = router;
