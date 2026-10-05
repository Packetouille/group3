import { Router } from "express";
import { acceptSuggestionHandler, dismissSuggestionHandler } from "../controllers/suggestionController";
import { authenticate } from "../middleware/authenticate";
import { validate } from "../middleware/validate";
import { type IdParams, idParamsSchema } from "../schemas/params";
import { acceptSuggestionSchema } from "../schemas/suggestion";
import { createHandler } from "../utils/handler";

const router = Router();

router.post(
  "/:id/accept",
  authenticate,
  validate({ params: idParamsSchema, body: acceptSuggestionSchema }),
  createHandler(
    (req) => ({
      requestId: req.requestId,
      userId: req.user!.id,
      suggestionId: (req.params as IdParams).id,
      input: req.body,
    }),
    acceptSuggestionHandler
  )
);

router.post(
  "/:id/dismiss",
  authenticate,
  validate({ params: idParamsSchema }),
  createHandler(
    (req) => ({ requestId: req.requestId, userId: req.user!.id, suggestionId: (req.params as IdParams).id }),
    dismissSuggestionHandler
  )
);

export default router;
