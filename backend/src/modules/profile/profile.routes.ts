import { Router, type RequestHandler } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import { idParamSchema, personalInfoSchema } from './profile.schemas.js';
import {
  patchEducation, patchExperience, patchCertification, patchReferee, patchSkill,
  postEducation, postExperience, postCertification, postReferee, postSkill,
  removeEducation, removeExperience, removeCertification, removeReferee, removeSkill,
  getCompleteness, getProfile, savePersonalInfo,
} from './profile.controller.js';
import { educationSchema, experienceSchema, certificationSchema, refereeSchema, skillSchema } from './profile.schemas.js';

const router = Router();
router.use(authenticate, requireRole('job_seeker'));

router.get('/', getProfile);
router.get('/completeness', getCompleteness);
router.put('/personal', validate(personalInfoSchema), savePersonalInfo);

interface SectionHandlers {
  add: RequestHandler;
  update: RequestHandler;
  remove: RequestHandler;
}

function mountSection(base: string, schema: Parameters<typeof validate>[0], handlers: SectionHandlers): void {
  router.post(base, validate(schema), handlers.add);
  router.patch(`${base}/:id`, validate(idParamSchema, 'params'), handlers.update);
  router.delete(`${base}/:id`, validate(idParamSchema, 'params'), handlers.remove);
}

mountSection('/education', educationSchema, { add: postEducation, update: patchEducation, remove: removeEducation });
mountSection('/experience', experienceSchema, { add: postExperience, update: patchExperience, remove: removeExperience });
mountSection('/skills', skillSchema, { add: postSkill, update: patchSkill, remove: removeSkill });
mountSection('/certifications', certificationSchema, { add: postCertification, update: patchCertification, remove: removeCertification });
mountSection('/referees', refereeSchema, { add: postReferee, update: patchReferee, remove: removeReferee });

export default router;