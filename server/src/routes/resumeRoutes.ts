import { Router } from "express";
import { getResumeHandler, saveResumeHandler } from "../controllers/resumeController";
import { authenticate } from "../middleware/authenticate";
import { validate } from "../middleware/validate";
import { saveResumeSchema } from "../schemas/resume";
import { createHandler } from "../utils/handler";

const router = Router();

router.get(
  "/",
  authenticate,
  createHandler((req) => ({ requestId: req.requestId, userId: req.user!.id }), getResumeHandler)
);

router.put(
  "/",
  authenticate,
  validate({ body: saveResumeSchema }),
  createHandler((req) => ({ requestId: req.requestId, userId: req.user!.id, input: req.body }), saveResumeHandler)
);

export default router;
