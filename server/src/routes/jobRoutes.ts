import { Router } from "express";
import { getJobHandler, listJobsHandler } from "../controllers/jobController";
import { authenticate } from "../middleware/authenticate";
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
  createHandler((req) => ({ requestId: req.requestId, userId: req.user!.id, jobId: (req.params as IdParams).id }), getJobHandler)
);

export default router;
