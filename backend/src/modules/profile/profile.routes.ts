import { Router, type RequestHandler } from 'express';
import { authenticate, requireRole } from '../../middleware/auth.js';
import { validate } from '../../middleware/validate.js';
import {
  certificationSchema,
  certificationUpdateSchema,
  educationSchema,
  educationUpdateSchema,
  experienceSchema,
  experienceUpdateSchema,
  idParamSchema,
  personalInfoSchema,
  refereeSchema,
  refereeUpdateSchema,
  skillSchema,
  skillUpdateSchema,
} from './profile.schemas.js';
import {
  getCompleteness,
  getProfile,
  patchCertification,
  patchEducation,
  patchExperience,
  patchReferee,
  patchSkill,
  postCertification,
  postEducation,
  postExperience,
  postReferee,
  postSkill,
  removeCertification,
  removeEducation,
  removeExperience,
  removeReferee,
  removeSkill,
  savePersonalInfo,
} from './profile.controller.js';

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

type SchemaArg = Parameters<typeof validate>[0];

function mountSection(
  base: string,
  schemas: { create: SchemaArg; update: SchemaArg },
  handlers: SectionHandlers,
): void {
  router.post(base, validate(schemas.create), handlers.add);
  router.patch(`${base}/:id`, validate(idParamSchema, 'params'), validate(schemas.update), handlers.update);
  router.delete(`${base}/:id`, validate(idParamSchema, 'params'), handlers.remove);
}

mountSection('/education', { create: educationSchema, update: educationUpdateSchema }, { add: postEducation, update: patchEducation, remove: removeEducation });
mountSection('/experience', { create: experienceSchema, update: experienceUpdateSchema }, { add: postExperience, update: patchExperience, remove: removeExperience });
mountSection('/skills', { create: skillSchema, update: skillUpdateSchema }, { add: postSkill, update: patchSkill, remove: removeSkill });
mountSection('/certifications', { create: certificationSchema, update: certificationUpdateSchema }, { add: postCertification, update: patchCertification, remove: removeCertification });
mountSection('/referees', { create: refereeSchema, update: refereeUpdateSchema }, { add: postReferee, update: patchReferee, remove: removeReferee });

export default router;
