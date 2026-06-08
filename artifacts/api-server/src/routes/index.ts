import { Router, type IRouter } from "express";
import healthRouter from "./health";
import npcRouter from "./npc";
import worldsRouter from "./worlds";

const router: IRouter = Router();

router.use(healthRouter);
router.use(npcRouter);
router.use(worldsRouter);

export default router;
