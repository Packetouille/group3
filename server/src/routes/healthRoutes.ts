import { Router } from "express";
import { getHealthHandler } from "../controllers/healthController";
import { createHandler } from "../utils/handler";

const router = Router();

router.get(
  "/",
  createHandler((req) => ({ requestId: req.requestId }), getHealthHandler)
);

export default router;
