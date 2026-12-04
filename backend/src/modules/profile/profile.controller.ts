import type { Request, Response } from 'express';
import { asyncHandler } from '../../utils/asyncHandler.js';
import type {
  CertificationInput,
  EducationInput,
  ExperienceInput,
  RefereeInput,
  SkillInput,
} from './profile.schemas.js';
import {
  addCertification,
  addEducation,
  addExperience,
  addReferee,
  addSkill,
  deleteCertification,
  deleteEducation,
  deleteExperience,
  deleteReferee,
  deleteSkill,
  getFullProfile,
  getProfileCompleteness,
  updateCertification,
  updateEducation,
  updateExperience,
  updatePersonalInfo,
  updateReferee,
  updateSkill,
} from './profile.service.js';
import type { PersonalInfoInput } from './profile.schemas.js';

const owner = (req: Request): number => req.user!.id;

export const getProfile = asyncHandler(async (req: Request, res: Response) => {
  res.json({ profile: await getFullProfile(owner(req)) });
});

export const getCompleteness = asyncHandler(async (req: Request, res: Response) => {
  res.json(await getProfileCompleteness(owner(req)));
});

export const savePersonalInfo = asyncHandler(async (req: Request, res: Response) => {
  res.json({ profile: await updatePersonalInfo(owner(req), req.body as PersonalInfoInput) });
});

export const postEducation = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json({ item: await addEducation(owner(req), req.body as EducationInput) });
});

export const patchEducation = asyncHandler(async (req: Request, res: Response) => {
  res.json({ item: await updateEducation(owner(req), Number(req.params.id), req.body as EducationInput) });
});

export const removeEducation = asyncHandler(async (req: Request, res: Response) => {
  await deleteEducation(owner(req), Number(req.params.id));
  res.status(204).end();
});

export const postExperience = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json({ item: await addExperience(owner(req), req.body as ExperienceInput) });
});

export const patchExperience = asyncHandler(async (req: Request, res: Response) => {
  res.json({ item: await updateExperience(owner(req), Number(req.params.id), req.body as ExperienceInput) });
});

export const removeExperience = asyncHandler(async (req: Request, res: Response) => {
  await deleteExperience(owner(req), Number(req.params.id));
  res.status(204).end();
});

export const postSkill = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json({ item: await addSkill(owner(req), req.body as SkillInput) });
});

export const patchSkill = asyncHandler(async (req: Request, res: Response) => {
  res.json({ item: await updateSkill(owner(req), Number(req.params.id), req.body as SkillInput) });
});

export const removeSkill = asyncHandler(async (req: Request, res: Response) => {
  await deleteSkill(owner(req), Number(req.params.id));
  res.status(204).end();
});

export const postCertification = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json({ item: await addCertification(owner(req), req.body as CertificationInput) });
});

export const patchCertification = asyncHandler(async (req: Request, res: Response) => {
  res.json({ item: await updateCertification(owner(req), Number(req.params.id), req.body as CertificationInput) });
});

export const removeCertification = asyncHandler(async (req: Request, res: Response) => {
  await deleteCertification(owner(req), Number(req.params.id));
  res.status(204).end();
});

export const postReferee = asyncHandler(async (req: Request, res: Response) => {
  res.status(201).json({ item: await addReferee(owner(req), req.body as RefereeInput) });
});

export const patchReferee = asyncHandler(async (req: Request, res: Response) => {
  res.json({ item: await updateReferee(owner(req), Number(req.params.id), req.body as RefereeInput) });
});

export const removeReferee = asyncHandler(async (req: Request, res: Response) => {
  await deleteReferee(owner(req), Number(req.params.id));
  res.status(204).end();
});