import { Router, type IRouter } from "express";
import healthRouter from "./health";
import runtimeRouter from "./runtime";
import jobsRouter from "./jobs";
import npcRouter from "./npc";
import dungeonRouter from "./dungeon";
import worldsRouter from "./worlds";
import definitionsRouter from "./definitions";
import blocksRouter from "./blocks";
import assetsRouter from "./assets";
import meRouter from "./me";
import lobbyRouter from "./lobby";
import ssotRouter from "./ssot";
import playRouter from "./play";

const router: IRouter = Router();

router.use(healthRouter);
router.use(ssotRouter);
router.use(playRouter);
router.use(runtimeRouter);
router.use(jobsRouter);
router.use(npcRouter);
router.use(dungeonRouter);
router.use(worldsRouter);
router.use(definitionsRouter);
router.use(blocksRouter);
router.use(assetsRouter);
router.use(meRouter);
router.use(lobbyRouter);

export default router;
