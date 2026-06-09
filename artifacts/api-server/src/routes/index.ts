import { Router, type IRouter } from "express";
import healthRouter from "./health";
import npcRouter from "./npc";
import worldsRouter from "./worlds";
import definitionsRouter from "./definitions";

const router: IRouter = Router();

router.use(healthRouter);
router.use(npcRouter);
router.use(worldsRouter);
router.use(definitionsRouter);

export default router;
