const express = require("express");
const router = express.Router();
const { body, param, validationResult } = require("express-validator");
const Informe = require("../models/Informe");
const PlanMejoramiento = require("../models/PlanMejoramiento");
const Nino = require("../models/Nino");
const Acudiente = require("../models/Acudiente");
const Usuario = require("../models/Usuario");
const verificarToken = require("../middlewares/verificarToken");
const soloDocenteOTerapeuta = require("../middlewares/soloDocenteOTerapeuta");
const { encriptar, desencriptar } = require("../utils/encriptacion");

const NIVELES = ["Exploradores", "Aventureros", "Expertos"];

const listarFirmas = (informe) =>
  (informe.firmas ?? []).map((firma) => ({
    usuario: firma.usuario,
    nombre: firma.nombre,
    rol: firma.rol,
    fecha: firma.fecha,
  }));

const formatearInforme = (informe) => ({
  id: informe._id,
  planId: informe.plan,
  tipo: informe.tipo,
  periodoInicio: informe.periodoInicio,
  periodoFin: informe.periodoFin,
  elaboradoPor: informe.elaboradoPor,
  avanceObjetivos: informe.avanceObjetivos.map((objetivo) => ({
    descripcion: objetivo.descripcion,
    avance: objetivo.avance,
    comentario: objetivo.comentario,
  })),
  queMejoro: desencriptar(informe.queMejoro),
  queFalta: desencriptar(informe.queFalta),
  ajustes: informe.ajustes ? desencriptar(informe.ajustes) : "",
  recomendacionSiguienteNivel: informe.recomendacionSiguienteNivel,
  firmas: listarFirmas(informe),
});

const validarInforme = [
  body("planId").isMongoId().withMessage("El id del plan no es válido"),
  body("tipo").isIn(["seguimiento", "final"]).withMessage("El tipo de informe no es válido"),
  body("periodoInicio")
    .isISO8601()
    .withMessage("La fecha de inicio debe tener el formato AAAA-MM-DD"),
  body("periodoFin")
    .isISO8601()
    .withMessage("La fecha de fin debe tener el formato AAAA-MM-DD")
    .custom((valor, { req }) => new Date(valor) >= new Date(req.body.periodoInicio))
    .withMessage("La fecha de fin no puede ser antes de la fecha de inicio"),
  body("avanceObjetivos")
    .isArray({ min: 1 })
    .withMessage("Debe tener el avance de al menos un objetivo"),
  body("avanceObjetivos.*.descripcion")
    .trim()
    .notEmpty()
    .withMessage("Cada objetivo debe tener una descripción"),
  body("avanceObjetivos.*.avance")
    .isIn(["logrado", "en_proceso", "sin_avance"])
    .withMessage("El avance del objetivo no es válido"),
  body("avanceObjetivos.*.comentario").optional().trim(),
  body("queMejoro").trim().notEmpty().withMessage("Escribe qué mejoró"),
  body("queFalta").trim().notEmpty().withMessage("Escribe qué falta"),
  body("ajustes").optional().trim(),
  body("recomendacionSiguienteNivel")
    .custom((valor, { req }) => req.body.tipo !== "final" || NIVELES.includes(valor))
    .withMessage("El informe final debe tener la recomendación de nivel"),
];

