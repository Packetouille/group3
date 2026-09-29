import { Router } from "express";
import { getHealth } from "../controllers/healthController";
import { createHandler } from "../utils/handler";

const router = Router();

router.get(
  "/",
  createHandler((req) => ({ requestId: req.requestId }), getHealth)
);

export default router;
