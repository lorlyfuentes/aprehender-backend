const express = require("express");
const router = express.Router();
const { body, param, validationResult } = require("express-validator");
const Juego = require("../models/Juego");
const Nino = require("../models/Nino");
const Acudiente = require("../models/Acudiente");
const Usuario = require("../models/Usuario");
const PlanMejoramiento = require("../models/PlanMejoramiento");
const Progreso = require("../models/Progreso");
const verificarToken = require("../middlewares/verificarToken");

const MS_POR_SEMANA = 7 * 24 * 60 * 60 * 1000;
const MENSAJE_SIN_PAGO =
  "Los juegos son parte del Plan acompañado. Adquiérelo para que tu hijo pueda jugarlos.";

const calcularSemanaActual = (plan) => {
  const semanasPasadas = Math.floor((Date.now() - plan.fechaInicio.getTime()) / MS_POR_SEMANA);
  return Math.min(Math.max(semanasPasadas + 1, 1), plan.semanas);
};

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

        if (puedeVer) {
          const usuario = await Usuario.findById(req.usuario.id);
          if (usuario.estadoPago !== "activo") {
            return res.status(403).json({ mensaje: MENSAJE_SIN_PAGO });
          }
        }
      }

      if (!puedeVer) {
        return res.status(403).json({ mensaje: "No tienes permiso para ver los juegos de este niño" });
      }

      const plan = await PlanMejoramiento.findOne({ nino: nino._id, estado: "activo" });
      if (!plan) {
        return res.status(404).json({ mensaje: "Este niño no tiene un plan activo" });
      }

      const semanaActual = calcularSemanaActual(plan);

      const juegos = await Juego.find({ nivel: plan.nivel }).sort({ sesion: 1 }).select("-rondas");

      const lista = juegos.map((juego) => ({
        ...juego.toObject(),
        disponible: juego.semana <= semanaActual,
      }));

      res.status(200).json({ nivel: plan.nivel, semanaActual, juegos: lista });
    } catch (error) {
      res.status(500).json({ mensaje: "Error al obtener los juegos del niño" });
    }
  }
);

router.get(
  "/:id",
  verificarToken,
  param("id").isMongoId().withMessage("El id del juego no es válido"),
  async (req, res) => {
    const errores = validationResult(req);
    if (!errores.isEmpty()) {
      return res.status(400).json({ errores: errores.array() });
    }

    try {
      const juego = await Juego.findById(req.params.id);
      if (!juego) {
        return res.status(404).json({ mensaje: "Juego no encontrado" });
      }

      if (req.usuario.rol === "docente" || req.usuario.rol === "terapeuta") {
        return res.status(200).json({ juego });
      }

      if (req.usuario.rol !== "familia") {
        return res.status(403).json({ mensaje: "No tienes permiso para ver este juego" });
      }

      const usuario = await Usuario.findById(req.usuario.id);
      if (usuario.estadoPago !== "activo") {
        return res.status(403).json({ mensaje: MENSAJE_SIN_PAGO });
      }

      const acudiente = await Acudiente.findOne({ usuario: req.usuario.id });
      if (!acudiente) {
        return res.status(403).json({ mensaje: "No tienes permiso para ver este juego" });
      }

      const ninos = await Nino.find({ acudiente: acudiente._id });
      const planes = await PlanMejoramiento.find({
        nino: { $in: ninos.map((nino) => nino._id) },
        estado: "activo",
        nivel: juego.nivel,
      });

      const puedeAbrir = planes.some((plan) => juego.semana <= calcularSemanaActual(plan));
      if (!puedeAbrir) {
        return res
          .status(403)
          .json({ mensaje: "Este juego todavía no está disponible para tu hijo" });
      }

      res.status(200).json({ juego });
    } catch (error) {
      res.status(500).json({ mensaje: "Error al obtener el juego" });
    }
  }
);

const validarResultado = [
  param("id").isMongoId().withMessage("El id del juego no es válido"),
  body("ninoId").isMongoId().withMessage("El id del niño no es válido"),
  body("intentos").isInt({ min: 1 }).withMessage("Los intentos deben ser un número mayor que 0"),
  body("errores")
    .isInt({ min: 0 })
    .withMessage("Los errores deben ser un número de 0 en adelante")
    .custom((valor, { req }) => Number(valor) <= Number(req.body.intentos))
    .withMessage("Los errores no pueden ser más que los intentos"),
];

router.post("/:id/resultado", verificarToken, validarResultado, async (req, res) => {
  const errores = validationResult(req);
  if (!errores.isEmpty()) {
    return res.status(400).json({ errores: errores.array() });
  }

  try {
    const juego = await Juego.findById(req.params.id);
    if (!juego) {
      return res.status(404).json({ mensaje: "Juego no encontrado" });
    }

    const nino = await Nino.findById(req.body.ninoId);
    if (!nino) {
      return res.status(404).json({ mensaje: "Niño no encontrado" });
    }

    let puedeGuardar = false;

    if (req.usuario.rol === "docente" || req.usuario.rol === "terapeuta") {
      puedeGuardar =
        String(nino.docente) === req.usuario.id || String(nino.terapeuta) === req.usuario.id;
    } else if (req.usuario.rol === "familia") {
      const acudiente = await Acudiente.findOne({ usuario: req.usuario.id });
      puedeGuardar = acudiente !== null && String(nino.acudiente) === String(acudiente._id);

      if (puedeGuardar) {
        const usuario = await Usuario.findById(req.usuario.id);
        if (usuario.estadoPago !== "activo") {
          return res.status(403).json({ mensaje: MENSAJE_SIN_PAGO });
        }
      }
    }

    if (!puedeGuardar) {
      return res
        .status(403)
        .json({ mensaje: "No tienes permiso para guardar resultados de este niño" });
    }

    const plan = await PlanMejoramiento.findOne({ nino: nino._id, estado: "activo" });
    if (!plan) {
      return res.status(404).json({ mensaje: "Este niño no tiene un plan activo" });
    }

    if (plan.nivel !== juego.nivel) {
      return res.status(400).json({ mensaje: "Este juego no es del nivel del plan del niño" });
    }

    if (req.usuario.rol === "familia" && juego.semana > calcularSemanaActual(plan)) {
      return res.status(403).json({ mensaje: "Este juego todavía no está disponible para tu hijo" });
    }

    const esCuaderno = juego.mecanica === "cuaderno";

    const nuevoProgreso = new Progreso({
      nino: nino._id,
      plan: plan._id,
      juego: juego._id,
      registradoPor: req.usuario.id,
      fecha: new Date(),
      tipoError: juego.tipoError,
      intentos: req.body.intentos,
      errores: esCuaderno ? 0 : req.body.errores,
      nota: esCuaderno ? "Trabajo en cuaderno, revisar" : undefined,
    });

    await nuevoProgreso.save();

    res.status(201).json({ mensaje: "Resultado guardado correctamente", id: nuevoProgreso._id });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al guardar el resultado del juego" });
  }
});

module.exports = router;
