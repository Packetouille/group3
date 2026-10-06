import { Router } from "express";
import { compareJobHandler, getJobHandler, listJobsHandler } from "../controllers/jobController";
import { authenticate } from "../middleware/authenticate";
import { createStudentLimiter, savedResultsDontCount } from "../middleware/rateLimiter";
import { validate } from "../middleware/validate";
import { type IdParams, idParamsSchema } from "../schemas/params";
import { createHandler } from "../utils/handler";

const router = Router();

router.get(
  "/",
  authenticate,
  createHandler((req) => ({ requestId: req.requestId, userId: req.user!.id }), listJobsHandler)
);

router.get(
  "/:id",
  authenticate,
  validate({ params: idParamsSchema }),
  createHandler(
    (req) => ({ requestId: req.requestId, userId: req.user!.id, jobId: (req.params as IdParams).id }),
    getJobHandler
  )
);

// Calls OpenAI, so each student also has an hourly limit.
router.post(
  "/:id/comparison",
  authenticate,
  validate({ params: idParamsSchema }),
  createStudentLimiter(savedResultsDontCount),
  createHandler(
    (req) => ({ requestId: req.requestId, userId: req.user!.id, jobId: (req.params as IdParams).id }),
    compareJobHandler
  )
);

export default router;
