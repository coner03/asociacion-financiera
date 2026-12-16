import { Router } from 'express';
import { verificarToken, soloMiembroOPropietario } from '../middlewares/auth.middleware.js';
import { miEstadoCuenta, estadoCuentaPorId } from '../controllers/socio.controller.js';

const router = Router();
router.use(verificarToken);
router.get('/mi-estado-cuenta', miEstadoCuenta);
router.get('/estado-cuenta/:id_usuario', soloMiembroOPropietario, estadoCuentaPorId);

export default router;