router.post("/", verificarToken, soloDocenteOTerapeuta, validarInforme, async (req, res) => {
  const errores = validationResult(req);
  if (!errores.isEmpty()) {
    return res.status(400).json({ errores: errores.array() });
  }

  try {
    const {
      planId,
      tipo,
      periodoInicio,
      periodoFin,
      avanceObjetivos,
      queMejoro,
      queFalta,
      ajustes,
      recomendacionSiguienteNivel,
    } = req.body;

    const plan = await PlanMejoramiento.findById(planId);
    if (!plan) {
      return res.status(404).json({ mensaje: "Plan no encontrado" });
    }

    const esSuPlan =
      String(plan.docente) === req.usuario.id || String(plan.terapeuta) === req.usuario.id;
    if (!esSuPlan) {
      return res
        .status(403)
        .json({ mensaje: "Solo el docente o el terapeuta asignado puede hacer informes de este plan" });
    }

    const nuevoInforme = new Informe({
      plan: plan._id,
      nino: plan.nino,
      elaboradoPor: req.usuario.id,
      tipo,
      periodoInicio,
      periodoFin,
      avanceObjetivos,
      queMejoro: encriptar(queMejoro),
      queFalta: encriptar(queFalta),
      ajustes: ajustes ? encriptar(ajustes) : undefined,
      recomendacionSiguienteNivel: tipo === "final" ? recomendacionSiguienteNivel : undefined,
    });

    await nuevoInforme.save();

    res.status(201).json({ mensaje: "Informe guardado correctamente", id: nuevoInforme._id });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al guardar el informe" });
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
          .json({ mensaje: "No tienes permiso para ver los informes de este plan" });
      }

      const informes = await Informe.find({ plan: plan._id })
        .sort({ periodoFin: -1 })
        .populate("elaboradoPor", "nombre rol");

      const lista = informes.map(formatearInforme);

      res.status(200).json({ informes: lista });
    } catch (error) {
      res.status(500).json({ mensaje: "Error al obtener los informes" });
    }
  }
);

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
        const estaAsignado =
          String(nino.docente) === req.usuario.id || String(nino.terapeuta) === req.usuario.id;

        if (estaAsignado) {
          puedeVer = true;
        } else {
          const tuvoPlan = await PlanMejoramiento.exists({
            nino: nino._id,
            $or: [{ docente: req.usuario.id }, { terapeuta: req.usuario.id }],
          });
          puedeVer = tuvoPlan !== null;
        }
      } else if (req.usuario.rol === "familia") {
        const acudiente = await Acudiente.findOne({ usuario: req.usuario.id });
        puedeVer = acudiente !== null && String(nino.acudiente) === String(acudiente._id);
      }

      if (!puedeVer) {
        return res
          .status(403)
          .json({ mensaje: "No tienes permiso para ver los informes de este niño" });
      }

      const informes = await Informe.find({ nino: nino._id })
        .sort({ periodoFin: -1 })
        .populate("elaboradoPor", "nombre rol");

      res.status(200).json({ informes: informes.map(formatearInforme) });
    } catch (error) {
      res.status(500).json({ mensaje: "Error al obtener los informes" });
    }
  }
);

router.post(
  "/:id/firmar",
  verificarToken,
  param("id").isMongoId().withMessage("El id del informe no es válido"),
  async (req, res) => {
    const errores = validationResult(req);
    if (!errores.isEmpty()) {
      return res.status(400).json({ errores: errores.array() });
    }

    try {
      const informe = await Informe.findById(req.params.id);
      if (!informe) {
        return res.status(404).json({ mensaje: "Informe no encontrado" });
      }

      const plan = await PlanMejoramiento.findById(informe.plan);
      if (!plan) {
        return res.status(404).json({ mensaje: "Plan no encontrado" });
      }

      const rol = req.usuario.rol;
      let puedeFirmar = false;

      if (rol === "docente" || rol === "terapeuta") {
        puedeFirmar =
          String(plan.docente) === req.usuario.id || String(plan.terapeuta) === req.usuario.id;
      } else if (rol === "familia") {
        const acudiente = await Acudiente.findOne({ usuario: req.usuario.id });
        const nino = await Nino.findById(plan.nino);
        puedeFirmar =
          acudiente !== null && nino !== null && String(nino.acudiente) === String(acudiente._id);
      }

      if (!puedeFirmar) {
        return res.status(403).json({ mensaje: "No tienes permiso para firmar este informe" });
      }

      const yaFirmo = informe.firmas.some((firma) => String(firma.usuario) === req.usuario.id);
      if (yaFirmo) {
        return res.status(409).json({ mensaje: "Ya firmaste este informe" });
      }

      const firmoDocente = informe.firmas.some((firma) => firma.rol === "docente");
      const firmoTerapeuta = informe.firmas.some((firma) => firma.rol === "terapeuta");
      if (rol === "familia" && !(firmoDocente && firmoTerapeuta)) {
        return res
          .status(409)
          .json({ mensaje: "El informe todavía no tiene las firmas del docente y el terapeuta" });
      }

      const usuario = await Usuario.findById(req.usuario.id);
      if (!usuario) {
        return res.status(404).json({ mensaje: "Usuario no encontrado" });
      }

      informe.firmas.push({
        usuario: usuario._id,
        nombre: usuario.nombre,
        rol,
        fecha: new Date(),
      });
      await informe.save();

      res.status(200).json({ mensaje: "Informe firmado correctamente", firmas: listarFirmas(informe) });
    } catch (error) {
      res.status(500).json({ mensaje: "Error al firmar el informe" });
    }
  }
);

module.exports = router;
