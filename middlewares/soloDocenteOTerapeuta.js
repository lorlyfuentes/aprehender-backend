const soloDocenteOTerapeuta = (req, res, next) => {
  if (!["docente", "terapeuta"].includes(req.usuario.rol)) {
    return res.status(403).json({ mensaje: "Acceso solo para docentes y terapeutas" });
  }
  next();
};

module.exports = soloDocenteOTerapeuta;
