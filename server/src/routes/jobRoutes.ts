import { Router } from "express";
import { getJobHandler, listJobsHandler } from "../controllers/jobController";
import { authenticate } from "../middleware/authenticate";
import { validate } from "../middleware/validate";
import { type JobParams, jobParamsSchema } from "../schemas/job";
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
  validate({ params: jobParamsSchema }),
  createHandler((req) => ({ requestId: req.requestId, userId: req.user!.id, jobId: (req.params as JobParams).id }), getJobHandler)
);

export default router;
