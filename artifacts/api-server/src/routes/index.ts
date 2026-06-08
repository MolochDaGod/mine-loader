import { Router, type IRouter } from "express";
import healthRouter from "./health";
import npcRouter from "./npc";

const router: IRouter = Router();

router.use(healthRouter);
router.use(npcRouter);

export default router;
