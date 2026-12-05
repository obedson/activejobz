import { Router } from 'express';
import { triggerCronSync } from './external-jobs.controller.js';

const router = Router();

router.post('/run', triggerCronSync);

export default router;
