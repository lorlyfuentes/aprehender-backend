const express = require("express");
const router = express.Router();
const { body, param, validationResult } = require("express-validator");
const Sesion = require("../models/Sesion");
const PlanMejoramiento = require("../models/PlanMejoramiento");
const Nino = require("../models/Nino");
const Acudiente = require("../models/Acudiente");
const verificarToken = require("../middlewares/verificarToken");
const soloDocenteOTerapeuta = require("../middlewares/soloDocenteOTerapeuta");
const { encriptar, desencriptar } = require("../utils/encriptacion");

const MAXIMO_TAREAS_SEMANA = 3;

const validarSesion = [
  body("planId").isMongoId().withMessage("El id del plan no es válido"),
  body("fecha").isISO8601().withMessage("La fecha debe tener el formato AAAA-MM-DD"),
  body("tipo")
    .isIn(["guiada", "autonoma", "presencial"])
    .withMessage("El tipo de sesión no es válido"),
  body("ejercicios").optional().isArray().withMessage("Los ejercicios deben ser una lista"),
  body("ejercicios.*").isMongoId().withMessage("El id de un ejercicio no es válido"),
  body("resultados").trim().notEmpty().withMessage("Los resultados son obligatorios"),
  body("observaciones").optional().trim(),
  body("tareasCasa")
    .optional()
    .isArray({ max: MAXIMO_TAREAS_SEMANA })
    .withMessage("Puede tener máximo 3 tareas para casa"),
  body("tareasCasa.*").trim().notEmpty().withMessage("Cada tarea debe tener texto"),
];

router.post("/", verificarToken, soloDocenteOTerapeuta, validarSesion, async (req, res) => {
  const errores = validationResult(req);
  if (!errores.isEmpty()) {
    return res.status(400).json({ errores: errores.array() });
  }

  try {
    const { planId, fecha, tipo, ejercicios, resultados, observaciones, tareasCasa } = req.body;

    const plan = await PlanMejoramiento.findById(planId);
    if (!plan) {
      return res.status(404).json({ mensaje: "Plan no encontrado" });
    }

    const esSuPlan =
      String(plan.docente) === req.usuario.id || String(plan.terapeuta) === req.usuario.id;
    if (!esSuPlan) {
      return res
        .status(403)
        .json({ mensaje: "Solo el docente o el terapeuta asignado puede registrar sesiones de este plan" });
    }

    if (plan.estado !== "activo") {
      return res.status(400).json({ mensaje: "No se pueden registrar sesiones en un plan finalizado" });
    }

    const fechaSesion = new Date(fecha);
    const inicioSemana = new Date(fechaSesion);
    inicioSemana.setUTCDate(fechaSesion.getUTCDate() - ((fechaSesion.getUTCDay() + 6) % 7));
    inicioSemana.setUTCHours(0, 0, 0, 0);
    const finSemana = new Date(inicioSemana);
    finSemana.setUTCDate(inicioSemana.getUTCDate() + 7);

    const sesionesSemana = await Sesion.find({
      plan: plan._id,
      fecha: { $gte: inicioSemana, $lt: finSemana },
    });

    let tareasSemana = 0;
    sesionesSemana.forEach((sesion) => {
      tareasSemana += sesion.tareasCasa.length;
    });

    const tareasNuevas = tareasCasa ? tareasCasa.length : 0;
    if (tareasSemana + tareasNuevas > MAXIMO_TAREAS_SEMANA) {
      return res.status(400).json({
        mensaje: `Máximo ${MAXIMO_TAREAS_SEMANA} tareas para casa por semana. Esta semana ya hay ${tareasSemana}.`,
      });
    }

    const nuevaSesion = new Sesion({
      plan: plan._id,
      nino: plan.nino,
      dirigidaPor: req.usuario.id,
      fecha,
      tipo,
      ejercicios,
      resultados,
      observaciones: observaciones ? encriptar(observaciones) : undefined,
      tareasCasa,
    });

    await nuevaSesion.save();

    res.status(201).json({ mensaje: "Sesión registrada correctamente", id: nuevaSesion._id });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al registrar la sesión" });
  }
});

router.get(
  "/plan/:planId",
  verificarToken,
  param("planId").isMongoId().withMessage("El id del plan no es válido"),
  async (req, res) => {
    const errores = validationResult(req);
    if (!errores.isEmpty()) {
      return res.status(400).json({ errores: errores.array() });
    }

    try {
      const plan = await PlanMejoramiento.findById(req.params.planId);
      if (!plan) {
        return res.status(404).json({ mensaje: "Plan no encontrado" });
      }

      let puedeVer = false;

      if (req.usuario.rol === "docente" || req.usuario.rol === "terapeuta") {
        puedeVer =
          String(plan.docente) === req.usuario.id || String(plan.terapeuta) === req.usuario.id;
      } else if (req.usuario.rol === "familia") {
        const acudiente = await Acudiente.findOne({ usuario: req.usuario.id });
        const nino = await Nino.findById(plan.nino);
        puedeVer =
          acudiente !== null && nino !== null && String(nino.acudiente) === String(acudiente._id);
      }

      if (!puedeVer) {
        return res
          .status(403)
          .json({ mensaje: "No tienes permiso para ver las sesiones de este plan" });
      }

      const sesiones = await Sesion.find({ plan: plan._id })
        .sort({ fecha: -1 })
        .populate("ejercicios", "titulo")
        .populate("dirigidaPor", "nombre rol");

      const lista = sesiones.map((sesion) => ({
        id: sesion._id,
        fecha: sesion.fecha,
        tipo: sesion.tipo,
        dirigidaPor: sesion.dirigidaPor,
        ejercicios: sesion.ejercicios,
        resultados: sesion.resultados,
        observaciones: sesion.observaciones ? desencriptar(sesion.observaciones) : "",
        tareasCasa: sesion.tareasCasa,
      }));

      res.status(200).json({ sesiones: lista });
    } catch (error) {
      res.status(500).json({ mensaje: "Error al obtener las sesiones" });
    }
  }
);

module.exports = router;
