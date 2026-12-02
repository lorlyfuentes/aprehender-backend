const express = require("express");
const router = express.Router();
const { body, param, validationResult } = require("express-validator");
const Progreso = require("../models/Progreso");
const PlanMejoramiento = require("../models/PlanMejoramiento");
const Sesion = require("../models/Sesion");
const Nino = require("../models/Nino");
const Acudiente = require("../models/Acudiente");
const verificarToken = require("../middlewares/verificarToken");
const soloDocenteOTerapeuta = require("../middlewares/soloDocenteOTerapeuta");

const TIPOS_ERROR = Progreso.TIPOS_ERROR;

const validarProgreso = [
  body("planId").isMongoId().withMessage("El id del plan no es válido"),
  body("sesionId").optional().isMongoId().withMessage("El id de la sesión no es válido"),
  body("fecha").isISO8601().withMessage("La fecha debe tener el formato AAAA-MM-DD"),
  body("tipoError").isIn(TIPOS_ERROR).withMessage("El tipo de error no es válido"),
  body("intentos").isInt({ min: 1 }).withMessage("Los intentos deben ser un número mayor que 0"),
  body("errores")
    .isInt({ min: 0 })
    .withMessage("Los errores deben ser un número de 0 en adelante")
    .custom((valor, { req }) => Number(valor) <= Number(req.body.intentos))
    .withMessage("Los errores no pueden ser más que los intentos"),
  body("nota").optional().trim(),
];

router.post("/", verificarToken, soloDocenteOTerapeuta, validarProgreso, async (req, res) => {
  const errores = validationResult(req);
  if (!errores.isEmpty()) {
    return res.status(400).json({ errores: errores.array() });
  }

  try {
    const { planId, sesionId, fecha, tipoError, intentos, nota } = req.body;

    const plan = await PlanMejoramiento.findById(planId);
    if (!plan) {
      return res.status(404).json({ mensaje: "Plan no encontrado" });
    }

    const esSuPlan =
      String(plan.docente) === req.usuario.id || String(plan.terapeuta) === req.usuario.id;
    if (!esSuPlan) {
      return res
        .status(403)
        .json({ mensaje: "Solo el docente o el terapeuta asignado puede registrar el progreso de este plan" });
    }

    if (plan.estado !== "activo") {
      return res.status(400).json({ mensaje: "No se puede registrar progreso en un plan finalizado" });
    }

    if (sesionId) {
      const sesion = await Sesion.findById(sesionId);
      if (!sesion || String(sesion.plan) !== String(plan._id)) {
        return res.status(400).json({ mensaje: "La sesión no existe o no pertenece a este plan" });
      }
    }

    const nuevoProgreso = new Progreso({
      nino: plan.nino,
      plan: plan._id,
      sesion: sesionId,
      registradoPor: req.usuario.id,
      fecha,
      tipoError,
      intentos,
      errores: req.body.errores,
      nota,
    });

    await nuevoProgreso.save();

    res.status(201).json({ mensaje: "Progreso registrado correctamente", id: nuevoProgreso._id });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al registrar el progreso" });
  }
});

router.get(
  "/nino/:ninoId/resumen",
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
        return res
          .status(403)
          .json({ mensaje: "No tienes permiso para ver el progreso de este niño" });
      }

      const resumen = await Progreso.aggregate([
        { $match: { nino: nino._id } },
        {
          $group: {
            _id: "$tipoError",
            intentos: { $sum: "$intentos" },
            errores: { $sum: "$errores" },
            registros: { $sum: 1 },
          },
        },
        { $sort: { errores: -1 } },
      ]);

      const lista = resumen.map((grupo) => ({
        tipoError: grupo._id,
        intentos: grupo.intentos,
        errores: grupo.errores,
        registros: grupo.registros,
        porcentajeError: Math.round((grupo.errores / grupo.intentos) * 100),
      }));

      res.status(200).json({ resumen: lista });
    } catch (error) {
      res.status(500).json({ mensaje: "Error al obtener el resumen del progreso" });
    }
  }
);

module.exports = router;
