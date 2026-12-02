const express = require("express");
const router = express.Router();
const { body, validationResult } = require("express-validator");
const Pago = require("../models/Pago");
const verificarToken = require("../middlewares/verificarToken");
const soloFamilia = require("../middlewares/soloFamilia");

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

module.exports = router;
