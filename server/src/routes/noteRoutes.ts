import { Router } from "express";
import {
  answerQuestionHandler,
  createNoteHandler,
  generateSuggestionsHandler,
  skipQuestionHandler,
} from "../controllers/noteController";
import { authenticate } from "../middleware/authenticate";
import { createStudentLimiter } from "../middleware/rateLimiter";
import { validate } from "../middleware/validate";
import { noteInputSchema } from "../schemas/note";
import { type IdParams, idParamsSchema } from "../schemas/params";
import { createHandler } from "../utils/handler";

const router = Router();

router.post(
  "/",
  authenticate,
  validate({ body: noteInputSchema }),
  createHandler((req) => ({ requestId: req.requestId, userId: req.user!.id, input: req.body }), createNoteHandler)
);

router.post(
  "/:id/answer",
  authenticate,
  validate({ params: idParamsSchema, body: noteInputSchema }),
  createHandler(
    (req) => ({ requestId: req.requestId, userId: req.user!.id, noteId: (req.params as IdParams).id, input: req.body }),
    answerQuestionHandler
  )
);

router.post(
  "/:id/skip",
  authenticate,
  validate({ params: idParamsSchema }),
  createHandler(
    (req) => ({ requestId: req.requestId, userId: req.user!.id, noteId: (req.params as IdParams).id }),
    skipQuestionHandler
  )
);

// Calls OpenAI, so each student also has an hourly limit. A repeat (200) returns the saved result without a call,
// so it doesn't count.
router.post(
  "/:id/suggestions",
  authenticate,
  validate({ params: idParamsSchema }),
  createStudentLimiter({ skipSuccessfulRequests: true, requestWasSuccessful: (_req, res) => res.statusCode === 200 }),
  createHandler(
    (req) => ({ requestId: req.requestId, userId: req.user!.id, noteId: (req.params as IdParams).id }),
    generateSuggestionsHandler
  )
);

export default router;
