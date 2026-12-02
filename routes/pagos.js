const express = require("express");
const router = express.Router();
const { body, param, validationResult } = require("express-validator");
const Pago = require("../models/Pago");
const Usuario = require("../models/Usuario");
const verificarToken = require("../middlewares/verificarToken");
const soloFamilia = require("../middlewares/soloFamilia");
const soloAdmin = require("../middlewares/soloAdmin");

const PRECIO_PLAN_ACOMPANADO = 320000;

const validarPago = [
  body("medioPago")
    .isIn(["bre_b", "transferencia", "consignacion"])
    .withMessage("El medio de pago no es válido"),
  body("referencia")
    .trim()
    .notEmpty()
    .withMessage("La referencia del pago es obligatoria")
    .isLength({ max: 40 })
    .withMessage("La referencia puede tener máximo 40 caracteres")
    .toUpperCase(),
  body("fechaPago")
    .isISO8601()
    .withMessage("La fecha de pago debe tener el formato AAAA-MM-DD")
    .custom((valor) => new Date(valor) <= new Date())
    .withMessage("La fecha de pago no puede ser futura"),
];

router.post("/", verificarToken, soloFamilia, validarPago, async (req, res) => {
  const errores = validationResult(req);
  if (!errores.isEmpty()) {
    return res.status(400).json({ errores: errores.array() });
  }

  try {
    const { medioPago, referencia, fechaPago } = req.body;

    const pagoPendiente = await Pago.findOne({ familia: req.usuario.id, estado: "pendiente" });
    if (pagoPendiente) {
      return res
        .status(409)
        .json({ mensaje: "Ya tienes un pago pendiente de revisión por el administrador" });
    }

    const referenciaRepetida = await Pago.findOne({ referencia });
    if (referenciaRepetida) {
      return res.status(409).json({ mensaje: "Esta referencia de pago ya fue reportada" });
    }

    const nuevoPago = new Pago({
      familia: req.usuario.id,
      plan: "acompanado",
      monto: PRECIO_PLAN_ACOMPANADO,
      medioPago,
      referencia,
      fechaPago,
    });

    await nuevoPago.save();

    res.status(201).json({
      mensaje: "Pago reportado. El administrador lo revisará y activará tu plan.",
      id: nuevoPago._id,
      monto: nuevoPago.monto,
      estado: nuevoPago.estado,
    });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al reportar el pago" });
  }
});

router.get("/pendientes", verificarToken, soloAdmin, async (req, res) => {
  try {
    const pagos = await Pago.find({ estado: "pendiente" })
      .sort({ createdAt: 1 })
      .populate("familia", "nombre correo");

    res.status(200).json({ pagos });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al listar los pagos pendientes" });
  }
});

router.put(
  "/:id/aprobar",
  verificarToken,
  soloAdmin,
  param("id").isMongoId().withMessage("El id del pago no es válido"),
  async (req, res) => {
    const errores = validationResult(req);
    if (!errores.isEmpty()) {
      return res.status(400).json({ errores: errores.array() });
    }

    try {
      const pago = await Pago.findById(req.params.id);
      if (!pago) {
        return res.status(404).json({ mensaje: "Pago no encontrado" });
      }

      if (pago.estado !== "pendiente") {
        return res.status(400).json({ mensaje: "Este pago ya fue revisado" });
      }

      const vigencia = new Date();
      vigencia.setMonth(vigencia.getMonth() + 1);

      pago.estado = "aprobado";
      pago.revisadoPor = req.usuario.id;
      pago.fechaRevision = new Date();
      pago.vigenciaHasta = vigencia;
      await pago.save();

      await Usuario.findByIdAndUpdate(pago.familia, { estadoPago: "activo" });

      res.status(200).json({
        mensaje: "Pago aprobado. El plan de la familia quedó activo.",
        id: pago._id,
        vigenciaHasta: pago.vigenciaHasta,
      });
    } catch (error) {
      res.status(500).json({ mensaje: "Error al aprobar el pago" });
    }
  }
);

router.put(
  "/:id/rechazar",
  verificarToken,
  soloAdmin,
  param("id").isMongoId().withMessage("El id del pago no es válido"),
  body("motivoRechazo").trim().notEmpty().withMessage("Escribe el motivo del rechazo"),
  async (req, res) => {
    const errores = validationResult(req);
    if (!errores.isEmpty()) {
      return res.status(400).json({ errores: errores.array() });
    }

    try {
      const pago = await Pago.findById(req.params.id);
      if (!pago) {
        return res.status(404).json({ mensaje: "Pago no encontrado" });
      }

      if (pago.estado !== "pendiente") {
        return res.status(400).json({ mensaje: "Este pago ya fue revisado" });
      }

      pago.estado = "rechazado";
      pago.revisadoPor = req.usuario.id;
      pago.fechaRevision = new Date();
      pago.motivoRechazo = req.body.motivoRechazo;
      await pago.save();

      res.status(200).json({ mensaje: "Pago rechazado", id: pago._id });
    } catch (error) {
      res.status(500).json({ mensaje: "Error al rechazar el pago" });
    }
  }
);

module.exports = router;
