const express = require("express");
const router = express.Router();
const { body, param, validationResult } = require("express-validator");
const Nino = require("../models/Nino");
const Acudiente = require("../models/Acudiente");
const Usuario = require("../models/Usuario");
const RegistroAcceso = require("../models/RegistroAcceso");
const verificarToken = require("../middlewares/verificarToken");
const soloFamilia = require("../middlewares/soloFamilia");
const soloAdmin = require("../middlewares/soloAdmin");
const soloDocenteOTerapeuta = require("../middlewares/soloDocenteOTerapeuta");
const { encriptar, desencriptar, hashDocumento } = require("../utils/encriptacion");

const VERSION_AUTORIZACION = "v1-2026-11";
const PARENTESCOS_REPRESENTANTE = ["madre", "padre", "tutor_legal"];

const validarNino = [
  body("tipoDocumento")
    .isIn(["registro_civil", "tarjeta_identidad", "otro"])
    .withMessage("El tipo de documento no es válido"),
  body("numeroDocumento")
    .trim()
    .notEmpty()
    .withMessage("El número de documento es obligatorio")
    .isAlphanumeric()
    .withMessage("El número de documento solo puede tener letras y números"),
  body("nombres").trim().notEmpty().withMessage("Los nombres son obligatorios"),
  body("apellidos").trim().notEmpty().withMessage("Los apellidos son obligatorios"),
  body("fechaNacimiento")
    .isISO8601()
    .withMessage("La fecha de nacimiento debe tener el formato AAAA-MM-DD")
    .custom((valor) => new Date(valor) < new Date())
    .withMessage("La fecha de nacimiento debe ser anterior a hoy"),
  body("grado")
    .isIn(["transicion", "primero", "segundo", "tercero", "cuarto", "quinto"])
    .withMessage("El grado no es válido"),
  body("colegio").optional().trim(),
  body("aceptaAutorizacion")
    .custom((valor) => valor === true)
    .withMessage("Debes aceptar la autorización de tratamiento de datos del niño"),
];

router.post("/", verificarToken, soloFamilia, validarNino, async (req, res) => {
  const errores = validationResult(req);
  if (!errores.isEmpty()) {
    return res.status(400).json({ errores: errores.array() });
  }

  try {
    const acudiente = await Acudiente.findOne({ usuario: req.usuario.id });
    if (!acudiente) {
      return res
        .status(400)
        .json({ mensaje: "Primero debes registrar los datos del acudiente" });
    }

    if (
      !PARENTESCOS_REPRESENTANTE.includes(acudiente.parentesco) ||
      !acudiente.autorizacion.esRepresentanteLegal
    ) {
      return res.status(403).json({
        mensaje:
          "Solo el representante legal del niño (madre, padre o tutor legal) puede registrarlo",
      });
    }

    const {
      tipoDocumento,
      numeroDocumento,
      nombres,
      apellidos,
      fechaNacimiento,
      grado,
      colegio,
    } = req.body;

    const hash = hashDocumento(numeroDocumento);
    const documentoRepetido = await Nino.findOne({ hashDocumento: hash });
    if (documentoRepetido) {
      return res
        .status(409)
        .json({ mensaje: "Este número de documento ya está registrado" });
    }

    const nuevoNino = new Nino({
      acudiente: acudiente._id,
      tipoDocumento,
      numeroDocumento: encriptar(numeroDocumento),
      hashDocumento: hash,
      nombres: encriptar(nombres),
      apellidos: encriptar(apellidos),
      fechaNacimiento: encriptar(fechaNacimiento),
      grado,
      colegio,
      autorizacion: {
        aceptada: true,
        version: VERSION_AUTORIZACION,
        fecha: new Date(),
      },
    });

    await nuevoNino.save();

    res
      .status(201)
      .json({ mensaje: "Niño registrado correctamente", id: nuevoNino._id });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al registrar al niño" });
  }
});

