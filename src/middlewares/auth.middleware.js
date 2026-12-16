import jwt from 'jsonwebtoken';

export function verificarToken(req, res, next) {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token de autenticación requerido.' });
  }

  try {
    req.usuario = jwt.verify(authorization.slice(7), process.env.JWT_SECRET);
    return next();
  } catch {
    return res.status(401).json({ error: 'Token inválido o expirado.' });
  }
}

export function soloAdmin(req, res, next) {
  if (req.usuario?.rol !== 'ADMIN') {
    return res.status(403).json({ error: 'Acceso denegado: se requiere rol ADMIN.' });
  }
  return next();
}

export function soloMiembroOPropietario(req, res, next) {
  if (req.usuario?.rol === 'ADMIN') return next();

  const idSolicitado = Number(req.params.id_usuario);
  if (req.usuario?.rol !== 'MIEMBRO' || idSolicitado !== req.usuario.id_usuario) {
    return res.status(403).json({ error: 'Acceso denegado Anti-IDOR.' });
  }
  return next();
}
