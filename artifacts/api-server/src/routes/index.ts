import { Router, type IRouter } from "express";
import healthRouter from "./health";
import npcRouter from "./npc";
import worldsRouter from "./worlds";
import definitionsRouter from "./definitions";
import blocksRouter from "./blocks";
import assetsRouter from "./assets";
import meRouter from "./me";
import lobbyRouter from "./lobby";

const router: IRouter = Router();

router.use(healthRouter);
router.use(npcRouter);
router.use(worldsRouter);
router.use(definitionsRouter);
router.use(blocksRouter);
router.use(assetsRouter);
router.use(meRouter);
router.use(lobbyRouter);

export default router;