router.get("/", verificarToken, soloFamilia, async (req, res) => {
  try {
    const acudiente = await Acudiente.findOne({ usuario: req.usuario.id });
    if (!acudiente) {
      return res.status(200).json({ ninos: [] });
    }

    const ninos = await Nino.find({ acudiente: acudiente._id }).sort({ createdAt: 1 });

    const ninosLegibles = ninos.map((nino) => ({
      id: nino._id,
      tipoDocumento: nino.tipoDocumento,
      numeroDocumento: desencriptar(nino.numeroDocumento),
      nombres: desencriptar(nino.nombres),
      apellidos: desencriptar(nino.apellidos),
      fechaNacimiento: desencriptar(nino.fechaNacimiento),
      grado: nino.grado,
      colegio: nino.colegio,
    }));

    res.status(200).json({ ninos: ninosLegibles });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al obtener los niños" });
  }
});

router.get("/sin-asignar", verificarToken, soloAdmin, async (req, res) => {
  try {
    const ninos = await Nino.find({
      $or: [{ docente: null }, { terapeuta: null }],
    }).sort({ createdAt: 1 });

    await RegistroAcceso.insertMany(
      ninos.map((nino) => ({
        usuario: req.usuario.id,
        rol: req.usuario.rol,
        nino: nino._id,
        accion: "ver_sin_asignar",
      }))
    );

    const ninosLegibles = ninos.map((nino) => ({
      id: nino._id,
      nombres: desencriptar(nino.nombres),
      apellidos: desencriptar(nino.apellidos),
      grado: nino.grado,
      colegio: nino.colegio,
      docente: nino.docente,
      terapeuta: nino.terapeuta,
    }));

    res.status(200).json({ ninos: ninosLegibles });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al listar los niños sin asignar" });
  }
});

router.get("/asignados", verificarToken, soloDocenteOTerapeuta, async (req, res) => {
  try {
    const filtro = req.usuario.rol === "docente"
      ? { docente: req.usuario.id }
      : { terapeuta: req.usuario.id };

    const ninos = await Nino.find(filtro).sort({ createdAt: 1 });

    await RegistroAcceso.insertMany(
      ninos.map((nino) => ({
        usuario: req.usuario.id,
        rol: req.usuario.rol,
        nino: nino._id,
        accion: "ver_asignados",
      }))
    );

    const lista = ninos.map((nino) => ({
      id: nino._id,
      nombres: desencriptar(nino.nombres),
      apellidos: desencriptar(nino.apellidos),
      fechaNacimiento: desencriptar(nino.fechaNacimiento),
      grado: nino.grado,
      colegio: nino.colegio,
    }));

    res.status(200).json({ ninos: lista });
  } catch (error) {
    res.status(500).json({ mensaje: "Error al obtener los niños asignados" });
  }
});

const validarAsignacion = [
  param("id").isMongoId().withMessage("El id del niño no es válido"),
  body("docenteId").isMongoId().withMessage("El id del docente no es válido"),
  body("terapeutaId").isMongoId().withMessage("El id del terapeuta no es válido"),
];

router.put(
  "/:id/asignar",
  verificarToken,
  soloAdmin,
  validarAsignacion,
  async (req, res) => {
    const errores = validationResult(req);
    if (!errores.isEmpty()) {
      return res.status(400).json({ errores: errores.array() });
    }

    try {
      const nino = await Nino.findById(req.params.id);
      if (!nino) {
        return res.status(404).json({ mensaje: "Niño no encontrado" });
      }

      const { docenteId, terapeutaId } = req.body;

      const docente = await Usuario.findById(docenteId);
      if (!docente || docente.rol !== "docente" || docente.estadoCuenta !== "activa") {
        return res
          .status(400)
          .json({ mensaje: "El docente no existe, no tiene rol de docente o su cuenta no está activa" });
      }

      const terapeuta = await Usuario.findById(terapeutaId);
      if (
        !terapeuta ||
        terapeuta.rol !== "terapeuta" ||
        terapeuta.estadoCuenta !== "activa"
      ) {
        return res
          .status(400)
          .json({ mensaje: "El terapeuta no existe, no tiene rol de terapeuta o su cuenta no está activa" });
      }

      nino.docente = docente._id;
      nino.terapeuta = terapeuta._id;
      await nino.save();

      res.status(200).json({
        mensaje: "Docente y terapeuta asignados correctamente",
        nino: {
          id: nino._id,
          docente: { id: docente._id, nombre: docente.nombre },
          terapeuta: { id: terapeuta._id, nombre: terapeuta.nombre },
        },
      });
    } catch (error) {
      res.status(500).json({ mensaje: "Error al asignar docente y terapeuta" });
    }
  },
);

module.exports = router;
