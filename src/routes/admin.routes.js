import { Router } from 'express';
import { verificarToken, soloAdmin } from '../middlewares/auth.middleware.js';
import {
  resumen, listarMiembros, crearMiembro, cambiarEstatusMiembro,
  listarCargos, generarMensuales, generarExtraordinarios, registrarAbono,
  listarEgresos, registrarEgreso, corteCaja
} from '../controllers/admin.controller.js';

const router = Router();
router.use(verificarToken, soloAdmin);
router.get('/resumen', resumen);
router.get('/miembros', listarMiembros);
router.post('/miembros', crearMiembro);
router.patch('/miembros/:id/estatus', cambiarEstatusMiembro);
router.get('/cargos', listarCargos);
router.post('/cargos/mensuales', generarMensuales);
router.post('/cargos/extraordinarios', generarExtraordinarios);
router.post('/abonos', registrarAbono);
router.get('/egresos', listarEgresos);
router.post('/egresos', registrarEgreso);
router.get('/corte-caja', corteCaja);

export default router;
